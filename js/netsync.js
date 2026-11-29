// Co-op sync. The host runs the real simulation; guests run a "puppet" Game that only
// draws what the host sends: actor snapshots (as deltas) at ~20 Hz, plus a stream of
// events (sounds, messages, particle effects, bullets) so guests see and hear everything.
import { Game, WEAPONS, angDiff } from './game.js';
import { sfx as playSfx, listener } from './audio.js';

// actor fields the renderer and HUD read
const AK = ['x', 'y', 'angle', 'walk', 'flash', 'alive', 'state', 'hp', 'maxHp', 'aware', 'hidden', 'scared', 'fade',
  'disguised', 'item', 'rollT', 'deadAngle', 'duck', 'free', 'alertT', 'vx', 'vy', 'seesP', 'boxed', 'boxMove', 'lured', 'hiddenBody', 'crouch'];
const PK = ['wi', 'reload', 'steady', 'grenades', 'cover', 'name', 'color', 'netId', 'respawnT', 'aiming', 'tdT', 'gadget', 'gadgetUses', 'canHide'];
// helpers whose calls are replayed on guests
const FX = ['blood', 'dust', 'sparks', 'leaves', 'splash', 'decal', 'fxShot', 'fxBlast', 'fxSlash', 'fxText', 'ejectClip', 'fxSmoke'];
const r2 = v => typeof v === 'number' ? Math.round(v * 100) / 100 : v;
const POS = new Set(['x', 'y']);

function wire(g, a) {
  const o = {};
  for (const k of AK) { const v = a[k]; o[k] = v === undefined ? null : r2(v); }
  if (a.kind === 'player') {
    for (const k of PK) { const v = a[k]; o[k] = v === undefined ? null : r2(v); }
    o.guns = a.guns.map(x => `${x.id}:${x.mag}:${x.reserve}`).join('|');
    o.cook = a.cook ? `${r2(a.cook.t)}:${a.cook.target ? r2(a.cook.target.x) : ''}:${a.cook.target ? r2(a.cook.target.y) : ''}` : null;
    o.crack = a.crack ? g.items.indexOf(a.crack) : -1;
    o.td = a.tdTarget ? a.tdTarget.id : -1;
    o.tk = a.takeTarget ? g.pickups.indexOf(a.takeTarget) : -1;
    o.itg = a.itemTarget ? g.items.indexOf(a.itemTarget) : -1;
    o.sig = a.canSignal ? 1 : 0;
    o.rt = a.radioTarget ? g.radios.indexOf(a.radioTarget) : -1;
    o.cy = a.carry ? a.carry.id : -1;
    o.bdt = a.bodyTarget ? a.bodyTarget.id : -1;
  }
  if (a.checking !== undefined) o.ck = a.checking ? a.checking.id : -1;
  return o;
}
function spawnDesc(a) {
  if (a.kind === 'player') return { id: a.id, player: 1, netId: a.netId, name: a.name, guns: a.guns.map(x => x.id), gadget: a.gadget, x: a.x, y: a.y };
  return { id: a.id, c: a.spawnChar, x: a.x, y: a.y };
}

Object.assign(Game.prototype, {
  // ---------------------------------------------------------------- host
  enableNetHost() {
    if (this.netEvents) return;
    this.netEvents = []; this.spawnQ = [];
    for (const name of FX) {
      if (!this[name]) continue;
      const orig = this[name].bind(this);
      this[name] = (...args) => { if (!this.inFx) this.netEvents.push(['f', name, args.map(r2)]); return orig(...args); };
    }
    const say = this.say.bind(this);
    this.say = (a, text, color) => { if (a.id !== undefined) this.netEvents.push(['say', a.id, text, color]); say(a, text, color); };
    const ufx = this.updateFx.bind(this);
    this.updateFx = dt => { this.inFx = true; ufx(dt); this.inFx = false; };
    const add = this.addActor.bind(this);
    this.addActor = a => { add(a); this.spawnQ.push(a); return a; };
  },
  netSnapshot(full) {
    const last = this.wireLast || (this.wireLast = new Map());
    const A = [];
    for (const a of this.actors) {
      const w = wire(this, a), prev = full ? null : last.get(a.id);
      let d = null;
      if (!prev) d = w; else for (const k in w) if (w[k] !== prev[k]) (d || (d = {}))[k] = w[k];
      if (d) A.push([a.id, d]);
      last.set(a.id, w);
    }
    const s = { t: r2(this.t), a: A };
    const dyn = full ? this.actors.filter(a => a.id >= this.baseCount) : this.spawnQ;
    if (dyn.length) s.sp = dyn.map(spawnDesc);
    this.spawnQ = [];
    s.g = this.grenades.map(g => [r2(g.x), r2(g.y), r2(g.z), r2(g.fuse), g.landed ? 1 : 0, g.owner ? g.owner.team : 0, g.carrier ? g.carrier.id : -1, g.smoke ? 1 : 0]);
    const pk = JSON.stringify(this.pickups.map(p => [p.type, p.gun || '', r2(p.x), r2(p.y), p.alive ? 1 : 0, p.small ? 1 : 0, r2(p.a || 0)]));
    if (full || pk !== this.lastPk) { s.pk = pk; this.lastPk = pk; }
    s.it = this.items.map(i => [i.taken ? 1 : 0, r2(i.prog || 0)]);
    s.l = this.lamps.map(l => [r2(l.angle), l.on ? 1 : 0, r2(l.spotT), r2(l.lock || 0)]);
    s.br = this.barrels.map(b => b.alive ? 1 : 0).join('');
    if (this.radios) s.ra = this.radios.map(r => [r.tampered ? 1 : 0, r2(r.prog || 0), r.dead ? 1 : 0]);
    if (this.smokes) s.sm = this.smokes.map(c => [r2(c.x), r2(c.y), r2(c.r), r2(c.life)]);
    if (this.def.train) s.tr = [r2(this.scroll), r2(this.tunnel.active), this.tunnel.warned ? 1 : 0];
    const st = JSON.stringify(this.stats);
    if (full || st !== this.lastSt) { s.st = st; this.lastSt = st; }
    s.pc = this.papersCheck ? this.papersCheck.id : -1;
    return s;
  },
  takeEvents() { const e = this.netEvents || []; this.netEvents = this.netEvents ? [] : null; return e; },

  // ---------------------------------------------------------------- guest
  byId(id) {
    if (!this.idMap || this.idMap.size !== this.actors.length) this.idMap = new Map(this.actors.map(a => [a.id, a]));
    return this.idMap.get(id);
  },
  netSpawn(d) {
    if (this.byId(d.id)) return;
    let a;
    if (d.player) a = this.makePlayer(d.x, d.y, [...d.guns, d.gadget], d.netId, d.name);
    else { const n = this.actors.length; this.spawn({ c: d.c, x: d.x, y: d.y }); a = this.actors.splice(n, 1)[0]; if (!a) return; }
    a.id = d.id; this.actors.push(a); this.idMap = null;
    if (a.kind === 'player') this.players.push(a);
    if (d.player && d.netId === this.opts.myId) { this.player = a; this.cam.x = a.x; this.cam.y = a.y; }
  },
  applySnapshot(s) {
    this.t = s.t;
    if (s.sp) for (const d of s.sp) this.netSpawn(d);
    for (const [id, d] of s.a) {
      const a = this.byId(id); if (!a) continue;
      for (const k in d) {
        const v = d[k];
        if (POS.has(k)) { a[k === 'x' ? 'nx' : 'ny'] = v; if (a.nx !== undefined && a.ny !== undefined && (a.snapNext || Math.hypot(a.nx - a.x, a.ny - a.y) > 3)) { a.x = a.nx; a.y = a.ny; a.snapNext = false; } continue; }
        if (k === 'angle') { a.na = v; continue; }
        if (k === 'guns') {
          a.guns = v.split('|').map((t, i) => { const [gid, mag, res] = t.split(':'); const g = a.guns[i] && a.guns[i].id === gid ? a.guns[i] : { id: gid }; g.mag = +mag; g.reserve = +res; return g; });
          continue;
        }
        if (k === 'cook') { if (v === null) a.cook = null; else { const [t, x, y] = v.split(':'); a.cook = { t: +t, tick: 0, target: x !== '' ? { x: +x, y: +y } : null }; } continue; }
        if (k === 'crack') { a.crack = v >= 0 ? this.items[v] : null; continue; }
        if (k === 'td') { a.tdTarget = v >= 0 ? this.byId(v) : null; continue; }
        if (k === 'tk') { a.tkIdx = v; continue; }
        if (k === 'itg') { a.itemTarget = v >= 0 ? this.items[v] : null; continue; }
        if (k === 'sig') { a.canSignal = !!v; continue; }
        if (k === 'cy') { a.carry = v >= 0 ? this.byId(v) : null; continue; }
        if (k === 'bdt') { a.bodyTarget = v >= 0 ? this.byId(v) : null; continue; }
        if (k === 'rt') { a.radioTarget = v >= 0 ? this.radios[v] : null; continue; }
        if (k === 'ck') { a.ckId = v; continue; }
        a[k] = v === null ? undefined : v;
        if (k === 'alive' && v && a === this.player) a.snapNext = true;
      }
    }
    for (const a of this.actors) if (a.ckId !== undefined) a.checking = a.ckId >= 0 ? this.byId(a.ckId) : null;
    // grenades: keep objects so they can be smoothed
    this.grenades = s.g.map((q, i) => {
      const g = this.grenades[i] || { x: q[0], y: q[1], z: q[2], vx: 0, vy: 0, vz: 0 };
      Object.assign(g, { nx: q[0], ny: q[1], nz: q[2], fuse: q[3], landed: !!q[4], owner: { team: q[5] }, carrier: q[6] >= 0 ? this.byId(q[6]) : null, smoke: !!q[7] });
      return g;
    });
    if (s.pk) this.pickups = JSON.parse(s.pk).map(q => ({ type: q[0], gun: q[1] || undefined, x: q[2], y: q[3], alive: !!q[4], small: !!q[5], a: q[6], bob: Math.random() * 6 }));
    s.it.forEach((q, i) => { const it = this.items[i]; if (it) { it.taken = !!q[0]; it.prog = q[1]; } });
    s.l.forEach((q, i) => { const l = this.lamps[i]; if (l) { l.na = q[0]; l.on = !!q[1]; l.spotT = q[2]; l.lock = q[3]; } });
    [...(s.br || '')].forEach((c, i) => { if (this.barrels[i]) this.barrels[i].alive = c === '1'; });
    if (s.ra && this.radios) s.ra.forEach((q, i) => { const r = this.radios[i]; if (r) { r.tampered = !!q[0]; r.prog = q[1]; r.dead = !!q[2]; } });
    if (s.sm) this.smokes = s.sm.map(q => ({ x: q[0], y: q[1], r: q[2], life: q[3] }));
    if (s.tr) { if (Math.abs(this.scroll - s.tr[0]) > 6) this.scroll = s.tr[0]; this.tunnel.active = s.tr[1]; this.tunnel.warned = !!s.tr[2]; }
    if (s.st) this.stats = JSON.parse(s.st);
    this.papersCheck = s.pc >= 0 ? this.byId(s.pc) : null;
    const P = this.player;
    this.tdTarget = P.tdTarget; this.itemTarget = P.itemTarget; this.canSignal = P.canSignal;
    this.takeTarget = P.tkIdx >= 0 ? this.pickups[P.tkIdx] : null;
    this.radioTarget = P.radioTarget;
  },
  applyEvents(E) {
    const me = this.opts.myId;
    for (const e of E) {
      switch (e[0]) {
        case 's': if (e[5] === null || e[5] === me) playSfx(e[1], e[2], e[3] ?? undefined, e[4] ?? undefined); break;
        case 'm': if (e[3] === null || e[3] === me) this.hooks.message(e[1], e[2]); break;
        case 'f': if (this[e[1]]) this[e[1]](...e[2]); break;
        case 'say': { const a = this.byId(e[1]); if (a) this.texts.push({ text: e[2], follow: a, x: a.x, y: a.y, z: 1.5, life: 1.8, max: 1.8, color: e[3] }); break; }
        case 'h': if (e[1] === me) this.hurtFx(e[2]); break;
        case 'hm': if (e[1] === me) { playSfx('hit', 0.5); this.hitMark = 0.12; } break;
        case 'b': this.bullets.push({ x: e[1], y: e[2], px: e[1], py: e[2], vx: e[3], vy: e[4], range: e[5], team: e[6], crit: !!e[7], travel: 0, lowTile: -1, alive: true }); break;
      }
    }
  },
  updatePuppet(dt, inp) {
    this.t += dt;
    const k = 1 - Math.exp(-14 * dt), P = this.player, L = this.level;
    for (const a of this.actors) {
      if (a.nx === undefined) continue;
      if (a === P && a.alive) continue;
      a.x += (a.nx - a.x) * k; a.y += (a.ny - a.y) * k;
      if (a.na !== undefined) a.angle += angDiff(a.angle, a.na) * k;
    }
    // your own soldier: move immediately, then ease toward where the host says you are
    if (P.alive && P.nx !== undefined) {
      const mlen = Math.hypot(inp.mx || 0, inp.my || 0);
      if (P.rollT > 0 || P.tdT > 0 || P.boxed) { P.x += (P.nx - P.x) * k; P.y += (P.ny - P.y) * k; }
      else if (mlen > 0.05) {
        const W0 = WEAPONS[P.guns[P.wi].id], sp = (P.carry ? 2.5 / 4.4 : P.crouch ? 0.55 : 1) * 4.4 * (W0.moveMul || 1) * (inp.firing ? 0.82 : 1) * (P.cook ? 0.8 : 1) * (L.slowAt ? L.slowAt(P.x, P.y) : 1);
        const m = Math.min(1, mlen);
        P.x += inp.mx / mlen * m * sp * dt; P.y += inp.my / mlen * m * sp * dt; L.resolve(P);
      }
      const err = Math.hypot(P.nx - P.x, P.ny - P.y), c = Math.min(1, dt * (err > 0.6 ? 8 : 3));
      if (err > 1.8) { P.x = P.nx; P.y = P.ny; } else { P.x += (P.nx - P.x) * c; P.y += (P.ny - P.y) * c; }
      if (inp.aiming && (inp.ax || inp.ay)) P.angle = Math.atan2(inp.ay, inp.ax);
      else if (mlen > 0.2) P.angle += angDiff(P.angle, Math.atan2(inp.my, inp.mx)) * Math.min(1, dt * 12);
      else if (P.na !== undefined) P.angle += angDiff(P.angle, P.na) * k;
      if (P.cook && inp.nadeTarget) P.cook.target = inp.nadeTarget;
    }
    for (const g of this.grenades) if (g.nx !== undefined) { g.x += (g.nx - g.x) * k; g.y += (g.ny - g.y) * k; g.z += (g.nz - g.z) * k; }
    for (const l of this.lamps) if (l.na !== undefined) l.angle += angDiff(l.angle, l.na) * k;
    if (this.def.train) this.scroll += dt * 14;
    // tracers: fly until a wall, their range, or someone on the other side
    for (const b of this.bullets) {
      b.px = b.x; b.py = b.y;
      const n = Math.ceil(Math.hypot(b.vx, b.vy) * dt / 0.12), sx = b.vx * dt / n, sy = b.vy * dt / n;
      for (let i = 0; i < n && b.alive; i++) {
        b.x += sx; b.y += sy; b.travel += 0.12;
        if (L.cover(Math.floor(b.x), Math.floor(b.y)) === 2 || b.travel > b.range) { b.alive = false; break; }
        for (const a of this.actors) {
          if (!a.alive || a.team === b.team || a.kind === 'civ' || a.scared || a.hidden) continue;
          if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.r + 0.07) ** 2) { b.alive = false; break; }
        }
      }
    }
    this.bullets = this.bullets.filter(b => b.alive);
    this.updateFx(dt);
    this.updateCamera(dt, inp);
  },
});

// guest input, packed for the wire; one-shot actions accumulate between sends
export class InputPacker {
  constructor() { this.acts = new Set(); this.fireEdge = false; this.last = null; }
  add(ui) { for (const a of ui.acts || []) if (a !== 'pause') this.acts.add(a); if (ui.fireEdge) this.fireEdge = true; if (ui.rollDir) this.rollDir = ui.rollDir; this.last = ui; }
  take() {
    const u = this.last || {};
    const o = { mx: r2(u.mx || 0), my: r2(u.my || 0), ax: r2(u.ax || 0), ay: r2(u.ay || 0), aiming: !!u.aiming, firing: !!u.firing, steadyAim: !!u.steadyAim, touch: u.touch !== false,
      fireEdge: this.fireEdge, acts: [...this.acts], rollDir: this.rollDir || null, nadeTarget: u.nadeTarget ? { x: r2(u.nadeTarget.x), y: r2(u.nadeTarget.y) } : null };
    this.acts.clear(); this.fireEdge = false; this.rollDir = null;
    return o;
  }
}
export { listener };
