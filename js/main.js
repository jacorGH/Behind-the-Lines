import { Game, WEAPONS, LOADOUT, GADGETS } from './game.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { initAudio, sfx } from './audio.js';
import { Net } from './net.js';
import { InputPacker } from './netsync.js';
import { MISSION1 } from './mission1.js';
import { MISSION2 } from './mission2.js';
import { MISSION_TRAIN } from './mission_train.js';
import { MISSION_HEIST } from './mission_heist.js';
import { MISSION_VAN } from './mission_van.js';
import { Briefing, dossierLines } from './briefing.js';

// in Comet Line order: rescue in the village, stamps for their papers, the train south, the Pyrenees,
// then back to Brussels where the line began
const MISSIONS = [MISSION1, MISSION_HEIST, MISSION_TRAIN, MISSION2, MISSION_VAN];
let mi = 0;
function isUnlocked(id) {
  if (!GADGETS[id]) return false;
  if (!GADGETS[id].lockHint) return true;
  try { return !!((JSON.parse(localStorage.getItem('btl-progress') || '{}').unlocks || {})[id]); } catch { return false; }
}
let loadout = (() => { try { const l = JSON.parse(localStorage.getItem('btl-loadout')); if (l && WEAPONS[l[0]] && WEAPONS[l[1]]) return [l[0], l[1], isUnlocked(l[2]) ? l[2] : 'smoke']; } catch { } return ['thompson', 'garand', 'smoke']; })();
let escortPref = (() => { try { return localStorage.getItem('btl-escort') === 'wait' ? 'wait' : 'follow'; } catch { return 'follow'; } })();
const saveEscort = () => { try { localStorage.setItem('btl-escort', escortPref); } catch { } };
const saveLoadout = () => { try { localStorage.setItem('btl-loadout', JSON.stringify(loadout)); } catch { } };
const loadProgress = () => { try { return JSON.parse(localStorage.getItem('btl-progress') || '{}'); } catch { return {}; } };
const saveProgress = (p) => { try { localStorage.setItem('btl-progress', JSON.stringify(p)); } catch { } };
// gadgets with a lockHint must be found in a mission first

function unlock(id, P) {
  if (!game || P !== game.player) return;
  const p = loadProgress(); p.unlocks = { ...(p.unlocks || {}), [id]: true }; saveProgress(p);
  loadout[2] = id; try { localStorage.setItem('btl-loadout', JSON.stringify(loadout)); } catch { }
}

const $ = (id) => document.getElementById(id);
const cv = $('game');
const R = new Renderer(cv);
const input = new Input(cv);

// ------------------------------------------------------------------ controls settings
const CTL_DEFAULT = { size: 'm', opacity: 'high', mirror: '0', swipeDive: '0', tapHud: '0', tapCrouch: '1', hideReplaced: '0', layout: null };
let ctl = (() => { try { return { ...CTL_DEFAULT, ...JSON.parse(localStorage.getItem('btl-controls') || '{}') }; } catch { return { ...CTL_DEFAULT }; } })();
const saveCtl = () => { try { localStorage.setItem('btl-controls', JSON.stringify(ctl)); } catch { } };
const MOVABLE = ['gadget', 'swap', 'reload', 'crouch', 'grenade', 'roll'];
const actBtn = a => document.querySelector(`#btns [data-act="${a}"]`);
function applyControls() {
  document.documentElement.style.setProperty('--bscale', { s: 0.82, m: 1, l: 1.22 }[ctl.size] || 1);
  document.body.dataset.opacity = ctl.opacity;
  document.body.classList.toggle('mirror', ctl.mirror === '1');
  document.body.classList.toggle('tap-hud', ctl.tapHud === '1');
  input.mirror = ctl.mirror === '1'; input.swipeDive = ctl.swipeDive === '1'; input.tapCrouch = ctl.tapCrouch === '1';
  const hide = ctl.hideReplaced === '1';
  actBtn('roll').classList.toggle('gone', hide && ctl.swipeDive === '1');
  actBtn('crouch').classList.toggle('gone', hide && ctl.tapCrouch === '1');
  actBtn('swap').classList.toggle('gone', hide && ctl.tapHud === '1');
  actBtn('reload').classList.toggle('gone', hide && ctl.tapHud === '1');
  $('btns').classList.toggle('custom', !!ctl.layout);
  if (ctl.layout && !ctl.layout.crouch) { // layouts saved before CROUCH existed: put it beside NADE
    const g = ctl.layout.grenade || [0.85, 0.85]; ctl.layout.crouch = [Math.max(0.05, g[0] - 0.12), g[1]]; saveCtl();
  }
  for (const a of MOVABLE) {
    const b = actBtn(a), p = ctl.layout && ctl.layout[a];
    b.style.left = p ? `${p[0] * 100}vw` : ''; b.style.top = p ? `${p[1] * 100}vh` : '';
  }
  document.querySelectorAll('#controls .seg[data-key]').forEach(sg => sg.querySelectorAll('button').forEach(b => b.classList.toggle('sel', ctl[sg.dataset.key] === b.dataset.v)));
}
let ctlFrom = 'title';
function openControls(from) { ctlFrom = from; applyControls(); screen('controls'); }
document.querySelectorAll('#controls .seg[data-key] button').forEach(b => b.addEventListener('click', () => { ctl[b.parentElement.dataset.key] = b.dataset.v; saveCtl(); applyControls(); }));
// layout editor: drag the real HUD buttons around
let editing = false;
function startLayoutEdit() {
  editing = true; input.editing = true; document.body.classList.add('editing');
  for (const s of ['title', 'pause', 'end', 'briefing', 'join', 'controls']) $(s).classList.remove('show');
  $('hud').classList.add('show');
  if (!ctl.layout) { // start from where the buttons sit now (the HUD has to be showing to measure)
    applyControls();
    const lay = {};
    for (const a of MOVABLE) { const r = actBtn(a).getBoundingClientRect(); lay[a] = [(r.left + r.width / 2) / innerWidth, (r.top + r.height / 2) / innerHeight]; }
    ctl.layout = lay;
  }
  applyControls();
}
function endLayoutEdit() {
  editing = false; input.editing = false; document.body.classList.remove('editing');
  saveCtl(); applyControls(); openControls(ctlFrom);
}
for (const a of MOVABLE) {
  const b = actBtn(a); let drag = null;
  b.addEventListener('pointerdown', e => { if (!editing) return; drag = { id: e.pointerId }; try { b.setPointerCapture(e.pointerId); } catch { } });
  b.addEventListener('pointermove', e => {
    if (!editing || !drag || drag.id !== e.pointerId) return;
    const x = Math.max(30, Math.min(innerWidth - 30, e.clientX)), y = Math.max(30, Math.min(innerHeight - 30, e.clientY));
    ctl.layout[a] = [x / innerWidth, y / innerHeight]; b.style.left = `${x}px`; b.style.top = `${y}px`;
  });
  const end = () => { if (drag) { drag = null; saveCtl(); applyControls(); } };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
$('lay-edit').onclick = startLayoutEdit;
$('lay-done').onclick = endLayoutEdit;
const resetLayout = () => { ctl.layout = null; saveCtl(); applyControls(); if (editing) startLayoutEdit(); };
$('lay-reset').onclick = resetLayout; $('lay-reset2').onclick = resetLayout;
$('ctl-done').onclick = () => screen(ctlFrom);
// tap-the-HUD gestures
$('weapon').addEventListener('pointerdown', e => { if (ctl.tapHud !== '1' || editing) return; e.preventDefault(); e.stopPropagation(); input.actions.add('swap'); });
$('ammo').addEventListener('pointerdown', e => { if (ctl.tapHud !== '1' || editing) return; e.preventDefault(); e.stopPropagation(); input.actions.add('reload'); });
applyControls();
const brief = new Briefing($('map'), $('paper'));
const aar = new Briefing(null, $('aar'));
let game = null, paused = false, last = performance.now(), toastT = 0;
// co-op
const params = new URLSearchParams(location.search);
const LOCAL_NET = params.get('net') === 'local';
let net = null, role = 'solo', packer = null, sendT = 0, snapT = 0, fullNext = false;
const guestMeta = new Map();
const IDLE = { mx: 0, my: 0, ax: 0, ay: 0, acts: new Set(), touch: true };
const WP_MODES = ['near', 'always', 'off'], WP_LABEL = { near: 'WAYPOINT: NEAR THE GOAL', always: 'WAYPOINT: ALWAYS ON', off: 'WAYPOINT: OFF' };
let waypoint = (() => { try { const w = localStorage.getItem('btl-waypoint'); return WP_MODES.includes(w) ? w : 'near'; } catch { return 'near'; } })();
const myName = () => { try { return localStorage.getItem('btl-name') || ''; } catch { return ''; } };

window.addEventListener('resize', () => R.resize());
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden && game && game.state === 'play') setPaused(true); });

function screen(id) {
  for (const s of ['title', 'pause', 'end', 'briefing', 'join', 'controls']) $(s).classList.toggle('show', s === id);
  $('hud').classList.toggle('show', !id || id === 'pause' || (id === 'controls' && paused));
}

function start() {
  initAudio();
  const M = MISSIONS[mi];
  game = new Game(M, { message, onEnd, unlock }, loadout, { escort: escortPref, name: myName() || 'Lead' });
  R.setGame(game);
  paused = false;
  screen(null);
  if (role === 'host') { game.enableNetHost(); for (const id of guestMeta.keys()) bringIn(id); }
  message(`${M.title} — ${M.mode === 'heist' ? 'no one to rescue, travel light' : M.disguise ? 'keep your cover' : game.airmen.some(a => a.state === 'held') ? 'free the airmen' : game.escortMode === 'wait' ? 'clear the way, then signal' : 'get them across'}`, 2.6);
}

function showMission(i) {
  mi = i; const M = MISSIONS[i], prog = loadProgress();
  $('m-title').textContent = `Mission ${i + 1}: ${M.title}`;
  $('m-place').textContent = M.place;
  $('m-brief').textContent = M.brief;
  $('mission-tabs').innerHTML = MISSIONS.map((m, k) =>
    `<button class="tab ${k === i ? 'sel' : ''}" data-m="${k}"><b>${k + 1}</b> ${m.title}${prog[m.id] ? `<span class="star">★ ${prog[m.id]}</span>` : ''}</button>`).join('');
  document.querySelectorAll('.tab').forEach(b => b.onclick = () => { sfx('click', 0.5); showMission(+b.dataset.m); });
  // show the level behind the menu
  game = new Game(M, { message() {}, onEnd() {} });
  game.state = 'title'; R.setGame(game);
}

function setPaused(p) {
  if (!game || game.state !== 'play') return;
  paused = p; screen(p ? 'pause' : null);
  if (!p) last = performance.now();
}

function message(text, dur = 1.5) {
  const t = $('toast'); t.textContent = text; t.classList.add('show'); toastT = dur;
}

const BONUS = {
  mg: g => !g.actors.some(a => a.kind === 'enemy' && a.type === 'mg' && a.alive),
  td2: g => g.stats.takedowns >= 2,
  td3: g => g.stats.takedowns >= 3,
  all: g => g.stats.saved === g.airmen.length,
  lamp: g => g.lamps.some(l => !l.on),
  cover: g => !g.stats.blown,
  ghost: g => !g.stats.alarm,
  cards: g => g.items.some(i => !i.main && i.taken),
  radio: g => g.radios.some(r => r.tampered),
  hide2: g => (g.stats.hidden || 0) >= 2,
  noreinf: g => !g.actors.some(a => a.reinf),
};

function openBriefing(i) {
  mi = i; initAudio();
  const M = MISSIONS[i];
  game = new Game(M, { message() {}, onEnd() {} }, loadout, { escort: escortPref }); game.state = 'title'; R.setGame(game);
  screen('briefing');
  renderLoadout();
  brief.show(M);
  brief.type(dossierLines(M, i));
}

// escort rule for this mission: a toggle where the player gets the choice, a fixed note where the story needs it
function escortRow() {
  const M = MISSIONS[mi];
  if (M.mode === 'heist' || !M.escort) return '';
  if (M.escort === 'follow') return `<div class="lo-row"><div class="lo-label">ESCORT</div><div class="lo-gun"><b>Follow me</b><span>Required here — they must stay with you</span></div></div>`;
  const wait = escortPref === 'wait';
  return `<div class="lo-row"><div class="lo-label">ESCORT</div>
    <button class="lo-escort">${wait ? 'WAIT FOR SIGNAL' : 'FOLLOW ME'} ⇄</button>
    <div class="lo-gun"><span>${wait ? 'They hide once freed. Clear the way, signal from the exit.' : 'Freed airmen follow you everywhere.'}</span></div></div>`;
}

// loadout picker on the briefing map: tap the arrows to cycle each slot
function renderLoadout() {
  const el = $('loadout');
  el.innerHTML = [['PRIMARY', 0, LOADOUT.primary], ['SECONDARY', 1, LOADOUT.secondary]].map(([label, slot, list]) => {
    const W = WEAPONS[loadout[slot]];
    return `<div class="lo-row"><div class="lo-label">${label}</div>
      <button class="lo-arrow" data-slot="${slot}" data-dir="-1">◀</button>
      <div class="lo-gun"><b>${W.name}</b><span>${W.desc}</span></div>
      <button class="lo-arrow" data-slot="${slot}" data-dir="1">▶</button></div>`;
  }).join('') + (() => {
    const G = GADGETS[loadout[2]], locked = LOADOUT.gadget.filter(id => !isUnlocked(id));
    return `<div class="lo-row"><div class="lo-label">GADGET</div>
      <button class="lo-arrow" data-slot="2" data-dir="-1">◀</button>
      <div class="lo-gun"><b>${G.name}</b><span>${G.desc}</span></div>
      <button class="lo-arrow" data-slot="2" data-dir="1">▶</button></div>${locked.length ? `<div class="lo-lock">🔒 ${locked.length} more to find. ${GADGETS[locked[0]].lockHint}</div>` : ''}`;
  })() + escortRow();
  const et = el.querySelector('.lo-escort');
  if (et) et.onclick = () => { escortPref = escortPref === 'wait' ? 'follow' : 'wait'; saveEscort(); sfx('click', 0.6); renderLoadout(); };
  el.querySelectorAll('.lo-arrow').forEach(b => b.onclick = () => {
    const slot = +b.dataset.slot, list = slot === 2 ? LOADOUT.gadget.filter(isUnlocked) : slot ? LOADOUT.secondary : LOADOUT.primary;
    const i = (list.indexOf(loadout[slot]) + +b.dataset.dir + list.length) % list.length;
    if (list.indexOf(loadout[slot]) < 0) loadout[slot] = list[0]; else loadout[slot] = list[i];
    saveLoadout(); sfx('reload', 0.5); renderLoadout();
  });
}

function onEnd(won, why, s, time) {
  const M = MISSIONS[mi];
  if (role === 'host' && net) net.broadcast({ t: 'end', won, why, s, time });
  const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
  const mm = Math.floor(time / 60), ss = String(Math.floor(time % 60)).padStart(2, '0');
  const bonus = (M.bonus || []).map(b => ({ ...b, ok: won && !!BONUS[b.id]?.(game) }));
  let medal = '';
  if (won) {
    const score = (M.mode === 'heist' ? 300 : s.saved * 100) + acc * 2 - time * 0.4 + s.takedowns * 15 + bonus.filter(b => b.ok).length * 25;
    medal = score > 330 ? 'Distinguished Service Cross' : score > 220 ? 'Silver Star' : 'Bronze Star';
    const prog = loadProgress(), rank = ['Bronze Star', 'Silver Star', 'Distinguished Service Cross'];
    if (!prog[M.id] || rank.indexOf(medal) > rank.indexOf(prog[M.id])) { prog[M.id] = medal; saveProgress(prog); }
  }
  const row = (k, v) => ({ text: `${k.padEnd(16, '.')} ${v}`, cls: 'stat' });
  const lines = [
    { text: 'AFTER-ACTION REPORT', cls: 'hdr' },
    { text: `MISSION ${mi + 1} — ${M.briefing.op}`, cls: 'op' },
    { text: `RESULT: ${won ? 'ACCOMPLISHED' : 'FAILED'} — ${why.toUpperCase()}`, cls: 'meta' },
    { text: '—'.repeat(30), cls: 'rule', pause: 1 },
    row('TIME', `${mm}:${ss}`),
    M.mode === 'heist' ? row('OBJECTIVE', won ? (M.objText?.done || 'STAMPS DELIVERED') : (M.objText?.fail || 'NOT DELIVERED')) : row('AIRMEN SAVED', `${s.saved} / ${game.airmen.length}`),
    row('ENEMIES DOWN', `${s.kills}${s.takedowns ? ` (${s.takedowns} SILENT)` : ''}`),
    row('ACCURACY', `${acc}%`),
  ];
  if (bonus.length) {
    lines.push({ text: 'BONUS', cls: 'sub' });
    for (const b of bonus) lines.push({ text: `${b.ok ? '☒' : '☐'} ${b.text.toUpperCase()}`, cls: 'obj' + (b.ok ? ' got' : ' bonus') });
  }
  if (medal) lines.push({ text: `AWARDED: ${medal.toUpperCase()}`, cls: 'sub medal' });
  $('aar-stamp').textContent = won ? (medal.split(' ')[0] === 'Distinguished' ? 'D.S.C.' : medal.toUpperCase()) : 'FAILED';
  $('aar').classList.toggle('lost', !won);
  $('next').style.display = won && mi < MISSIONS.length - 1 ? 'block' : 'none';
  screen('end');
  aar.type(lines, null, 140);
}

function objective() {
  const P = game.player;
  if (game.def.mode === 'heist') {
    const main = game.items.find(i => i.main);
    const O = game.def.objText || { get: 'Crack the safe in the Kommandantur annex', go: 'Get the stamps to the courier on the canal' };
    if (main && !main.taken) {
      let text = O.get;
      if (game.def.timeLimit) { const left = Math.max(0, game.def.timeLimit - game.t); text += ` — ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; }
      return { x: main.x, y: main.y, text };
    }
    return { ...game.extractCenter, text: O.go };
  }
  let best = null, bd = Infinity;
  for (const a of game.airmen) {
    if (!a.alive || a.state !== 'held') continue;
    const d = Math.hypot(a.x - P.x, a.y - P.y);
    if (d < bd) { bd = d; best = a; }
  }
  if (best) return { x: best.x, y: best.y, text: `Free the airmen (${game.airmen.filter(a => a.state !== 'held').length}/${game.airmen.length})` };
  if (game.airmen.some(a => a.alive && a.state === 'hiding')) return { ...game.extractCenter, text: game.canSignal ? 'Tap SIGNAL — call the airmen' : 'Clear the way to the exit, then SIGNAL' };
  if (game.airmen.some(a => a.alive && a.state === 'running')) return { ...game.extractCenter, text: 'Cover the airmen to the exit' };
  if (game.airmen.some(a => a.alive && a.state === 'follow')) return { ...game.extractCenter, text: game.def.extract === 'border' ? 'Get the airmen across the border' : game.def.extract === 'hide' ? 'Get the airmen to the baggage car' : 'Get the airmen to the boat' };
  return null;
}

// grenade drag (CSS px from where your thumb pressed NADE) -> a spot on the ground
function nadeTarget(n) {
  if (!n || !R.cx) return null;
  const P = game.player;
  if (n.mouse) {
    const x = (n.x * R.dpr - R.W / 2) / R.ppu + R.cx, y = (n.y * R.dpr - R.H / 2) / R.ppu + R.cy;
    const dx = x - P.x, dy = y - P.y, d = Math.hypot(dx, dy), max = 12;
    return d > max ? { x: P.x + dx / d * max, y: P.y + dy / d * max } : { x, y };
  }
  const len = Math.hypot(n.dx, n.dy);
  if (len < 14) return null;                    // just held: use the default / auto target
  const dist = 1.5 + (Math.min(len, 140) - 14) / 126 * 10.5;
  return { x: P.x + n.dx / len * dist, y: P.y + n.dy / len * dist };
}

function hud() {
  const P = game.player, g = game.gun, W = WEAPONS[g.id];
  $('hp-fill').style.width = `${Math.max(0, P.hp / P.maxHp * 100)}%`;
  $('hp-fill').classList.toggle('low', P.hp < 35);
  $('weapon').textContent = W.name;
  $('ammo').innerHTML = P.reload > 0 ? '<i>RELOADING</i>' : `${g.mag}<small> / ${g.reserve}</small>`;
  $('nade-count').textContent = P.grenades;
  $('btn-nade').classList.toggle('cooking', !!P.cook);
  // papers check: floating button over the Feldgendarm
  const pp = $('btn-papers'), chk = game.state === 'play' && !paused && game.papersCheck && game.papersCheck.checking === game.player ? game.papersCheck : null;
  pp.classList.toggle('show', !!chk);
  if (chk && R.P) {
    const [x, y] = R.P(chk.x, chk.y, 1.7);
    pp.style.left = `${Math.max(70, Math.min(innerWidth - 70, x / R.dpr))}px`; pp.style.top = `${Math.max(80, Math.min(innerHeight - 30, y / R.dpr))}px`;
  }
  // cover meter (plain-clothes missions)
  const cw = $('cover-wrap');
  cw.style.display = game.def.disguise ? 'block' : 'none';
  if (game.def.disguise) {
    $('cover-fill').style.width = `${Math.max(0, P.cover) * 100}%`;
    cw.classList.toggle('blown', !P.disguised);
    cw.classList.toggle('warn', P.disguised && !!P.suspicious);
    $('cover-label').textContent = P.disguised ? (P.suspicious ? 'COVER — BEING WATCHED' : 'COVER') : 'COVER BLOWN';
  }
  const sg = $('btn-signal'), sig = game.state === 'play' && !paused && game.canSignal;
  sg.classList.toggle('show', !!sig);
  if (sig && R.P) { const [x, y] = R.P(P.x, P.y, 1.8); sg.style.left = `${x / R.dpr}px`; sg.style.top = `${Math.max(80, y / R.dpr)}px`; }
  const ck = $('btn-crack'), item = game.state === 'play' && !paused && game.itemTarget && !P.crack ? game.itemTarget : null;
  ck.classList.toggle('show', !!item);
  if (item && R.P) {
    const [x, y] = R.P(item.x, item.y, 1.3);
    ck.style.left = `${Math.max(60, Math.min(innerWidth - 60, x / R.dpr))}px`; ck.style.top = `${Math.max(80, y / R.dpr)}px`;
    if (ck.dataset.v !== item.verb) { ck.dataset.v = item.verb; ck.innerHTML = item.verb.replace(' ', '<br>'); }
  }
  const tm = $('btn-tamper'), radio = game.state === 'play' && !paused && game.radioTarget && !(game.radioTarget.prog > 0) ? game.radioTarget : null;
  tm.classList.toggle('show', !!radio);
  if (radio && R.P) { const [x, y] = R.P(radio.x, radio.y, 1.6); tm.style.left = `${Math.max(60, Math.min(innerWidth - 60, x / R.dpr))}px`; tm.style.top = `${Math.max(80, y / R.dpr)}px`; }
  const gb = $('btn-gadget'), gl = P.gadget === 'smoke' ? `SMOKE<span class="gc">${P.gadgetUses}</span>` : P.boxed ? 'OUT' : 'BOX';
  if (gb.dataset.v !== gl) { gb.dataset.v = gl; gb.innerHTML = gl; }
  gb.classList.toggle('boxed', !!P.boxed);
  $('btn-crouch').classList.toggle('lit', !!P.crouch);
  const dg = $('btn-drag'), live = game.state === 'play' && !paused && P.alive, body = live && !P.carry ? P.bodyTarget : null;
  dg.classList.toggle('show', !!(body || (live && P.carry)));
  dg.classList.toggle('hide', !!(live && P.carry && P.canHide));
  if ((body || (live && P.carry)) && R.P) {
    const at = P.carry ? P : body, [x, y] = R.P(at.x, at.y, P.carry ? 2.5 : 1.0);
    const shift = !P.carry && game.takeTarget ? -70 : 0;
    dg.style.left = `${Math.max(60, Math.min(innerWidth - 60, x / R.dpr + shift))}px`; dg.style.top = `${Math.max(80, y / R.dpr)}px`;
    const lbl = P.carry ? (P.canHide ? 'HIDE<br>BODY' : 'DROP<br>BODY') : 'DRAG<br>BODY';
    if (dg.dataset.v !== lbl) { dg.dataset.v = lbl; dg.innerHTML = lbl; }
  }
  const tk = $('btn-take'), take = game.state === 'play' && !paused ? game.takeTarget : null;
  tk.classList.toggle('show', !!take);
  if (take && R.P) {
    const [x, y] = R.P(take.x, take.y, 0.6);
    tk.style.left = `${Math.max(60, Math.min(innerWidth - 60, x / R.dpr))}px`; tk.style.top = `${Math.max(70, Math.min(innerHeight - 30, y / R.dpr))}px`;
    tk.innerHTML = `TAKE<br><small>${WEAPONS[take.gun].name}</small>`;
  }
  const td = $('btn-td'), tgt = game.state === 'play' && !paused ? game.tdTarget : null;
  td.classList.toggle('show', !!tgt);
  if (tgt && R.P) { // float the button just above the guard's head
    const [x, y] = R.P(tgt.x, tgt.y, 1.7);
    const cx = Math.max(60, Math.min(innerWidth - 60, x / R.dpr)), cy = Math.max(70, Math.min(innerHeight - 30, y / R.dpr));
    td.style.left = `${cx}px`; td.style.top = `${cy}px`;
  }
  $('saved').textContent = `${game.stats.saved}/${game.airmen.length}`;
  $('saved-wrap').style.display = game.def.mode === 'heist' ? 'none' : '';
  if (role !== 'solo' && net) { const n = game.players ? game.players.length : 1, t = `CO-OP ${net.code} · ${n} IN`; if ($('coop-chip').textContent !== t) $('coop-chip').textContent = t; }
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!game) return;
  if (game.state === 'title') { game.cam.x = game.level.w / 2 + Math.sin(now / 7000) * 9; game.cam.y = game.level.h / 2 + Math.cos(now / 9000) * 8; }
  let ui = { aiming: false };
  if (!paused) {
    const P = game.player;
    const ps = R.P ? R.P(P.x, P.y, 0.85) : [innerWidth / 2, innerHeight / 2];
    input.ring = game.weapon ? game.weapon.ring : 0.58;
    ui = input.poll({ x: ps[0] / R.dpr, y: ps[1] / R.dpr });
    ui.nadeTarget = nadeTarget(ui.nade);
    if (ui.acts.has('pause')) { setPaused(true); }
    else game.update(dt, ui);
    if (role === 'guest' && packer) packer.add(ui);
  } else if (role !== 'solo' && game.state === 'play') game.update(dt, IDLE); // co-op never pauses
  netTick(dt);
  const obj = game.state === 'play' ? objective() : null;
  $('obj').textContent = obj ? obj.text : '';
  R.draw(game, { aiming: ui.aiming, sticks: input.sticks, R: input.R, ring: input.ring, objective: obj, waypoint });
  hud();
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
}

$('start').onclick = () => openBriefing(mi);
$('brief-go').onclick = () => { brief.hide(); start(); };
$('brief-back').onclick = () => { brief.hide(); showMission(mi); screen('title'); };
$('retry').onclick = start;
$('next').onclick = () => openBriefing(Math.min(MISSIONS.length - 1, mi + 1));
$('quit').onclick = () => { if (role === 'guest') return leaveCoop('You left the co-op game'); paused = false; if (role === 'host') net.broadcast({ t: 'lobby' }); showMission(mi); screen('title'); };
$('menu-btn').onclick = () => { if (role === 'guest') return leaveCoop('You left the co-op game'); if (role === 'host') net.broadcast({ t: 'lobby' }); showMission(mi); screen('title'); };
$('resume').onclick = () => setPaused(false);
$('restart').onclick = start;
$('btn-pause').addEventListener('pointerdown', e => { e.stopPropagation(); setPaused(true); });
document.querySelectorAll('.menu button').forEach(b => b.addEventListener('pointerdown', () => { initAudio(); sfx('click', 0.6); }));

// ------------------------------------------------------------------ co-op
function netTick(dt) {
  if (!net) return;
  if (role === 'host' && net.guests && game && game.netEvents) {
    snapT -= dt;
    if (snapT <= 0) { snapT = 0.05; net.broadcast({ t: 'snap', s: game.netSnapshot(fullNext), e: game.takeEvents() }); fullNext = false; }
  } else if (role === 'host' && game && game.netEvents) game.takeEvents();
  if (role === 'guest' && packer && game && game.puppet) {
    sendT -= dt;
    if (sendT <= 0) { sendT = 1 / 30; net.sendHost({ t: 'in', i: packer.take() }); }
  }
}
function coopUi() {
  const n = game && game.players ? game.players.length : 1;
  $('invite').textContent = role === 'solo' ? '✉ INVITE A FRIEND — CO-OP' : role === 'host' ? `CO-OP OPEN · ${net.guests} JOINED` : 'CO-OP · YOU JOINED';
  $('coop-info').innerHTML = net && net.code ? `Code <b>${net.code}</b><br>Friends who open the link drop in beside you` : '';
  $('share').style.display = net && net.code ? 'block' : 'none';
  $('quit').textContent = role === 'guest' ? 'LEAVE CO-OP' : 'MISSION SELECT';
  document.body.classList.toggle('guest', role === 'guest');
  const chip = $('coop-chip');
  chip.style.display = role === 'solo' ? 'none' : 'block';
  chip.textContent = role === 'solo' ? '' : `CO-OP ${net.code} · ${n} IN`;
}
async function startHosting() {
  if (net) return coopUi();
  role = 'host'; net = new Net(LOCAL_NET);
  $('coop-info').textContent = 'Opening a line…';
  net.onJoin = (id, meta) => { guestMeta.set(id, meta); bringIn(id); };
  net.onLeave = id => { guestMeta.delete(id); if (game && !game.puppet) game.removePlayer(id); coopUi(); };
  net.onMessage = (id, m) => { if (m && m.t === 'in' && game && !game.puppet && game.state === 'play') game.setRemoteInput(id, m.i); };
  net.onError = e => message(e, 2);
  try { await net.host(); }
  catch (e) { $('coop-info').textContent = e.message; net = null; role = 'solo'; return; }
  if (game && game.state === 'play') game.enableNetHost();
  coopUi();
}
// a guest arrives (or a new mission starts): put them next to the team
function bringIn(id) {
  const meta = guestMeta.get(id) || {};
  const inMission = game && game.state === 'play' && !game.puppet;
  net.send(id, { t: inMission ? 'mission' : 'lobby', mi, escort: game ? game.escortMode : 'follow' });
  if (inMission) {
    game.enableNetHost();
    if (!game.players.some(p => p.netId === id)) game.addPlayer(id, String(meta.name || 'Ally').slice(0, 12), Array.isArray(meta.loadout) ? meta.loadout : ['thompson', 'garand']);
    fullNext = true;
  }
  coopUi();
}
async function sendInvite() {
  if (!net || !net.code) return;
  const url = net.inviteUrl(), text = `Join my mission in Behind the Lines — tap the link to drop in (code ${net.code})`;
  if (navigator.share) { try { await navigator.share({ title: 'Behind the Lines — co-op', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); message('Invite link copied — paste it in a text', 2); }
  catch { $('coop-info').innerHTML = `Send this link:<br>${url}`; }
}
async function joinCoop(code) {
  initAudio();
  const name = ($('join-name').value.trim() || 'Ally').slice(0, 12);
  try { localStorage.setItem('btl-name', name); } catch { }
  const st = $('join-status'); st.textContent = 'Connecting…'; $('join-go').disabled = true;
  role = 'guest'; net = new Net(LOCAL_NET); packer = new InputPacker();
  net.onMessage = (_, m) => guestMsg(m);
  net.onLeave = () => leaveCoop('The host closed the game');
  try { await net.join(code, { name, loadout }); st.textContent = 'Connected — waiting for the host to start a mission…'; coopUi(); }
  catch (e) { st.textContent = e.message; net = null; role = 'solo'; $('join-go').disabled = false; }
}
function guestMsg(m) {
  if (!m) return;
  if (m.t === 'mission') {
    mi = m.mi;
    game = new Game(MISSIONS[mi], { message, onEnd() {} }, loadout, { puppet: true, myId: net.id, escort: m.escort });
    R.setGame(game); paused = false; screen(null); coopUi();
    message(`Dropped in — ${MISSIONS[mi].title}`, 2.4);
  } else if (m.t === 'snap') {
    if (game && game.puppet) { game.applySnapshot(m.s); game.applyEvents(m.e); }
  } else if (m.t === 'end') {
    if (game && game.puppet && game.state === 'play') { game.state = m.won ? 'won' : 'lost'; sfx(m.won ? 'win' : 'lose', 0.9); setTimeout(() => onEnd(m.won, m.why, m.s, m.time), m.won ? 900 : 1400); }
  } else if (m.t === 'lobby') {
    if (game && game.puppet && game.state === 'play') { game.state = 'title'; }
    $('join-status').textContent = 'The host is picking a mission…'; $('join-go').style.display = 'none'; $('join-solo').textContent = 'LEAVE CO-OP';
    if (!$('end').classList.contains('show')) screen('join');
  }
}
function leaveCoop(reason) {
  if (net) net.close();
  net = null; role = 'solo'; packer = null; guestMeta.clear();
  history.replaceState(null, '', location.pathname);
  paused = false; showMission(mi); screen('title'); coopUi();
  if (reason) message(reason, 2.4);
}
$('invite').onclick = startHosting;
$('ctl-open').onclick = () => openControls('title');
$('ctl-open2').onclick = () => openControls('pause');
$('wp-btn').textContent = WP_LABEL[waypoint];
$('wp-btn').onclick = () => { waypoint = WP_MODES[(WP_MODES.indexOf(waypoint) + 1) % WP_MODES.length]; try { localStorage.setItem('btl-waypoint', waypoint); } catch { } $('wp-btn').textContent = WP_LABEL[waypoint]; };
$('share').onclick = sendInvite;
$('join-go').onclick = () => joinCoop(params.get('join') || '');
$('join-solo').onclick = () => leaveCoop();

showMission(0);
if (params.get('join')) {
  $('join-code').innerHTML = `Code <b>${params.get('join').toUpperCase()}</b><br>A friend invited you to their mission`;
  $('join-name').value = myName();
  screen('join');
} else screen('title');
requestAnimationFrame(loop);
// test hook
window.__btl = { get game() { return game; }, get net() { return net; }, get role() { return role; }, start, input, showMission, R, openBriefing, brief, startHosting };
