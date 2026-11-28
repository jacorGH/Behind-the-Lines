import { Game, WEAPONS, LOADOUT } from './game.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { initAudio, sfx } from './audio.js';
import { MISSION1 } from './mission1.js';
import { MISSION2 } from './mission2.js';
import { MISSION_TRAIN } from './mission_train.js';
import { Briefing, dossierLines } from './briefing.js';

const MISSIONS = [MISSION1, MISSION_TRAIN, MISSION2];  // in Comet Line order: village, train south, the Pyrenees
let mi = 0;
let loadout = (() => { try { const l = JSON.parse(localStorage.getItem('btl-loadout')); if (l && WEAPONS[l[0]] && WEAPONS[l[1]]) return l; } catch { } return ['thompson', 'garand']; })();
const saveLoadout = () => { try { localStorage.setItem('btl-loadout', JSON.stringify(loadout)); } catch { } };
const loadProgress = () => { try { return JSON.parse(localStorage.getItem('btl-progress') || '{}'); } catch { return {}; } };
const saveProgress = (p) => { try { localStorage.setItem('btl-progress', JSON.stringify(p)); } catch { } };

const $ = (id) => document.getElementById(id);
const cv = $('game');
const R = new Renderer(cv);
const input = new Input(cv);
const brief = new Briefing($('map'), $('paper'));
const aar = new Briefing(null, $('aar'));
let game = null, paused = false, last = performance.now(), toastT = 0;

window.addEventListener('resize', () => R.resize());
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden && game && game.state === 'play') setPaused(true); });

function screen(id) {
  for (const s of ['title', 'pause', 'end', 'briefing']) $(s).classList.toggle('show', s === id);
  $('hud').classList.toggle('show', !id || id === 'pause');
}

function start() {
  initAudio();
  const M = MISSIONS[mi];
  game = new Game(M, { message, onEnd }, loadout);
  R.setGame(game);
  paused = false;
  screen(null);
  message(`${M.title} — ${M.disguise ? 'keep your cover' : game.airmen.some(a => a.state === 'held') ? 'free the airmen' : 'get them across'}`, 2.6);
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
};

function openBriefing(i) {
  mi = i; initAudio();
  const M = MISSIONS[i];
  game = new Game(M, { message() {}, onEnd() {} }, loadout); game.state = 'title'; R.setGame(game);
  screen('briefing');
  renderLoadout();
  brief.show(M);
  brief.type(dossierLines(M, i));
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
  }).join('');
  el.querySelectorAll('.lo-arrow').forEach(b => b.onclick = () => {
    const slot = +b.dataset.slot, list = slot ? LOADOUT.secondary : LOADOUT.primary;
    const i = (list.indexOf(loadout[slot]) + +b.dataset.dir + list.length) % list.length;
    if (list.indexOf(loadout[slot]) < 0) loadout[slot] = list[0]; else loadout[slot] = list[i];
    saveLoadout(); sfx('reload', 0.5); renderLoadout();
  });
}

function onEnd(won, why, s, time) {
  const M = MISSIONS[mi];
  const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0;
  const mm = Math.floor(time / 60), ss = String(Math.floor(time % 60)).padStart(2, '0');
  const bonus = (M.bonus || []).map(b => ({ ...b, ok: won && !!BONUS[b.id]?.(game) }));
  let medal = '';
  if (won) {
    const score = s.saved * 100 + acc * 2 - time * 0.4 + s.takedowns * 15 + bonus.filter(b => b.ok).length * 25;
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
    row('AIRMEN SAVED', `${s.saved} / ${game.airmen.length}`),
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
  let best = null, bd = Infinity;
  for (const a of game.airmen) {
    if (!a.alive || a.state !== 'held') continue;
    const d = Math.hypot(a.x - P.x, a.y - P.y);
    if (d < bd) { bd = d; best = a; }
  }
  if (best) return { x: best.x, y: best.y, text: `Free the airmen (${game.airmen.filter(a => a.state !== 'held').length}/${game.airmen.length})` };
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
  }
  const obj = game.state === 'play' ? objective() : null;
  $('obj').textContent = obj ? obj.text : '';
  R.draw(game, { aiming: ui.aiming, sticks: input.sticks, R: input.R, ring: input.ring, objective: obj });
  hud();
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
}

$('start').onclick = () => openBriefing(mi);
$('brief-go').onclick = () => { brief.hide(); start(); };
$('brief-back').onclick = () => { brief.hide(); showMission(mi); screen('title'); };
$('retry').onclick = start;
$('next').onclick = () => openBriefing(Math.min(MISSIONS.length - 1, mi + 1));
$('quit').onclick = () => { paused = false; showMission(mi); screen('title'); };
$('menu-btn').onclick = () => { showMission(mi); screen('title'); };
$('resume').onclick = () => setPaused(false);
$('restart').onclick = start;
$('btn-pause').addEventListener('pointerdown', e => { e.stopPropagation(); setPaused(true); });
document.querySelectorAll('.menu button').forEach(b => b.addEventListener('pointerdown', () => { initAudio(); sfx('click', 0.6); }));

showMission(0);
screen('title');
requestAnimationFrame(loop);
// test hook
window.__btl = { get game() { return game; }, start, input, showMission, R, openBriefing, brief };
