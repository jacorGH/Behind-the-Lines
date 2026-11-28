// Game simulation: player, enemies, airmen, bullets, grenades, pickups, FX.
import { Level } from './level.js';
import { sfx, listener } from './audio.js';

// Player weapons. semi = one shot per trigger pull (bigger fire ring, flick to fire);
// steady = max steadiness bonus (1 = full crit shot); crit = damage multiplier for a full steady shot.
export const WEAPONS = {
  thompson:    { name: 'Thompson', slot: 1, rof: 11, mag: 30, reserve: 150, dmg: 24, spread: 0.06, speed: 42, range: 15, reload: 1.7, snd: 'smg', noise: 10, bloom: 0.05, desc: 'Fast and loose. Clears rooms.' },
  grease:      { name: 'M3 Grease Gun', slot: 1, rof: 7.5, mag: 30, reserve: 150, dmg: 27, spread: 0.042, speed: 40, range: 14, reload: 2.0, snd: 'grease', noise: 9, bloom: 0.03, desc: 'Slow, steady, easy to control.' },
  bar:         { name: 'BAR', slot: 1, rof: 8, mag: 20, reserve: 120, dmg: 42, spread: 0.045, speed: 55, range: 20, reload: 2.6, snd: 'bar', noise: 14, bloom: 0.12, moveMul: 0.82, desc: 'Heavy hitter. Kicks hard, slows you.' },
  shotgun:     { name: 'Trench Gun', slot: 1, semi: true, rof: 1.5, mag: 5, reserve: 30, dmg: 16, pellets: 7, spread: 0.17, speed: 38, range: 8, reload: 2.4, snd: 'shotgun', noise: 12, desc: 'Pump action. Brutal up close.' },
  garand:      { name: 'M1 Garand', slot: 2, semi: true, steady: 1, crit: 2.4, rof: 3.8, mag: 8, reserve: 64, dmg: 70, spread: 0.012, speed: 60, range: 22, reload: 1.9, snd: 'rifle', noise: 13, ping: true, emptyOnly: true, desc: 'Steady + flick = one-shot kill. Ping!' },
  springfield: { name: 'Springfield (scoped)', slot: 2, semi: true, steady: 1, crit: 1.8, scope: true, rof: 1.0, mag: 5, reserve: 40, dmg: 110, spread: 0.006, speed: 75, range: 32, reload: 2.8, snd: 'rifle', bolt: true, noise: 13, desc: 'Bolt sniper. Steady to zoom out.' },
  sten:        { name: 'Sten Mk II(S)', slot: 2, rof: 9, mag: 32, reserve: 160, dmg: 20, spread: 0.07, speed: 38, range: 12, reload: 1.8, snd: 'silenced', noise: 2.5, silent: true, bloom: 0.04, desc: 'Suppressed SMG. Guards barely hear it.' },
  welrod:      { name: 'Welrod', slot: 2, semi: true, steady: 0.6, rof: 0.9, mag: 8, reserve: 32, dmg: 90, spread: 0.02, speed: 40, range: 10, reload: 2.2, snd: 'welrod', bolt: true, noise: 0.8, silent: true, desc: 'Near-silent pistol. One shot, work the bolt.' },
  mp40p:       { name: 'MP40', slot: 0, rof: 9, mag: 32, reserve: 64, dmg: 21, spread: 0.08, speed: 40, range: 12, reload: 1.9, snd: 'mp40', noise: 9, bloom: 0.04, desc: 'Taken from the enemy.' },
  kar98p:      { name: 'Kar98k', slot: 0, semi: true, steady: 1, crit: 1.8, rof: 1.1, mag: 5, reserve: 25, dmg: 85, spread: 0.014, speed: 60, range: 22, reload: 2.4, snd: 'kar', bolt: true, noise: 13, desc: 'Taken from the enemy.' },
  // enemy weapons
  kar98:    { rof: 0.8, dmg: 15, spread: 0.07, speed: 46, range: 16, snd: 'kar' },
  mp40:     { rof: 9, dmg: 7, spread: 0.11, speed: 40, range: 12, snd: 'mp40' },
  mg42:     { rof: 19, dmg: 6, spread: 0.09, speed: 52, range: 16, snd: 'mg42' },
  luger:    { rof: 2, dmg: 10, spread: 0.09, speed: 40, range: 11, snd: 'pistol' },
};
for (const W of Object.values(WEAPONS)) if (W.name) { W.maxReserve = Math.round(W.reserve * 1.6); W.ring = W.semi ? 0.8 : 0.58; }
export const LOADOUT = { primary: ['thompson', 'grease', 'bar', 'shotgun'], secondary: ['garand', 'springfield', 'sten', 'welrod'] };
const DROPS = { rifle: 'kar98p', smg: 'mp40p' };

const ENEMY = {
  rifle:   { hp: 60, gun: 'kar98', speed: 2.4, vision: 11, hold: 9, turn: 6 },
  smg:     { hp: 65, gun: 'mp40', speed: 2.9, vision: 10, hold: 5.5, turn: 6 },
  mg:      { hp: 95, gun: 'mg42', speed: 0, vision: 14, hold: 99, turn: 1.7 },
  officer: { hp: 60, gun: 'luger', speed: 2.6, vision: 11, hold: 8, turn: 6 },
  dog:     { hp: 40, gun: null, speed: 5.2, vision: 7, hold: 0, turn: 9 },
  checker: { hp: 60, gun: 'luger', speed: 1.1, vision: 9, hold: 8, turn: 6 },
};
const DOG_BARKS = ['WUFF!', 'WUFF WUFF!', 'GRRR...'];
export const FUSE = 3.0;          // player grenade fuse — starts when the pin is pulled
const SHOUTS = ['Alarm!', 'Achtung!', 'Da drüben!', 'Amerikaner!', 'Feuer!'];
const THANKS = ["Thanks, Yank!", "Get us outta here!", "Right behind you!", "About time!"];
const BODY_SHOUTS = ['Was ist das?!', 'Ein Toter!', 'Alarm! Hier!'];

const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Game {
  constructor(def, hooks, loadout = ['thompson', 'garand']) {
    this.def = def; this.loadout = loadout;
    this.level = new Level(def);
    this.hooks = hooks;
    this.t = 0;
    this.actors = []; this.bullets = []; this.grenades = []; this.parts = []; this.lights = [];
    this.pickups = []; this.barrels = []; this.texts = []; this.decals = []; this.hurtDirs = [];
    this.stats = { shots: 0, hits: 0, kills: 0, saved: 0, lost: 0, takedowns: 0 };
    this.night = !!def.night;
    this.lamps = [];
    this.state = 'play';
    this.cam = { x: 0, y: 0, shake: 0 };
    this.nextRumble = 5;
    this.pendingBlasts = [];
    for (const s of this.level.spawns) this.spawn(s);
    this.cam.x = this.player.x; this.cam.y = this.player.y;
    this.airmen = this.actors.filter(a => a.kind === 'airman');
    // fires: burning houses (mission 1) or campfires / burning barrels at guard posts
    const B = this.level.buildings;
    this.fires = def.fires === 'houses'
      ? [B[2], B[7]].filter(Boolean).map(b => ({ x: (b.x0 + b.x1) / 2 + 0.6, y: (b.y0 + b.y1) / 2, z: 3.1 }))
      : (def.fires || []).map(f => ({ x: f[0], y: f[1], z: f[2] ?? 0.2 }));
    // the night train: scrolling countryside, wheel clack, tunnels
    if (def.train) { this.scroll = 0; this.clackT = 0; this.tunnel = { next: 38, active: 0, warned: false, hitT: 0 }; }
    // plain clothes: cover meter
    this.player.disguised = !!def.disguise; this.player.cover = 1;
    if (def.train) for (const e of this.actors) if (e.kind === 'enemy' && !e.patrol && e.type !== 'checker' && e.type !== 'dog') { e.angle = e.look0 = e.y < 7.5 ? Math.PI / 2 : -Math.PI / 2; }
    // where rescued airmen climb aboard: east end of the extraction dock
    let bx = 0, by = 0, n = 0;
    for (let y = 0; y < this.level.h; y++) for (let x = 0; x < this.level.w; x++)
      if (this.level.isExtract(x + 0.5, y + 0.5)) { bx += x + 0.5; by += y + 0.5; n++; }
    // where airmen go when they reach the extraction zone: the boat, or on across the border
    this.boat = !n ? { x: 0, y: 0 } : def.extract === 'hide' ? { x: bx / n - 1, y: by / n } : def.extract === 'border' ? { x: bx / n, y: by / n - 4 } : { x: bx / n + 2.4, y: by / n };
    this.extractCenter = n ? { x: bx / n, y: by / n } : null;
  }

  spawn(s) {
    const base = { x: s.x, y: s.y, r: 0.32, angle: rand(0, TAU), walk: 0, flash: 0, alive: true, vx: 0, vy: 0 };
    switch (s.c) {
      case 'P':
        this.player = Object.assign(base, {
          kind: 'player', team: 0, hp: 100, maxHp: 100, angle: -Math.PI / 2,
          guns: this.loadout.map(id => ({ id, mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve })), bloom: 0,
          wi: 0, fireCd: 0, reload: 0, grenades: 3, rollT: 0, rollCd: 0, rdx: 0, rdy: 0, lastHurt: -10,
        });
        this.actors.push(this.player); break;
      case 'A': case 'F':
        this.actors.push(Object.assign(base, { kind: 'airman', team: 0, hp: 80, maxHp: 80, state: s.c === 'F' ? 'follow' : 'held', free: 0, fade: 1, angle: -Math.PI / 2 })); break;
      case 'S': {
        // searchlights watch the nearest river crossing, otherwise sweep south
        const L = this.level; let base = Math.PI / 2, bd = 12;
        for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
          if (!'f='.includes(L.ch(x, y))) continue;
          const d = Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y);
          if (d < bd) { bd = d; base = Math.atan2(y + 0.5 - s.y, x + 0.5 - s.x); }
        }
        this.lamps.push({ x: s.x, y: s.y, base, angle: base, seed: Math.random() * 6,
          range: 10, half: 0.24, hp: 3, on: true, lock: 0, spotT: 0 });
        break;
      }
      case 'C':
        this.actors.push(Object.assign(base, { kind: 'civ', team: 2, hp: 1, maxHp: 1, duck: 0, angle: s.y < 7.5 ? Math.PI / 2 : -Math.PI / 2,
          look: (Math.random() * 6) | 0 })); break;
      case 'E': case 'V': case 'U': case 'M': case 'O': case 'D': case 'K': {
        const type = { E: 'rifle', V: 'rifle', U: 'smg', M: 'mg', O: 'officer', D: 'dog', K: 'checker' }[s.c];
        const st = ENEMY[type];
        const e = Object.assign(base, {
          kind: 'enemy', type, team: 1, hp: st.hp, maxHp: st.hp, st, gun: WEAPONS[st.gun],
          state: 'idle', aware: 0, fireCd: 0, burst: 0, reactT: 0, strafeT: 0, strafeDir: 0,
          tgt: null, retargetT: 0, fade: 1, r: type === 'dog' ? 0.26 : 0.32, lostT: 0, fleeT: 0, flee: null, alertDelay: -1,
          look0: base.angle, seed: Math.random() * 10, nades: type === 'rifle' && Math.random() < 0.4 ? 1 : 0,
          wander: null, wanderT: rand(2, 6),
        });
        if (type === 'mg') { e.angle = e.look0 = this.def.mgDir ?? Math.PI / 2; }
        if (s.c === 'V') this.setupPatrol(e);
        if (type === 'dog') { e.home = { x: s.x, y: s.y }; e.biteCd = 0; e.barkT = 0; }
        this.actors.push(e); break;
      }
      case 'B': this.barrels.push({ x: s.x, y: s.y, r: 0.34, hp: 25, alive: true }); break;
      case 'h': case 'a': case 'g': this.pickups.push({ type: s.c, x: s.x, y: s.y, alive: true, bob: Math.random() * 6 }); break;
    }
  }

  get gun() { return this.player.guns[this.player.wi]; }
  get weapon() { return WEAPONS[this.gun.id]; }

  // ------------------------------------------------------------------ main update
  update(dt, inp) {
    if (this.state !== 'play') { this.updateFx(dt); return; }
    this.t += dt;
    const P = this.player;
    this.level.updateFlow(P.x, P.y);
    this.updatePlayer(dt, inp);
    for (const a of this.actors) {
      if (!a.alive) { a.deadT = (a.deadT || 0) + dt; continue; }
      if (a.kind === 'enemy') this.updateEnemy(a, dt);
      else if (a.kind === 'airman') this.updateAirman(a, dt);
      else if (a.kind === 'civ') a.duck = Math.max(0, a.duck - dt);
      a.flash = Math.max(0, a.flash - dt);
    }
    this.separate();
    this.updateLamps(dt);
    if (this.def.train) this.updateTrain(dt);
    this.updateBullets(dt);
    this.updateGrenades(dt);
    for (const b of this.pendingBlasts) b.t -= dt;
    const due = this.pendingBlasts.filter(b => b.t <= 0);
    this.pendingBlasts = this.pendingBlasts.filter(b => b.t > 0);
    due.forEach(b => this.explode(b.x, b.y, b.power));
    this.updatePickups(dt);
    this.updateFx(dt);

    // ambient artillery in the distance
    if (this.t > this.nextRumble) {
      this.nextRumble = this.t + rand(7, 16);
      sfx('rumble', rand(0.35, 0.6)); this.cam.shake = Math.max(this.cam.shake, 0.06);
    }
    // camera: follow the player with a look-ahead toward where you're aiming
    // camera: look further ahead while steadying the Garand; frame the throw while cooking
    let tx, ty;
    if (P.cook && P.cook.target) { tx = (P.x * 2 + P.cook.target.x) / 3; ty = (P.y * 2 + P.cook.target.y) / 3; }
    else {
      const GW = WEAPONS[this.gun.id];
      const lead = inp.aiming ? 2.0 + (P.steady || 0) * (GW.scope ? 3.6 : GW.steady ? 1.8 : 0.4) : 1.0;
      tx = P.x + Math.cos(P.angle) * lead; ty = P.y + Math.sin(P.angle) * lead * 0.65; // screens are wider than tall
    }
    const k = 1 - Math.exp(-5 * dt);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    this.cam.shake = Math.max(0, this.cam.shake - dt * 1.8);
    // scoped rifles pull the camera out while you steady the shot
    const zt = WEAPONS[this.gun.id].scope && inp.aiming ? 1 - 0.3 * (P.steady || 0) : 1;
    this.cam.zoom = (this.cam.zoom || 1) + (zt - (this.cam.zoom || 1)) * Math.min(1, dt * 4);
    listener.x = P.x; listener.y = P.y;
    this.checkEnd();
  }

  checkEnd() {
    const P = this.player, S = this.stats;
    if (!P.alive) return this.end(false, 'Killed in action');
    const total = this.airmen.length;
    if (S.lost > total - this.def.mustSave) return this.end(false, 'Too many airmen lost');
    const pending = this.airmen.filter(a => a.alive && a.state !== 'extracted' && a.state !== 'boarding').length;
    if (!pending && S.saved >= this.def.mustSave) this.end(true, 'Airmen extracted');
  }
  end(won, why) {
    if (this.state !== 'play') return;
    this.state = won ? 'won' : 'lost';
    sfx(won ? 'win' : 'lose', 0.9);
    setTimeout(() => this.hooks.onEnd(won, why, this.stats, this.t), won ? 900 : 1400);
  }

  // ------------------------------------------------------------------ player
  updatePlayer(dt, inp) {
    const P = this.player, L = this.level;
    if (!P.alive) { P.cook = null; return; }
    const { acts } = inp;
    const mlen = Math.hypot(inp.mx, inp.my);
    const W0 = WEAPONS[this.gun.id];

    // aiming (with gentle aim assist on touch)
    if (inp.aiming && (inp.ax || inp.ay)) {
      let a = Math.atan2(inp.ay, inp.ax);
      if (inp.touch) {
        let best = null, bestScore = inp.firing ? 0.32 : 0.18;
        for (const e of this.actors) {
          if (e.kind !== 'enemy' || !e.alive) continue;
          const d = dist(P, e); if (d > (P.steady > 0.5 ? 24 : 15)) continue;
          const da = Math.abs(angDiff(a, Math.atan2(e.y - P.y, e.x - P.x)));
          if (da < bestScore && L.los(P.x, P.y, e.x, e.y)) { bestScore = da; best = e; }
        }
        if (best) a += angDiff(a, Math.atan2(best.y - P.y, best.x - P.x)) * (inp.firing ? 0.7 : 0.5);
      }
      P.angle = a;
    } else if (mlen > 0.2) {
      P.angle += angDiff(P.angle, Math.atan2(inp.my, inp.mx)) * Math.min(1, dt * 12);
    }

    // steady aim: hold the aim stick inside the inner ring (or right mouse) without firing.
    // The Garand settles into a precise, high-damage shot; the Thompson tightens a little.
    if ((inp.steadyAim || (W0.semi && inp.aiming)) && !(inp.firing && !W0.semi) && P.reload <= 0 && !P.cook) {
      const rate = (mlen > 0.3 ? 0.45 : 1) / (W0.steady ? 0.75 : 0.5);
      P.steady = Math.min(W0.steady || 0.5, (P.steady || 0) + dt * rate);
    } else if (!inp.firing) P.steady = Math.max(0, (P.steady || 0) - dt * 3);

    // silent takedown from behind
    P.tdT = Math.max(0, (P.tdT || 0) - dt);
    this.tdTarget = P.rollT <= 0 && !P.cook ? this.findTakedown() : null;
    if (acts.has('takedown') && this.tdTarget) this.takedown(this.tdTarget);
    this.takeTarget = this.tdTarget ? null : this.findTakeable();
    if (acts.has('take') && this.takeTarget) this.takeWeapon(this.takeTarget);

    // dive / roll
    P.rollCd -= dt;
    if (acts.has('roll') && P.rollCd <= 0 && P.rollT <= 0 && P.tdT <= 0) {
      const a = mlen > 0.2 ? Math.atan2(inp.my, inp.mx) : P.angle;
      P.rdx = Math.cos(a); P.rdy = Math.sin(a); P.rollT = 0.34; P.rollCd = 0.85;
      sfx('roll', 0.7); this.dust(P.x, P.y, 6);
    }
    let vx, vy;
    if (P.tdT > 0) { // lunge into the takedown
      const t = this.tdVictim; vx = vy = 0;
      if (t) { const dx = t.x - P.x, dy = t.y - P.y, d = Math.hypot(dx, dy); if (d > 0.55) { vx = dx / d * 5; vy = dy / d * 5; } }
    } else if (P.rollT > 0) { P.rollT -= dt; vx = P.rdx * 8.5; vy = P.rdy * 8.5; }
    else {
      const sp = 4.4 * (W0.moveMul || 1) * (inp.firing ? 0.82 : 1) * (inp.steadyAim && !inp.firing ? 0.75 : 1) * (P.cook ? 0.8 : 1);
      vx = inp.mx * sp; vy = inp.my * sp;
    }
    const slow = L.slowAt(P.x, P.y); vx *= slow; vy *= slow;
    P.vx = vx; P.vy = vy;
    P.x += vx * dt; P.y += vy * dt; L.resolve(P); this.pushBarrels(P);
    P.walk += Math.hypot(vx, vy) * dt * 2.4;
    if (slow < 1 && Math.hypot(vx, vy) > 1 && Math.random() < dt * 8) this.splash(P.x, P.y);

    // weapons
    if (acts.has('swap')) {
      P.wi = 1 - P.wi; P.reload = 0; P.fireCd = 0.25; P.steady = 0; sfx('click', 0.8);
      this.hooks.message(WEAPONS[this.gun.id].name, 0.9);
    }
    const g = this.gun, W = WEAPONS[g.id];
    if (acts.has('reload')) this.startReload(true);
    P.fireCd -= dt;
    if (P.reload > 0) {
      P.reload -= dt;
      if (P.reload <= 0) {
        const take = Math.min(W.mag - g.mag, g.reserve);
        g.mag += take; g.reserve -= take;
      }
    }
    // Thompson: hold to fire. Garand: semi-auto, one shot per pull (buffered briefly so a pull
    // during the bolt cycle still fires).
    if (W.semi) { if (inp.fireEdge) P.trigger = 0.25; else P.trigger = Math.max(0, (P.trigger || 0) - dt); }
    const pulling = W.semi ? P.trigger > 0 : inp.firing;
    P.bloom = Math.max(0, P.bloom - dt * 2.2);
    if (pulling && P.rollT <= 0 && P.tdT <= 0 && !P.cook && P.reload <= 0 && P.fireCd <= 0) {
      P.trigger = 0;
      if (g.mag > 0) {
        g.mag--; P.fireCd = 1 / W.rof;
        const st = P.steady || 0;
        const crit = W.steady >= 1 && st >= 1;
        this.fire(P, W, P.angle, (mlen > 0.2 ? 1.35 : 1) * (1 - st * (W.steady ? 1 : 0.6)) * (1 + P.bloom * 6), crit);
        P.bloom = Math.min(0.6, P.bloom + (W.bloom || 0));
        P.steady = W.semi ? 0 : st * 0.6;
        if (W.bolt && g.mag > 0) setTimeout(() => sfx('bolt', 0.6), 260);
        this.stats.shots++;
        if (g.mag === 0) {
          if (W.ping) { setTimeout(() => sfx('ping', 0.9), 60); this.ejectClip(P); }
          this.startReload(false, 0.2);
        }
      } else { sfx('click', 0.6); P.fireCd = 0.3; this.startReload(false); }
    }

    // grenades: hold to cook (pin pulled, fuse running), drag to place, release to throw
    if (acts.has('nadeStart') && !P.cook && P.rollT <= 0) {
      if (P.grenades > 0) { P.grenades--; P.cook = { t: 0, tick: 0 }; sfx('pin', 0.8); if (P.disguised && P.watched) this.blowCover('A guard saw the grenade'); }
      else this.hooks.message('No grenades', 0.8);
    }
    if (P.cook) {
      P.cook.t += dt;
      P.cook.target = inp.nadeTarget || this.defaultNadeTarget(inp.touch);
      if (P.cook.t - P.cook.tick > (FUSE - P.cook.t < 1 ? 0.25 : 0.5)) { P.cook.tick = P.cook.t; sfx('tick', 0.5); }
      if (P.cook.t >= FUSE) {
        P.cook = null; this.hooks.message('Cooked it too long!', 1.4);
        this.explode(P.x + Math.cos(P.angle) * 0.4, P.y + Math.sin(P.angle) * 0.4, 1);
      } else if (acts.has('nadeThrow')) {
        const tgt = P.cook.target;
        P.angle = Math.atan2(tgt.y - P.y, tgt.x - P.x);
        this.throwGrenade(P, tgt, FUSE - P.cook.t);
        P.cook = null;
      }
    }

    // plain clothes: being watched while doing something odd drains your cover
    if (P.disguised) {
      let watched = false, nearOfficer = false;
      for (const e of this.actors) {
        if (e.kind !== 'enemy' || !e.alive || e.type === 'dog' || e.scared) continue;
        const d = dist(e, P); if (d > 8) continue;
        if ((Math.abs(angDiff(e.angle, Math.atan2(P.y - e.y, P.x - e.x))) < 1.2 || d < 1.6) && L.los(e.x, e.y, P.x, P.y)) {
          watched = true; if (d < 1.5 && e.type === 'officer') nearOfficer = true;
        }
      }
      P.watched = watched;
      let sus = 0;
      if (watched) {
        if (Math.hypot(P.vx, P.vy) > 3.0) sus += 0.4;
        if (inp.aiming && inp.touch ? (inp.ax || inp.ay) : inp.steadyAim) sus += 0.55;
        if (P.rollT > 0) sus += 1.2;
        if (nearOfficer) sus += 0.12;
        if (L.ch(Math.floor(P.x), Math.floor(P.y)) === 'L') sus += 0.6;
      }
      P.suspicious = sus > 0;
      P.cover = sus ? P.cover - sus * dt : Math.min(1, P.cover + 0.04 * dt);
      if (P.cover <= 0) this.blowCover('You drew too much attention');
    }
    if (acts.has('papers') && this.papersCheck && this.papersCheck.checking === P) this.papersCheck.papersOk = true;

    // slow health regen when out of the fight for a bit
    if (this.t - P.lastHurt > 4 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 12 * dt);
  }

  // where a grenade lands if you just tap the button: the enemy you're facing, or 7 tiles ahead
  defaultNadeTarget(assist) {
    const P = this.player;
    let dd = 7;
    if (assist) {
      let best = 0.45;
      for (const e of this.actors) {
        if (e.kind !== 'enemy' || !e.alive) continue;
        const d = dist(P, e), da = Math.abs(angDiff(P.angle, Math.atan2(e.y - P.y, e.x - P.x)));
        if (d > 2.5 && d < 11 && da < best) { best = da; dd = d; }
      }
    }
    return { x: P.x + Math.cos(P.angle) * dd, y: P.y + Math.sin(P.angle) * dd };
  }

  // ------------------------------------------------------------------ takedowns
  findTakedown() {
    const P = this.player;
    let best = null, bd = 1.25;
    for (const e of this.actors) {
      if (e.kind !== 'enemy' || !e.alive || e.type === 'dog') continue;
      const d = dist(P, e); if (d > bd) continue;
      const fromE = Math.atan2(P.y - e.y, P.x - e.x);
      const behind = Math.abs(angDiff(e.angle, fromE)) > 1.75;
      const unaware = e.state === 'idle' || !e.seesP || e.fleeT > 0;
      if (behind && unaware) { best = e; bd = d; }
    }
    // grace window so the prompt doesn't flicker while a guard glances around
    if (best) { this.tdLast = best; this.tdGraceT = this.t; }
    else if (this.tdLast && this.tdLast.alive && this.t - this.tdGraceT < 0.6 && dist(P, this.tdLast) < 1.5 &&
             (this.tdLast.state === 'idle' || !this.tdLast.seesP)) best = this.tdLast;
    return best;
  }
  takedown(e) {
    const P = this.player;
    if (P.disguised) for (const o of this.actors) {
      if (o === e || o.kind !== 'enemy' || !o.alive || o.type === 'dog') continue;
      const d = dist(o, P);
      if (d < 8 && (Math.abs(angDiff(o.angle, Math.atan2(P.y - o.y, P.x - o.x))) < 1.2 || d < 1.6) && this.level.los(o.x, o.y, P.x, P.y)) { this.blowCover('Someone saw the takedown'); break; }
    }
    P.tdT = 0.4; this.tdVictim = e; P.angle = Math.atan2(e.y - P.y, e.x - P.x); P.steady = 0;
    e.flash = 0.15; e.alive = false; e.deadAngle = P.angle; e.silent = true;
    this.stats.kills++; this.stats.takedowns++;
    sfx('stab', 0.8); sfx('thud', 0.5, e.x, e.y);
    this.blood(e.x, e.y, Math.cos(P.angle), Math.sin(P.angle), 4);
    this.decal('blood', e.x + Math.cos(P.angle) * 0.3, e.y + Math.sin(P.angle) * 0.3, 0.45);
    this.texts.push({ text: 'SILENT TAKEDOWN', x: e.x, y: e.y, z: 1.4, life: 1.1, max: 1.1, color: '#e8f5c8', rise: true });
    this.parts.push({ kind: 'slash', x: P.x, y: P.y, z: 0.9, a: P.angle, life: 0.22, max: 0.22, size: 0.9 });
    this.dropLoot(e);
    this.makeNoise(e.x, e.y, 1.5);
  }

  startReload(manual, delay = 0) {
    const P = this.player, g = this.gun, W = WEAPONS[g.id];
    if (P.reload > 0 || g.mag >= W.mag) return;
    if (g.reserve <= 0) { if (manual) this.hooks.message('Out of ammo', 0.8); return; }
    if (W.emptyOnly && g.mag > 0) { if (manual) this.hooks.message('Garand reloads when the clip is empty', 1.2); return; }
    P.reload = W.reload + delay;
    setTimeout(() => sfx('reload', 0.6), delay * 1000);
  }

  // ------------------------------------------------------------------ shooting
  fire(sh, W, angle, spreadMul = 1, crit = false) {
    const L = this.level;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    let mx = sh.x + ca * 0.62, my = sh.y + sa * 0.62;
    if (L.solid(Math.floor(mx), Math.floor(my))) { mx = sh.x; my = sh.y; }
    for (let k = 0; k < (W.pellets || 1); k++) {
      const a = angle + (Math.random() * 2 - 1) * W.spread * spreadMul;
      const sp = W.speed * (W.pellets ? rand(0.85, 1.1) : 1);
      this.bullets.push({ x: mx, y: my, px: mx, py: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        dmg: W.dmg * (crit ? (W.crit || 2) : 1), team: sh.team, owner: sh, travel: 0, range: W.range * (crit ? 1.5 : 1) * (W.pellets ? rand(0.8, 1.1) : 1), lowTile: -1, alive: true, crit });
    }
    if (crit) this.lights.push({ x: mx, y: my, life: 0.1, max: 0.1, r: 4.5 });
    // muzzle flash + light + casing
    if (!W.silent) {
      this.lights.push({ x: mx, y: my, life: 0.06, max: 0.06, r: W.pellets ? 4 : 3.2 });
      this.parts.push({ kind: 'muzzle', x: mx, y: my, z: 0.85, a: angle, life: 0.05, max: 0.05, size: W.pellets ? 0.7 : 0.5 });
    } else this.dust(mx, my, 1, 0.85);
    if (Math.random() < 0.8) this.parts.push({ kind: 'casing', x: sh.x + Math.cos(angle + 1.6) * 0.2, y: sh.y + Math.sin(angle + 1.6) * 0.2, z: 0.8,
      vx: Math.cos(angle + 1.7) * rand(1.5, 3), vy: Math.sin(angle + 1.7) * rand(1.5, 3), vz: rand(1.5, 3), life: 1, max: 1, size: 0.06, a: rand(0, TAU) });
    sfx(W.snd, sh.kind === 'player' ? 0.75 : 0.9, sh.x, sh.y);
    if (sh.kind === 'player' && sh.disguised) { if (!W.silent) this.blowCover('Gunshots!'); else if (sh.watched) this.blowCover('A guard saw you shoot'); }
    if (sh.kind === 'player') { this.makeNoise(sh.x, sh.y, W.noise); this.cam.shake = Math.max(this.cam.shake, W.silent ? 0.02 : W.semi ? 0.12 : W.bloom > 0.1 ? 0.09 : 0.05); }
    else this.makeNoise(sh.x, sh.y, 6);
  }

  updateBullets(dt) {
    const L = this.level;
    for (const b of this.bullets) {
      b.px = b.x; b.py = b.y;
      const stepLen = 0.12, total = Math.hypot(b.vx, b.vy) * dt, n = Math.ceil(total / stepLen);
      const sx = b.vx * dt / n, sy = b.vy * dt / n;
      for (let i = 0; i < n && b.alive; i++) {
        b.x += sx; b.y += sy; b.travel += stepLen;
        const tx = Math.floor(b.x), ty = Math.floor(b.y), cov = L.cover(tx, ty);
        if (cov === 2 || (cov === 1 && ty * L.w + tx !== b.lowTile && (b.lowTile = ty * L.w + tx, b.travel > 1.3 && Math.random() < 0.6))) {
          if (L.ch(tx, ty) === 'Q') this.hitLamp(tx + 0.5, ty + 0.5);
          this.impact(b, L.ch(tx, ty)); break;
        }
        for (const a of this.actors) {
          if (!a.alive || a.team === b.team || a === b.owner) continue;
          if (a.kind === 'airman' && a.state !== 'follow') continue;
          if (a.scared || a.kind === 'civ') continue;
          if (a.kind === 'player' && a.rollT > 0) continue; // i-frames while diving
          const dx = a.x - b.x, dy = a.y - b.y, rr = a.r + 0.07;
          if (dx * dx + dy * dy < rr * rr) {
            if (b.crit && a.kind === 'enemy') this.texts.push({ text: 'PERFECT SHOT', x: a.x, y: a.y, z: 1.4, life: 1, max: 1, color: '#ffd36e', rise: true });
            this.damage(a, b.dmg, b.owner, b.vx, b.vy); b.alive = false; break;
          }
        }
        if (!b.alive) break;
        for (const br of this.barrels) {
          if (!br.alive) continue;
          if ((br.x - b.x) ** 2 + (br.y - b.y) ** 2 < br.r * br.r) {
            br.hp -= b.dmg; b.alive = false; this.sparks(b.x, b.y, 0.6, 5);
            sfx('ric', 0.6, b.x, b.y);
            if (br.hp <= 0) { br.alive = false; this.pendingBlasts.push({ x: br.x, y: br.y, t: 0.05, power: 1.15 }); }
            break;
          }
        }
        if (b.travel > b.range) { b.alive = false; this.dust(b.x, b.y, 2, 0.2); }
      }
    }
    this.bullets = this.bullets.filter(b => b.alive);
  }

  impact(b, ch) {
    b.alive = false;
    const z = ch === '#' || ch === 'T' ? 1.0 : 0.5;
    if (ch === 'H' || ch === 'T') this.leaves(b.x, b.y, z);
    else this.sparks(b.x, b.y, z, 4);
    this.dust(b.x - b.vx * 0.004, b.y - b.vy * 0.004, 2, z);
    if (Math.random() < 0.18) sfx('ric', 0.5, b.x, b.y);
  }

  damage(a, dmg, src, vx = 0, vy = 0) {
    if (!a.alive) return;
    a.flash = 0.1;
    const sl = Math.hypot(vx, vy) || 1;
    if (a.kind === 'player') {
      a.hp -= dmg; a.lastHurt = this.t;
      if (src) this.hurtDirs.push({ a: Math.atan2(src.y - a.y, src.x - a.x), life: 1.2 });
      this.cam.shake = Math.max(this.cam.shake, 0.18);
      sfx('hurt', 0.8); this.blood(a.x, a.y, vx / sl, vy / sl, 4);
      if (a.hp <= 0) { a.hp = 0; a.alive = false; this.blood(a.x, a.y, 0, 0, 12); this.decal('blood', a.x, a.y, 0.7); }
      return;
    }
    if (a.kind === 'airman') {
      a.hp -= dmg * 0.5; this.blood(a.x, a.y, vx / sl, vy / sl, 3);
      if (a.hp <= 0) {
        a.alive = false; a.state = 'dead'; this.stats.lost++;
        this.hooks.message('Airman down!', 1.5); this.decal('blood', a.x, a.y, 0.6);
      }
      return;
    }
    if (a.type === 'dog') {
      a.hp -= dmg; a.flash = 0.15;
      if (src && src.team === 0) { this.stats.hits++; this.hitMark = 0.12; }
      if (a.hp <= 0 && !a.scared) this.scareDog(a);
      else if (a.state !== 'alert') this.alert(a);
      return;
    }
    // enemy
    a.hp -= dmg;
    a.x += vx / sl * 0.08; a.y += vy / sl * 0.08; this.level.resolve(a);
    if (src && src.team === 0) { this.stats.hits++; sfx('hit', 0.5); this.hitMark = 0.12; }
    this.blood(a.x, a.y, vx / sl, vy / sl, 5);
    if (a.state !== 'alert') { this.alert(a); a.angle = Math.atan2(-vy, -vx); }
    if (a.hp <= 0) {
      a.alive = false; this.stats.kills++; sfx('thud', 0.7, a.x, a.y);
      a.deadAngle = Math.atan2(vy, vx);
      this.decal('blood', a.x + vx / sl * 0.3, a.y + vy / sl * 0.3, 0.55);
      this.dropLoot(a);
    }
  }

  makeNoise(x, y, radius) {
    for (const c of this.actors) if (c.kind === 'civ' && radius > 5 && Math.hypot(c.x - x, c.y - y) < 7) {
      if (c.duck <= 0 && Math.random() < 0.25) this.say(c, ['Mon Dieu!', 'Non, non!', 'Aïe!'][(Math.random() * 3) | 0], '#e0d6c2');
      c.duck = 3;
    }
    for (const e of this.actors) {
      if (e.kind !== 'enemy' || !e.alive || e.state === 'alert') continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < radius) { e.aware = Math.max(e.aware, 0.7); e.angle = Math.atan2(y - e.y, x - e.x); if (d < radius * 0.6) this.alert(e); }
    }
  }

  alert(e) {
    if (e.state === 'alert' || !e.alive) return;
    if (this.player.disguised) this.blowCover(e.type === 'dog' ? 'The dog smelled the airmen' : 'The alarm was raised');
    e.state = 'alert'; e.aware = 1; e.reactT = rand(0.35, 0.7); e.alertT = this.t;
    if (e.type === 'dog') { this.bark(e); }
    else if (Math.random() < 0.35) this.say(e, SHOUTS[(Math.random() * SHOUTS.length) | 0], '#ffd27a');
    if (e.type === 'officer') { sfx('whistle', 0.9, e.x, e.y); this.say(e, '*WHISTLE*', '#ffd27a'); }
    const R = e.type === 'officer' ? 15 : e.type === 'dog' ? 10 : 7;
    for (const o of this.actors) {
      if (o.kind !== 'enemy' || !o.alive || o.state === 'alert' || o === e) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) < R) o.alertDelay = rand(0.4, 1.1);
    }
  }

  // ------------------------------------------------------------------ enemies
  updateEnemy(e, dt) {
    if (e.type === 'dog') return this.updateDog(e, dt);
    if (e.type === 'checker' && this.player.disguised) return this.updateChecker(e, dt);
    const L = this.level, P = this.player, st = e.st;
    e.fireCd -= dt; e.reactT -= dt; e.retargetT -= dt;
    if (e.alertDelay > 0) { e.alertDelay -= dt; if (e.alertDelay <= 0) this.alert(e); }

    if (e.retargetT <= 0) {
      e.retargetT = 2; e.tgt = P;
      for (const a of this.airmen) {
        if (a.alive && a.state === 'follow' && dist(e, a) < dist(e, P) - 1 && Math.random() < 0.3) e.tgt = a;
      }
    }
    let T = e.tgt && e.tgt.alive && (e.tgt === P || e.tgt.state === 'follow') ? e.tgt : P;
    if (!P.alive) T = null;
    const dx = T ? T.x - e.x : 0, dy = T ? T.y - e.y : 0, d = Math.hypot(dx, dy);
    const toT = Math.atan2(dy, dx);
    const vision = st.vision * (this.night ? 0.72 : 1);
    const canSee = !!T && d < vision && L.los(e.x, e.y, T.x, T.y);
    e.seesP = canSee && T === P && (e.state === 'alert' || Math.abs(angDiff(e.angle, toT)) < 1.1);

    let mvx = 0, mvy = 0, spd = st.speed;

    if (e.state === 'idle') {
      // idle: look around, smg troopers wander a bit, patrols walk their beat
      if (e.patrol) {
        const pt = e.patrol, goal = pt.pts[pt.i];
        if (pt.wait > 0) { pt.wait -= dt; e.angle += angDiff(e.angle, pt.look) * Math.min(1, dt * 3); }
        else {
          const gx = goal.x - e.x, gy = goal.y - e.y, gl = Math.hypot(gx, gy);
          if (gl < 0.15) { pt.i = 1 - pt.i; pt.wait = rand(1.2, 2.4); pt.look = Math.atan2(gy, gx) + rand(-0.8, 0.8); }
          else { mvx = gx / gl; mvy = gy / gl; spd = 1.25; e.angle += angDiff(e.angle, Math.atan2(gy, gx)) * Math.min(1, dt * 6); }
        }
        e.look0 = e.angle;
      } else e.angle = e.look0 + Math.sin(this.t * (e.type === 'mg' ? 0.6 : 0.4) + e.seed) * (e.type === 'mg' ? 0.7 : 1.0);
      // spotting a fallen comrade raises the alarm
      e.bodyT = (e.bodyT || 0) - dt;
      if (e.bodyT <= 0) {
        e.bodyT = 0.5;
        for (const o of this.actors) {
          if (o.kind !== 'enemy' || o.alive || o.found || o.deadT < 0.6) continue;
          const bd = Math.hypot(o.x - e.x, o.y - e.y);
          if (bd < vision * 0.8 && Math.abs(angDiff(e.angle, Math.atan2(o.y - e.y, o.x - e.x))) < 1.1 && L.los(e.x, e.y, o.x, o.y)) {
            o.found = true; this.say(e, BODY_SHOUTS[(Math.random() * BODY_SHOUTS.length) | 0], '#ffd27a');
            this.alert(e); e.angle = Math.atan2(o.y - e.y, o.x - e.x);
            break;
          }
        }
      }
      if (e.type === 'smg') {
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = rand(3, 7);
          const a = rand(0, TAU), r = rand(1, 3);
          const wx = e.x + Math.cos(a) * r, wy = e.y + Math.sin(a) * r;
          e.wander = L.walkClear(e.x, e.y, wx, wy, e.r) ? { x: wx, y: wy } : null;
        }
        if (e.wander) {
          const wx = e.wander.x - e.x, wy = e.wander.y - e.y, wl = Math.hypot(wx, wy);
          if (wl < 0.2) { e.wander = null; e.look0 = e.angle; }
          else { mvx = wx / wl; mvy = wy / wl; spd = 1.1; e.angle = Math.atan2(wy, wx); e.look0 = e.angle; }
        }
      }
      if (canSee && T === P && !P.disguised) {
        const inFov = Math.abs(angDiff(e.angle, toT)) < (e.type === 'mg' ? 0.8 : 1.1);
        const pSpeed = Math.hypot(P.vx, P.vy);
        if (inFov) e.aware += dt * (d < 4 ? 3 : 0.5 + 1.8 * (vision - d) / vision) * (P.rollT > 0 ? 0.6 : 1);
        else if (d < 3 && pSpeed > 2.8) e.aware += dt * 1.6;   // hears you running up behind him — creep instead
        else e.aware -= dt * 0.15;
      } else e.aware -= dt * 0.2;
      e.aware = Math.max(0, e.aware);
      if (e.aware > 0.35 && T && canSee) { e.angle += angDiff(e.angle, toT) * Math.min(1, dt * 3); e.look0 = e.angle; mvx = mvy = 0; if (e.patrol) e.patrol.wait = 0.5; }
      if (e.aware >= 1) this.alert(e);
    } else if (T) {
      // alert: fight
      if (canSee) e.lostT = 0; else e.lostT += dt;
      const want = canSee || e.type === 'mg' ? toT : e.angle;
      e.angle += Math.max(-st.turn * dt, Math.min(st.turn * dt, angDiff(e.angle, want)));

      const W = e.gun;
      if (canSee && d < W.range && e.reactT <= 0 && Math.abs(angDiff(e.angle, toT)) < 0.22 && e.fireCd <= 0) {
        const moving = Math.hypot(T.vx || 0, T.vy || 0) > 1 ? 1.4 : 1;
        if (e.type === 'rifle') { this.fire(e, W, e.angle, moving); e.fireCd = rand(1.2, 1.9); }
        else if (e.type === 'officer') { this.fire(e, W, e.angle, moving); e.fireCd = rand(0.6, 1.0); }
        else {
          if (e.burst <= 0) e.burst = e.type === 'mg' ? (10 + Math.random() * 5) | 0 : (4 + Math.random() * 3) | 0;
          this.fire(e, W, e.angle, moving); e.burst--;
          e.fireCd = e.burst > 0 ? 1 / W.rof : (e.type === 'mg' ? rand(1.1, 1.6) : rand(0.7, 1.2));
        }
      }

      if (e.fleeT > 0) {
        e.fleeT -= dt;
        const fx = e.x - e.flee.x, fy = e.y - e.flee.y, fl = Math.hypot(fx, fy) || 1;
        mvx = fx / fl; mvy = fy / fl; spd = st.speed * 1.4;
      } else if (e.type !== 'mg') {
        if (canSee && d < st.hold) {
          e.strafeT -= dt;
          if (e.strafeT <= 0) { e.strafeT = rand(0.8, 1.8); e.strafeDir = [-1, 0, 0, 1][(Math.random() * 4) | 0]; }
          mvx = -Math.sin(toT) * e.strafeDir; mvy = Math.cos(toT) * e.strafeDir; spd = st.speed * 0.55;
        } else if (d < 24) {
          // advance: straight if clear, otherwise follow the flow field to the player
          if (canSee && L.walkClear(e.x, e.y, T.x, T.y, e.r)) { mvx = dx / d; mvy = dy / d; }
          else { const f = L.flowDir(e.x, e.y); if (f) { mvx = f.x; mvy = f.y; } }
          if (!canSee && (mvx || mvy)) e.angle += angDiff(e.angle, Math.atan2(mvy, mvx)) * Math.min(1, dt * 8);
        }
      }
      // flush you out of cover with a grenade
      if (e.nades > 0 && !canSee && e.lostT > 2.5 && d < 10 && d > 3.5 && Math.random() < dt * 0.6) {
        e.nades--; this.throwGrenade(e, { x: T.x + rand(-0.8, 0.8), y: T.y + rand(-0.8, 0.8) }, 2.1);
        this.say(e, 'Granate!', '#ff9a7a');
      }
    }

    if (mvx || mvy) {
      spd *= L.slowAt(e.x, e.y);
      e.vx = mvx * spd; e.vy = mvy * spd;
      e.x += e.vx * dt; e.y += e.vy * dt; L.resolve(e); this.pushBarrels(e);
      e.walk += spd * dt * 2.4;
    } else { e.vx = e.vy = 0; }
  }

  // ------------------------------------------------------------------ disguise
  blowCover(reason) {
    const P = this.player;
    if (!P.disguised) return;
    P.disguised = false; P.cover = 0; this.stats.blown = true; this.papersCheck = null;
    this.hooks.message(`COVER BLOWN — ${reason}`, 2.6);
    sfx('whistle', 0.9);
    for (const e of this.actors) {
      if (e.kind !== 'enemy' || !e.alive || e.state === 'alert') continue;
      if (e.type === 'checker') { e.st = ENEMY.officer; e.checking = null; }
      const d = dist(e, P);
      if (d < 30) e.alertDelay = 0.15 + d * 0.04;
    }
  }
  updateChecker(e, dt) {
    const P = this.player, L = this.level;
    e.flash = Math.max(0, e.flash - dt);
    if (!e.checked) { e.checked = new Map(); e.dir = 1; }
    const finish = (t, txt) => {
      e.checked.set(t, this.t); e.checking = null; e.papersOk = false; e.warned = false; e.saidAir = false;
      this.say(e, txt, '#ffd27a');
      if (t === P) { this.papersCheck = null; sfx('stamp', 0.5); this.stats.checks = (this.stats.checks || 0) + 1; }
    };
    if (e.checking) {
      const t = e.checking; e.checkT -= dt;
      e.angle = Math.atan2(t.y - e.y, t.x - e.x);
      const d = dist(e, t);
      if (!t.alive) { e.checking = null; if (t === P) this.papersCheck = null; return; }
      if (d > 1.3) { // follows you if you try to walk off
        const mx = (t.x - e.x) / d, my = (t.y - e.y) / d; e.vx = mx * 2; e.vy = my * 2;
        e.x += e.vx * dt; e.y += e.vy * dt; L.resolve(e); e.walk += 2 * dt * 2.4;
        if (t === P && d > 3) { P.cover -= dt * 0.5; }
      } else e.vx = e.vy = 0;
      if (t === P) {
        this.papersCheck = e;
        if (e.papersOk) finish(t, 'In Ordnung. Gute Reise.');
        else if (e.checkT <= 0) {
          if (e.warned) this.blowCover('You froze at the papers check');
          else { e.warned = true; e.checkT = 3; P.cover -= 0.3; this.say(e, 'Papiere! SOFORT!', '#ff9a7a'); }
        }
      } else if (t.kind === 'airman') {
        if (!e.saidAir && e.checkT < 1.2) { e.saidAir = true; this.say(t, P.alive && dist(P, t) < 3.5 ? '...' : 'Uh... oui? Bonjour?', '#c9f0ff'); }
        if (e.checkT <= 0) {
          if (P.alive && dist(P, t) < 3.5) finish(t, '...Na gut. Weiter.');
          else { this.say(e, 'Der spricht kein Französisch!', '#ff9a7a'); this.blowCover("An airman couldn't answer the Feldgendarm"); }
        }
      } else if (e.checkT <= 0) finish(t, 'Merci.');
      return;
    }
    // walk the aisle, turning round at the ends of the train
    const aisle = 7.5;
    if (e.x > 113 && e.dir > 0) e.dir = -1;
    if (e.x < 19 && e.dir < 0) e.dir = 1;
    const mx = e.dir, my = Math.max(-1, Math.min(1, (aisle - e.y) * 2)), ml = Math.hypot(mx, my);
    e.vx = mx / ml * e.st.speed; e.vy = my / ml * e.st.speed;
    e.x += e.vx * dt; e.y += e.vy * dt; L.resolve(e); e.walk += e.st.speed * dt * 2.4;
    e.angle += angDiff(e.angle, Math.atan2(e.vy, e.vx)) * Math.min(1, dt * 6);
    // anyone to check?
    const cands = [P, ...this.airmen.filter(a => a.alive && a.state === 'follow'), ...this.actors.filter(a => a.kind === 'civ')];
    for (const c of cands) {
      if (!c.alive) continue;
      const dx = Math.abs(c.x - e.x), dy = Math.abs(c.y - e.y);
      if (!(dist(c, e) < 1.5 || (dx < 0.7 && dy < 2.6))) continue;
      if (this.t - (e.checked.get(c) ?? -99) < 45) continue;
      e.checking = c; e.checkT = c === P ? 3.5 : c.kind === 'airman' ? 2.4 : 1.0;
      this.say(e, c === P ? 'Papiere, bitte.' : c.kind === 'airman' ? 'Ihre Papiere?' : 'Papiere.', '#ffd27a');
      break;
    }
  }

  // ------------------------------------------------------------------ the train
  updateTrain(dt) {
    const T = this.tunnel, L = this.level;
    this.scroll += dt * 14;
    this.clackT -= dt;
    if (this.clackT <= 0) { this.clackT = 0.5; sfx('clack', 0.3); }
    this.cam.shake = Math.max(this.cam.shake, 0.015);
    const sweep = () => {
      const P = this.player;
      if (P.alive && L.ch(Math.floor(P.x), Math.floor(P.y)) === 'L') {
        this.damage(P, 45, { x: P.x, y: P.y - 1, team: -1 }, 0, 1); this.hooks.message('The tunnel wall clipped you!', 1.4);
      }
      for (const a of this.airmen) if (a.alive && a.state === 'follow' && L.ch(Math.floor(a.x), Math.floor(a.y)) === 'L') {
        a.hp = 0; a.alive = false; a.state = 'dead'; this.stats.lost++; this.hooks.message('An airman was knocked off the train!', 1.8);
      }
    };
    if (!T.active) {
      if (this.t > T.next - 6 && !T.warned) { T.warned = true; this.hooks.message('TUNNEL AHEAD — get off the running boards!', 3); sfx('trainwhistle', 0.9); }
      if (this.t >= T.next) { T.active = 4.5; T.warned = false; T.hitT = 0; sfx('rumble', 0.9); }
    } else {
      T.hitT -= dt; if (T.hitT <= 0) { T.hitT = 0.8; sweep(); }
      T.active -= dt;
      if (T.active <= 0) { T.active = 0; T.next = this.t + rand(35, 50); }
    }
  }

  // ------------------------------------------------------------------ dogs
  bark(e) {
    if (this.t - (e.barkAt ?? -9) < 1.2) return;
    e.barkAt = this.t; sfx('bark', 0.9, e.x, e.y);
    this.say(e, DOG_BARKS[(Math.random() * DOG_BARKS.length) | 0], '#ffd27a');
  }
  scareDog(e) {
    e.scared = true; e.scaredT = 0; e.fetch = null; sfx('yelp', 0.9, e.x, e.y);
    for (const g of this.grenades) if (g.carrier === e) { g.carrier = null; g.z = 0.3; }
    this.texts.push({ text: 'Yelp! (ran off)', x: e.x, y: e.y, z: 1.2, life: 1.2, max: 1.2, color: '#e8f5c8', rise: true });
  }
  dogMove(e, tx, ty, spd, dt) {
    const L = this.level, dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
    if (d < 0.05) { e.vx = e.vy = 0; return d; }
    let mx = dx / d, my = dy / d;
    if (!L.walkClear(e.x, e.y, tx, ty, e.r)) {
      // toward the player we can use the shared flow field; otherwise slide along walls
      const f = Math.hypot(tx - this.player.x, ty - this.player.y) < 1.5 ? L.flowDir(e.x, e.y) : null;
      if (f) { mx = f.x; my = f.y; }
    }
    spd *= L.slowAt(e.x, e.y);
    e.vx = mx * spd; e.vy = my * spd;
    e.x += e.vx * dt; e.y += e.vy * dt; L.resolve(e); this.pushBarrels(e);
    e.angle += angDiff(e.angle, Math.atan2(my, mx)) * Math.min(1, dt * 12);
    e.walk += spd * dt * 3;
    return d;
  }
  updateDog(e, dt) {
    const L = this.level, P = this.player;
    e.flash = Math.max(0, e.flash - dt);
    if (e.scared) { // runs off whimpering and leaves the map
      e.scaredT += dt; e.fade = Math.max(0, 1 - e.scaredT / 2.5);
      const ax = e.x - P.x, ay = e.y - P.y, al = Math.hypot(ax, ay) || 1;
      this.dogMove(e, e.x + ax / al * 3, e.y + ay / al * 3, 6, dt);
      if (e.scaredT > 2.5) { e.alive = false; e.hidden = true; e.found = true; }
      return;
    }
    e.biteCd -= dt; e.runT = Math.max(0, (e.runT || 0) - dt);
    if (e.runT > 0 && e.runFrom) { // just dropped a live grenade at someone's feet
      const ax = e.x - e.runFrom.x, ay = e.y - e.runFrom.y, al = Math.hypot(ax, ay) || 1;
      this.dogMove(e, e.x + ax / al * 3, e.y + ay / al * 3, 6, dt); return;
    }
    if (e.fetch) {
      const g = e.fetch;
      if (g.dead) { e.fetch = null; return; }
      if (!g.carrier) {
        if (this.dogMove(e, g.x, g.y, 6, dt) < 0.75 && g.z < 1.0 && Math.hypot(g.vx, g.vy) < 2) { g.carrier = e; this.say(e, '*proud panting*', '#e8f5c8'); }
        return;
      }
      // bring it back to the handler
      let h = null, hd = Infinity;
      for (const o of this.actors) if (o.kind === 'enemy' && o.alive && o.type !== 'dog') { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < hd) { hd = d; h = o; } }
      if (!h) { g.carrier = null; e.fetch = null; return; }
      if (this.dogMove(e, h.x, h.y, 6, dt) < 0.9) {
        g.carrier = null; g.x = h.x + rand(-0.2, 0.2); g.y = h.y + rand(-0.2, 0.2); g.z = 0; g.landed = true;
        e.fetch = null; e.runT = 1.6; e.runFrom = { x: g.x, y: g.y };
        this.say(h, 'Nein! NEIN! Böser Hund!', '#ff9a7a'); h.fleeT = 0.6; h.flee = { x: g.x, y: g.y };
      }
      return;
    }
    // nose: dogs smell you through walls up close and see you further out
    const d = dist(e, P);
    const smells = P.alive && (this.def.disguise ? d < 1.7 : (d < 2.6 || (d < 4.6 && L.los(e.x, e.y, P.x, P.y))));
    const sees = P.alive && !this.def.disguise && d < e.st.vision * (this.night ? 0.8 : 1) && Math.abs(angDiff(e.angle, Math.atan2(P.y - e.y, P.x - e.x))) < 1.3 && L.los(e.x, e.y, P.x, P.y);
    if (e.state === 'idle') {
      if (smells || sees) e.aware += dt * (smells ? 2.6 : 1.4); else e.aware = Math.max(0, e.aware - dt * 0.3);
      if (e.aware > 0.3) { e.angle += angDiff(e.angle, Math.atan2(P.y - e.y, P.x - e.x)) * Math.min(1, dt * 5); if (Math.random() < dt * 1.5) { sfx('growl', 0.5, e.x, e.y); } }
      if (e.aware >= 1) this.alert(e);
      // sniff around the post
      else if (e.aware < 0.3 && !this.def.disguise) { // (on the train the dog lies still in its corner)
        e.wanderT = (e.wanderT || 0) - dt;
        if (e.wanderT <= 0 || !e.wander) { e.wanderT = rand(2, 4); const a = rand(0, TAU), r = rand(0.5, 2); e.wander = { x: e.home.x + Math.cos(a) * r, y: e.home.y + Math.sin(a) * r }; }
        if (L.walkClear(e.x, e.y, e.wander.x, e.wander.y, e.r)) { if (this.dogMove(e, e.wander.x, e.wander.y, 1.4, dt) < 0.2) e.wander = null; } else e.wander = null;
      }
      return;
    }
    // alert: chase and bite
    if (!P.alive) return;
    if (Math.random() < dt * 0.6) this.bark(e);
    if (d > 0.7) this.dogMove(e, P.x, P.y, e.st.speed, dt);
    else {
      e.vx = e.vy = 0; e.angle = Math.atan2(P.y - e.y, P.x - e.x);
      if (e.biteCd <= 0 && P.rollT <= 0) { e.biteCd = 0.8; sfx('bite', 0.8); this.damage(P, 11, e); }
    }
  }

  // patrol: walk back and forth along the longest clear line from the spawn point
  setupPatrol(e) {
    const L = this.level;
    let best = null, bl = 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let n = 0;
      while (n < 6 && L.walkClear(e.x, e.y, e.x + dx * (n + 1), e.y + dy * (n + 1), e.r + 0.05)) n++;
      if (n > bl) { bl = n; best = { x: e.x + dx * n, y: e.y + dy * n }; }
    }
    if (best) { e.patrol = { pts: [{ x: e.x, y: e.y }, best], i: 1, wait: rand(0, 1.5), look: e.angle }; e.angle = Math.atan2(best.y - e.y, best.x - e.x); }
  }

  // ------------------------------------------------------------------ searchlights
  updateLamps(dt) {
    const L = this.level, P = this.player;
    for (const l of this.lamps) {
      if (!l.on) continue;
      let seen = null;
      for (const a of [P, ...this.airmen]) {
        if (!a.alive || (a.kind === 'airman' && a.state !== 'follow')) continue;
        const d = Math.hypot(a.x - l.x, a.y - l.y);
        if (d > l.range || d < 0.8) continue;
        if (Math.abs(angDiff(l.angle, Math.atan2(a.y - l.y, a.x - l.x))) > l.half) continue;
        if (!L.los(l.x, l.y, a.x, a.y)) continue;
        seen = a; break;
      }
      if (seen) {
        l.lock = 2.2; l.track = seen; l.spotT += dt;
        if (l.spotT > 0.3 && this.t - (l.raisedAt ?? -99) > 6) {
          l.raisedAt = this.t;
          this.hooks.message('Spotted by the searchlight!', 1.6); sfx('siren', 0.8, l.x, l.y);
          for (const e of this.actors) if (e.kind === 'enemy' && e.alive && Math.hypot(e.x - l.x, e.y - l.y) < 18) { this.alert(e); e.alertDelay = -1; }
        }
      } else l.spotT = Math.max(0, l.spotT - dt);
      let want;
      if (l.lock > 0 && l.track && l.track.alive) { l.lock -= dt; want = Math.atan2(l.track.y - l.y, l.track.x - l.x); }
      else want = l.base + Math.sin(this.t * 0.45 + l.seed) * 0.95;
      const rate = l.lock > 0 ? 2.6 : 0.9;
      l.angle += Math.max(-rate * dt, Math.min(rate * dt, angDiff(l.angle, want)));
    }
  }
  hitLamp(x, y) {
    for (const l of this.lamps) {
      if (!l.on || Math.hypot(l.x - x, l.y - y) > 0.8) continue;
      l.hp--; this.sparks(l.x, l.y, 3.2, 4);
      if (l.hp <= 0) {
        l.on = false; sfx('glass', 0.9, l.x, l.y); this.sparks(l.x, l.y, 3.2, 16);
        this.hooks.message('Searchlight out', 1.2);
      }
    }
  }

  // ------------------------------------------------------------------ airmen
  updateAirman(a, dt) {
    const P = this.player, L = this.level;
    if (a.state === 'held') {
      const near = P.alive && dist(a, P) < 1.4;
      a.free = near ? a.free + dt : Math.max(0, a.free - dt * 2);
      if (near) a.angle = Math.atan2(P.y - a.y, P.x - a.x);
      if (a.free >= 0.9) {
        a.state = 'follow'; sfx('free', 0.8);
        this.say(a, THANKS[(Math.random() * THANKS.length) | 0], '#c9f0ff');
        const left = this.airmen.filter(x => x.state === 'held').length;
        this.hooks.message(left ? `Airman freed — ${left} still held` : 'All airmen freed — get to the boat!', 1.8);
      }
      return;
    }
    if (a.state === 'boarding') {
      const bx = this.boat.x - a.x, by = this.boat.y - a.y, bl = Math.hypot(bx, by);
      if (bl > 0.3) { a.x += bx / bl * 3 * dt; a.y += by / bl * 3 * dt; a.angle = Math.atan2(by, bx); a.walk += 3 * dt * 2.4; }
      a.fade -= dt * 0.8;
      if (a.fade <= 0) { a.state = 'extracted'; a.alive = false; a.hidden = true; }
      return;
    }
    // follow the player
    if (L.isExtract(a.x, a.y)) {
      a.state = 'boarding'; this.stats.saved++;
      this.say(a, 'Made it!', '#c9f0ff'); sfx('pickup', 0.7);
      this.hooks.message(`Airman extracted (${this.stats.saved}/${this.airmen.length})`, 1.6);
      return;
    }
    const d = dist(a, P);
    let mvx = 0, mvy = 0;
    if (d > 1.7 && P.alive) {
      if (d < 8 && L.los(a.x, a.y, P.x, P.y) && L.walkClear(a.x, a.y, P.x, P.y, a.r)) { mvx = (P.x - a.x) / d; mvy = (P.y - a.y) / d; }
      else { const f = L.flowDir(a.x, a.y); if (f) { mvx = f.x; mvy = f.y; } }
    }
    // airmen near the dock head for the boat on their own
    if (this.extractCenter && Math.hypot(a.x - this.extractCenter.x, a.y - this.extractCenter.y) < 7.5) {
      const ex = this.extractCenter.x - a.x, ey = this.extractCenter.y - a.y, el = Math.hypot(ex, ey) || 1;
      mvx = ex / el; mvy = ey / el;
    }
    const spd = (d > 5 ? 4.8 : 3.8) * L.slowAt(a.x, a.y);
    if (mvx || mvy) {
      a.vx = mvx * spd; a.vy = mvy * spd;
      a.x += a.vx * dt; a.y += a.vy * dt; L.resolve(a); this.pushBarrels(a);
      a.angle += angDiff(a.angle, Math.atan2(mvy, mvx)) * Math.min(1, dt * 10);
      if (L.slowAt(a.x, a.y) < 1 && Math.random() < dt * 6) this.splash(a.x, a.y);
      a.walk += spd * dt * 2.4;
    } else a.vx = a.vy = 0;
  }

  separate() {
    const A = this.actors.filter(a => a.alive);
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = (rr - d) / 2, nx = dx / d, ny = dy / d;
      const wt = o => o.kind === 'civ' ? 0.02 : o.kind === 'player' || o.type === 'mg' ? 0.2 : 1;
      const wa = wt(a), wb = wt(b);
      a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push * wb; b.y += ny * push * wb;
    }
    for (const a of A) this.level.resolve(a);
  }
  pushBarrels(a) {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const dx = a.x - b.x, dy = a.y - b.y, rr = a.r + b.r, d = Math.hypot(dx, dy);
      if (d < rr && d > 1e-4) { a.x = b.x + dx / d * rr; a.y = b.y + dy / d * rr; }
    }
  }

  // ------------------------------------------------------------------ grenades
  // launch a grenade so that it lands on (tx, ty)
  launch(sh, tx, ty) {
    const dx = tx - sh.x, dy = ty - sh.y, d = Math.hypot(dx, dy), T = 0.45 + d * 0.035;
    return { x: sh.x, y: sh.y, z: 1.0, vx: dx / T * 0.92, vy: dy / T * 0.92, vz: 10 * T - 1.0 / T };
  }
  // one physics step; returns 'bounce' / 'land' events for sound + AI
  stepGrenade(g, dt) {
    const L = this.level;
    let ev = null;
    g.vz -= 20 * dt;
    const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
    const blocked = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return L.solid(tx, ty) && (L.tile(tx, ty).h || 0) > g.z; };
    if (blocked(nx, g.y)) { g.vx *= -0.45; ev = 'bounce'; } else g.x = nx;
    if (blocked(g.x, ny)) { g.vy *= -0.45; ev = 'bounce'; } else g.y = ny;
    g.z += g.vz * dt;
    const tx = Math.floor(g.x), ty = Math.floor(g.y);
    const floor = L.solid(tx, ty) ? (L.tile(tx, ty).h || 0) : 0;
    if (g.z < floor) {
      g.z = floor;
      if (g.vz < -3) { g.vz = -g.vz * 0.3; g.vx *= 0.55; g.vy *= 0.55; ev = 'bounce'; }
      else { g.vz = 0; g.vx *= Math.max(0, 1 - 5 * dt); g.vy *= Math.max(0, 1 - 5 * dt); }
      if (!g.landed) { g.landed = true; ev = 'land'; }
    }
    return ev;
  }
  // predicted path for the cooking preview
  predict(tx, ty, fuseLeft) {
    const g = Object.assign(this.launch(this.player, tx, ty), { landed: false });
    const pts = [], dt = 1 / 30;
    for (let t = 0; t < Math.min(fuseLeft, 2.5); t += dt) {
      this.stepGrenade(g, dt);
      pts.push([g.x, g.y, g.z]);
      if (g.landed && Math.hypot(g.vx, g.vy) < 0.3) break;
    }
    return pts;
  }
  throwGrenade(sh, target, fuse = 2.1) {
    const g = Object.assign(this.launch(sh, target.x, target.y), { fuse, owner: sh, landed: false });
    this.grenades.push(g);
    if (sh.kind !== 'player') sfx('pin', 0.7, sh.x, sh.y); else sfx('roll', 0.35);
  }
  updateGrenades(dt) {
    for (const g of this.grenades) {
      g.fuse -= dt;
      if (g.carrier) { // in a dog's mouth
        const c = g.carrier;
        g.x = c.x + Math.cos(c.angle) * 0.32; g.y = c.y + Math.sin(c.angle) * 0.32; g.z = 0.35; g.vx = g.vy = g.vz = 0;
        if (g.fuse <= 0) { g.dead = true; this.explode(g.x, g.y, 1); }
        continue;
      }
      const ev = this.stepGrenade(g, dt);
      if (ev === 'land' && g.owner === this.player) {
        // the nearest good boy goes for it
        let dog = null, dd = 8;
        for (const e of this.actors) if (e.type === 'dog' && e.alive && !e.scared && !e.fetch) { const d = Math.hypot(e.x - g.x, e.y - g.y); if (d < dd) { dd = d; dog = e; } }
        if (dog) { dog.fetch = g; if (dog.state !== 'alert') this.alert(dog); }
      }
      if (ev === 'bounce' || ev === 'land') sfx('bounce', 0.5, g.x, g.y);
      if (ev === 'land' && g.fuse > 0.6) {
        // nearby enemies dive away from it — cook it so they can't
        for (const e of this.actors) {
          if (e.kind === 'enemy' && e.alive && e.type !== 'mg' && Math.hypot(e.x - g.x, e.y - g.y) < 3.4) {
            e.fleeT = Math.min(1.4, g.fuse); e.flee = { x: g.x, y: g.y }; if (e.state !== 'alert') this.alert(e);
            if (Math.random() < 0.5) this.say(e, 'Granate!', '#ff9a7a');
          }
        }
      }
      if (g.fuse <= 0) { g.dead = true; this.explode(g.x, g.y, 1); }
    }
    this.grenades = this.grenades.filter(g => !g.dead);
  }

  explode(x, y, power = 1) {
    const L = this.level, R = 3.2 * power;
    sfx('boom', 1, x, y);
    const pd = Math.hypot(this.player.x - x, this.player.y - y);
    this.cam.shake = Math.max(this.cam.shake, Math.max(0.1, 0.7 - pd * 0.05));
    this.lights.push({ x, y, life: 0.25, max: 0.25, r: 9 });
    this.parts.push({ kind: 'blast', x, y, z: 0.3, life: 0.35, max: 0.35, size: R });
    for (let i = 0; i < 22; i++) {
      const a = rand(0, TAU), s = rand(1, 6);
      this.parts.push({ kind: 'fire', x, y, z: rand(0.1, 0.8), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(1, 5), life: rand(0.25, 0.6), max: 0.6, size: rand(0.3, 0.7), drag: 3 });
    }
    for (let i = 0; i < 18; i++) {
      const a = rand(0, TAU), s = rand(0.5, 2.5);
      this.parts.push({ kind: 'smoke', x: x + rand(-0.5, 0.5), y: y + rand(-0.5, 0.5), z: rand(0.2, 0.8), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.2, 0.7), life: rand(1.2, 2.4), max: 2.4, size: rand(0.35, 0.65), grow: 0.45, drag: 1.5, shade: rand(55, 95) });
    }
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU), s = rand(3, 9);
      this.parts.push({ kind: 'debris', x, y, z: 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(3, 9), life: rand(0.6, 1.2), max: 1.2, size: rand(0.05, 0.12), grav: 22 });
    }
    this.decal('scorch', x, y, R * 0.55);
    this.makeNoise(x, y, 16);
    for (const a of this.actors) {
      if (!a.alive || (a.kind === 'airman' && a.state !== 'follow')) continue;
      if (a.type === 'dog') { if (Math.hypot(a.x - x, a.y - y) < R * 1.5 && !a.scared) this.scareDog(a); continue; }
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < R && L.los(x, y, a.x, a.y)) {
        let dmg = 150 * Math.pow(1 - d / R, 0.8);
        if (a.kind === 'player') { if (a.rollT > 0) dmg *= 0.5; dmg *= 0.6; }
        this.damage(a, dmg, { x, y, team: -1 }, a.x - x, a.y - y);
      }
    }
    for (const b of this.barrels) {
      if (b.alive && Math.hypot(b.x - x, b.y - y) < R) { b.alive = false; this.pendingBlasts.push({ x: b.x, y: b.y, t: 0.18, power: 1.15 }); }
    }
  }

  // ------------------------------------------------------------------ pickups
  updatePickups(dt) {
    const P = this.player;
    for (const p of this.pickups) {
      if (!p.alive) continue;
      p.bob += dt * 3;
      if (!P.alive || Math.hypot(p.x - P.x, p.y - P.y) > 0.75) continue;
      let text = null;
      if (p.type === 'h' && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 50); text = '+50 HEALTH'; }
      else if (p.type === 'g' && P.grenades < 5) { P.grenades = Math.min(5, P.grenades + (p.small ? 1 : 2)); text = p.small ? '+1 GRENADE' : '+2 GRENADES'; }
      else if (p.type === 'a') {
        const k = p.small ? 1 : 2;
        if (P.guns.some(g => g.reserve < WEAPONS[g.id].maxReserve)) {
          for (const g of P.guns) g.reserve = Math.min(WEAPONS[g.id].maxReserve, g.reserve + WEAPONS[g.id].mag * k);
          text = '+AMMO';
        }
      }
      else if (p.type === 'w') { // a dropped weapon: same gun = ammo, different gun = offer a swap
        const own = P.guns.find(g => g.id === p.gun);
        if (own) {
          if (own.reserve < WEAPONS[p.gun].maxReserve) { own.reserve = Math.min(WEAPONS[p.gun].maxReserve, own.reserve + WEAPONS[p.gun].mag); text = `+${WEAPONS[p.gun].name.toUpperCase()} AMMO`; }
        }
      }
      if (text) { p.alive = false; sfx('pickup', 0.7); this.texts.push({ text, x: p.x, y: p.y, z: 1.2, life: 1.2, max: 1.2, color: '#e8f5c8', rise: true }); }
    }
  }

  dropLoot(a) {
    const r = Math.random(), gun = DROPS[a.type];
    if (gun && r < 0.45) this.pickups.push({ type: 'w', gun, x: a.x + rand(-0.2, 0.2), y: a.y + rand(-0.2, 0.2), alive: true, bob: 0, a: rand(0, TAU) });
    else if (r < 0.65) this.pickups.push({ type: 'a', x: a.x, y: a.y, alive: true, small: true, bob: 0 });
    else if (r < 0.72) this.pickups.push({ type: 'g', x: a.x, y: a.y, alive: true, small: true, bob: 0 });
  }

  // weapon on the ground you can swap for (floating TAKE button)
  findTakeable() {
    const P = this.player; if (!P.alive) return null;
    let best = null, bd = 0.9;
    for (const p of this.pickups) {
      if (!p.alive || p.type !== 'w' || P.guns.some(g => g.id === p.gun)) continue;
      const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  takeWeapon(p) {
    const P = this.player, old = P.guns[P.wi];
    this.pickups.push({ type: 'w', gun: old.id, x: P.x + rand(-0.3, 0.3), y: P.y + rand(-0.3, 0.3), alive: true, bob: 0, mag: old.mag, reserve: old.reserve, a: rand(0, TAU) });
    P.guns[P.wi] = { id: p.gun, mag: p.mag ?? WEAPONS[p.gun].mag, reserve: p.reserve ?? Math.round(WEAPONS[p.gun].reserve * 0.5) };
    p.alive = false; P.reload = 0; P.steady = 0; P.fireCd = 0.3;
    sfx('reload', 0.7); this.hooks.message(`Picked up ${WEAPONS[p.gun].name}`, 1.2);
  }

  // ------------------------------------------------------------------ FX helpers
  say(a, text, color) { this.texts.push({ text, follow: a, x: a.x, y: a.y, z: 1.5, life: 1.8, max: 1.8, color }); }
  decal(type, x, y, s) { this.decals.push({ type, x, y, s, a: rand(0, TAU) }); }
  dust(x, y, n, z = 0.1) {
    for (let i = 0; i < n; i++) this.parts.push({ kind: 'smoke', x, y, z, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(0.2, 0.8), life: rand(0.4, 0.9), max: 0.9, size: rand(0.15, 0.3), grow: 0.6, drag: 3, shade: 150 });
  }
  sparks(x, y, z, n) {
    for (let i = 0; i < n; i++) this.parts.push({ kind: 'spark', x, y, z, vx: rand(-4, 4), vy: rand(-4, 4), vz: rand(0, 4), life: rand(0.1, 0.25), max: 0.25, size: 0.05, grav: 15 });
  }
  leaves(x, y, z) {
    for (let i = 0; i < 4; i++) this.parts.push({ kind: 'leaf', x, y, z, vx: rand(-1.5, 1.5), vy: rand(-1.5, 1.5), vz: rand(0, 2), life: rand(0.6, 1.2), max: 1.2, size: 0.08, grav: 4, drag: 2 });
  }
  blood(x, y, nx, ny, n) {
    for (let i = 0; i < n; i++) this.parts.push({ kind: 'blood', x, y, z: 0.7, vx: nx * rand(1, 3) + rand(-1, 1), vy: ny * rand(1, 3) + rand(-1, 1), vz: rand(0, 2), life: rand(0.25, 0.5), max: 0.5, size: rand(0.04, 0.08), grav: 14 });
  }
  splash(x, y) {
    for (let i = 0; i < 3; i++) this.parts.push({ kind: 'splash', x: x + rand(-0.2, 0.2), y: y + rand(-0.2, 0.2), z: 0.1, vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(1, 2.5), life: 0.4, max: 0.4, size: 0.05, grav: 10 });
  }
  ejectClip(P) {
    this.parts.push({ kind: 'clip', x: P.x, y: P.y, z: 1.0, vx: Math.cos(P.angle - 1.4) * 1.5, vy: Math.sin(P.angle - 1.4) * 1.5, vz: 5, life: 1.2, max: 1.2, size: 0.1, grav: 18 });
  }

  updateFx(dt) {
    for (const p of this.parts) {
      p.life -= dt;
      if (p.vx !== undefined) {
        const drag = p.drag ? Math.max(0, 1 - p.drag * dt) : 1;
        p.vx *= drag; p.vy *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.vz !== undefined) {
          p.vz -= (p.grav || (p.kind === 'casing' ? 14 : 0)) * dt;
          p.z += p.vz * dt;
          if (p.z < 0) {
            p.z = 0; p.vz = -p.vz * 0.3; p.vx *= 0.5; p.vy *= 0.5;
            if (p.kind === 'casing' || p.kind === 'clip') { this.decal('casing', p.x, p.y, 1); p.life = 0; }
            if (p.kind === 'blood') { if (Math.random() < 0.5) this.decal('drop', p.x, p.y, 0.1); p.life = 0; }
          }
        }
      }
      if (p.grow) p.size += p.grow * dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    if (this.parts.length > 700) this.parts.splice(0, this.parts.length - 700);
    for (const l of this.lights) l.life -= dt;
    this.lights = this.lights.filter(l => l.life > 0);
    for (const t of this.texts) { t.life -= dt; if (t.follow) { t.x = t.follow.x; t.y = t.follow.y; } if (t.rise) t.z += dt * 0.8; }
    this.texts = this.texts.filter(t => t.life > 0);
    for (const h of this.hurtDirs) h.life -= dt;
    this.hurtDirs = this.hurtDirs.filter(h => h.life > 0);
    if (this.hitMark) this.hitMark = Math.max(0, this.hitMark - dt);
    // burning houses
    if (this.state === 'play') for (const f of this.fires) {
      if (Math.random() < dt * 6) this.parts.push({ kind: 'smoke', x: f.x + rand(-0.3, 0.3), y: f.y + rand(-0.3, 0.3), z: f.z + 0.2, vx: rand(0.8, 1.3) + (this.def.wind || 0), vy: rand(-0.6, -0.3), vz: rand(0.15, 0.35), life: rand(2.5, 4), max: 4, size: rand(0.18, 0.3), grow: 0.16, shade: rand(35, 60), high: f.z > 1 });
      if (Math.random() < dt * 14) this.parts.push({ kind: 'fire', x: f.x + rand(-0.4, 0.4), y: f.y + rand(-0.3, 0.3), z: f.z, vx: rand(0, 0.4), vy: 0, vz: rand(0.3, 0.8), life: rand(0.3, 0.6), max: 0.6, size: rand(0.1, 0.2) * (f.z > 1 ? 1 : 0.7), high: f.z > 1 });
      if (Math.random() < dt * 4) this.lights.push({ x: f.x, y: f.y, life: 0.3, max: 0.3, r: rand(3, 4.5), dim: f.z > 1 ? 0.35 : 0.6 });
    }
  }
}
