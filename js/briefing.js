// Mission briefing: a sepia war-office map of Western Europe with the escape route drawn in,
// and a typewritten dossier. Also used to type the after-action report.
import { sfx } from './audio.js';

// rough [lon, lat] outlines — stylised, not survey-accurate
const CONTINENT = [[-1.78, 43.37], [-1.47, 43.55], [-1.25, 44.65], [-1.1, 45.6], [-1.2, 46.15], [-2.0, 46.8], [-2.2, 47.25], [-3.0, 47.5], [-4.0, 47.8], [-4.4, 48.0], [-4.75, 48.4], [-4.0, 48.7], [-3.0, 48.8], [-2.0, 48.65], [-1.55, 48.65], [-1.6, 49.2], [-1.85, 49.7], [-1.25, 49.7], [-1.1, 49.36], [-0.35, 49.33], [0.1, 49.49], [1.08, 49.92], [1.6, 50.72], [1.85, 50.95], [2.37, 51.03], [3.37, 51.37], [3.6, 51.45], [4.0, 51.9], [4.5, 52.4], [4.7, 52.7], [9.5, 52.7], [9.5, 44.35], [8.8, 44.4], [8.0, 43.9], [7.5, 43.78], [7.0, 43.55], [6.1, 43.1], [5.35, 43.3], [4.6, 43.4], [3.5, 43.3], [3.05, 43.0], [3.1, 42.45], [3.25, 42.2], [3.2, 41.8], [-6.5, 41.8], [-6.5, 43.55], [-5.7, 43.55], [-3.8, 43.46], [-2.95, 43.3], [-2.0, 43.32]];
const ENGLAND = [[-5.7, 50.07], [-5.0, 50.0], [-4.2, 50.35], [-3.5, 50.6], [-2.5, 50.6], [-1.8, 50.7], [-1.1, 50.78], [0.3, 50.77], [1.0, 50.95], [1.4, 51.15], [1.45, 51.38], [0.7, 51.5], [1.3, 51.9], [1.75, 52.5], [1.75, 52.7], [-4.3, 52.7], [-4.1, 52.2], [-5.3, 51.8], [-5.0, 51.6], [-3.0, 51.5], [-4.2, 51.2], [-5.0, 51.0]];
const BORDERS = [
  [[-1.78, 43.37], [-1.4, 43.05], [-0.5, 42.8], [0.7, 42.7], [1.7, 42.5], [3.1, 42.45]],
  [[2.55, 51.09], [2.9, 50.7], [3.6, 50.4], [4.2, 50.3], [4.8, 50.1], [4.85, 49.8], [5.8, 49.55], [6.4, 49.5], [8.2, 48.95], [7.6, 47.6], [6.1, 46.2], [6.8, 45.8], [7.0, 45.0], [7.0, 44.2], [7.5, 43.78]],
  [[3.37, 51.37], [4.3, 51.4], [5.8, 51.2], [6.0, 50.75], [6.4, 50.3], [5.8, 49.55]],
];
const CITIES = [['LONDON', -0.13, 51.5], ['BRUSSELS', 4.35, 50.85], ['PARIS', 2.35, 48.86], ['BORDEAUX', -0.58, 44.84], ['BAYONNE', -1.47, 43.49],
  ['SAN SEBASTIÁN', -1.98, 43.32], ['BILBAO', -2.93, 43.26, 16], ['MARSEILLE', 5.37, 43.3]];
const LABELS = [['FRANCE', 2.4, 46.9, 1], ['ESPAÑA', -3.8, 42.5, 1], ['ENGLAND', -2.2, 52.1, 1], ['BELGIQUE', 4.9, 50.45, 0.6], ['DEUTSCHLAND', 8.2, 50.6, 0.6],
  ['ATLANTIC OCEAN', -4.7, 45.6, 0.7, 1], ['ENGLISH CHANNEL', -2.6, 50.1, 0.6, 1], ['MEDITERRANEAN', 5.6, 42.6, 0.6, 1]];
// the Comet Line, Brussels to Bilbao
export const COMET = [[4.35, 50.85], [2.35, 48.86], [-0.58, 44.84], [-1.47, 43.49], [-1.75, 43.33], [-1.98, 43.32], [-2.93, 43.26]];
const B = { lon0: -6, lon1: 9.2, lat0: 41.9, lat1: 52.7 }, KX = Math.cos(47 * Math.PI / 180);

export class Briefing {
  constructor(canvas, paper) {
    this.cv = canvas; this.ctx = canvas ? canvas.getContext('2d') : null; this.paper = paper;
    this.raf = 0; this.typing = null;
    paper.addEventListener('pointerdown', e => { if (!e.target.closest('button')) this.finishTyping(); });
  }

  // ---------------------------------------------------------------- map
  show(m) {
    this.m = m; this.t0 = performance.now();
    // frame the map on this mission's leg of the route (at least ~8° x 6° so France stays readable)
    const pts = [...m.briefing.route, m.briefing.marker];
    const lo = pts.map(p => p[0]), la = pts.map(p => p[1]);
    const x0 = Math.min(...lo), x1 = Math.max(...lo), y0 = Math.min(...la), y1 = Math.max(...la);
    this.view = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sx: Math.max(8, (x1 - x0) * 1.5), sy: Math.max(6, (y1 - y0) * 1.35) };
    cancelAnimationFrame(this.raf);
    const loop = () => { this.drawMap(); this.raf = requestAnimationFrame(loop); };
    loop();
  }
  hide() { cancelAnimationFrame(this.raf); this.typing = null; }

  drawMap() {
    const cv = this.cv, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = this.ctx, W = cv.width, H = cv.height;
    const v = this.view;
    // keep the route clear of the loadout panel at the bottom of the map
    const lo = document.getElementById('loadout'), pad = lo && lo.offsetParent ? (lo.offsetHeight + 16) * dpr : 0, Hv = H - pad;
    const s = Math.min(W / (v.sx * KX), Hv / v.sy);
    const P = (lon, lat) => [W / 2 + (lon - v.cx) * KX * s, Hv / 2 - (lat - v.cy) * s];
    const t = (performance.now() - this.t0) / 1000;
    const k = Math.min(W, H) / 560; // type scale

    // sea + graticule
    c.fillStyle = '#a9b3a4'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(70,60,40,0.18)'; c.lineWidth = 1;
    for (let lon = -6; lon <= 9; lon++) { const [x0, y0] = P(lon, B.lat1), [x1, y1] = P(lon, B.lat0); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    for (let lat = 42; lat <= 52; lat++) { const [x0, y0] = P(B.lon0, lat), [x1, y1] = P(B.lon1, lat); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    // land
    const poly = (pts) => { c.beginPath(); pts.forEach(([lo, la], i) => { const [x, y] = P(lo, la); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); };
    for (const pts of [CONTINENT, ENGLAND]) {
      poly(pts); c.fillStyle = '#e4d6b0'; c.fill();
      c.strokeStyle = 'rgba(95,80,50,0.35)'; c.lineWidth = 6 * k; c.stroke();
      c.strokeStyle = '#6b5a3c'; c.lineWidth = 1.6 * k; c.stroke();
    }
    // borders
    c.setLineDash([6 * k, 4 * k]); c.strokeStyle = 'rgba(90,70,45,0.7)'; c.lineWidth = 1.3 * k;
    for (const line of BORDERS) { c.beginPath(); line.forEach(([lo, la], i) => { const [x, y] = P(lo, la); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
    c.setLineDash([]);
    // labels
    c.textAlign = 'center';
    for (const [name, lo, la, sz, sea] of LABELS) {
      const [x, y] = P(lo, la);
      c.font = `${sea ? 'italic ' : ''}700 ${Math.round(13 * k * sz * 1.4)}px "American Typewriter","Courier New",monospace`;
      c.fillStyle = sea ? 'rgba(50,65,70,0.55)' : 'rgba(80,62,38,0.55)';
      if (c.letterSpacing !== undefined) c.letterSpacing = `${Math.round(3 * k)}px`;
      c.fillText(name, x, y);
    }
    if (c.letterSpacing !== undefined) c.letterSpacing = '0px';
    // the whole Comet Line, faint
    const path = (pts, prog) => {
      const seg = []; let total = 0;
      for (let i = 1; i < pts.length; i++) { const a = P(...pts[i - 1]), b = P(...pts[i]); const l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([a, b, l]); total += l; }
      let left = total * prog;
      c.beginPath();
      for (const [a, b, l] of seg) {
        if (left <= 0) break;
        const f = Math.min(1, left / l); c.moveTo(a[0], a[1]); c.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); left -= l;
      }
      c.stroke();
    };
    c.strokeStyle = 'rgba(155,42,30,0.35)'; c.lineWidth = 2 * k; c.setLineDash([3 * k, 5 * k]); path(COMET, 1);
    // this mission's leg, drawn in
    const br = this.m.briefing;
    if (br.route && br.route.length > 1) {
      const prog = Math.max(0, Math.min(1, (t - 0.5) / 2.2));
      c.strokeStyle = '#9b2a1e'; c.lineWidth = 3.4 * k; c.setLineDash([9 * k, 6 * k]); c.lineDashOffset = -t * 20 * k;
      path(br.route, prog);
      c.lineDashOffset = 0;
      if (prog > 0 && prog < 1) { // pencil tip
        const r = br.route; let L = 0; const pts = r.map(p => P(...p)); const lens = [];
        for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); L += l; }
        let d = L * prog, i = 0; while (i < lens.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
        const f = Math.min(1, d / lens[i]), x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
        c.fillStyle = '#9b2a1e'; c.beginPath(); c.arc(x, y, 4 * k, 0, 7); c.fill();
      }
    }
    c.setLineDash([]);
    // cities
    for (const [name, lo, la, dy = 0] of CITIES) {
      const [x, y0] = P(lo, la), y = y0 + dy * k;
      c.fillStyle = '#3d2f1e'; c.beginPath(); c.arc(x, y0, 3.2 * k, 0, 7); c.fill();
      c.font = `700 ${Math.round(10.5 * k)}px "American Typewriter","Courier New",monospace`; c.fillStyle = '#3d2f1e';
      c.textAlign = lo < -1.6 ? 'right' : 'left';
      c.fillText(name, x + (lo < -1.6 ? -7 : 7) * k, y - 5 * k);
    }
    // mission marker
    const [mx, my] = P(...br.marker), pulse = (t * 1.2) % 1;
    c.strokeStyle = `rgba(155,42,30,${1 - pulse})`; c.lineWidth = 2.5 * k;
    c.beginPath(); c.arc(mx, my, (8 + pulse * 26) * k, 0, 7); c.stroke();
    c.strokeStyle = '#9b2a1e'; c.lineWidth = 3 * k;
    c.beginPath(); c.moveTo(mx - 8 * k, my - 8 * k); c.lineTo(mx + 8 * k, my + 8 * k); c.moveTo(mx + 8 * k, my - 8 * k); c.lineTo(mx - 8 * k, my + 8 * k); c.stroke();
    c.font = `900 ${Math.round(12 * k)}px "American Typewriter","Courier New",monospace`; c.fillStyle = '#9b2a1e';
    const left = br.labelSide === 'left';
    c.textAlign = left ? 'right' : 'left';
    c.fillText(br.label, mx + (left ? -16 : 14) * k, my + (left ? 4 : 22) * k);
    // paper vignette + coffee ring
    const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(60,40,10,0)'); vg.addColorStop(1, 'rgba(60,40,10,0.45)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(110,70,30,0.18)'; c.lineWidth = 7 * k; c.beginPath(); c.arc(W * 0.82, H * 0.78, 38 * k, 0.3, 5.6); c.stroke();
  }

  // ---------------------------------------------------------------- typewriter
  // lines: [{ text, cls }]; onDone fires when all text is typed (or skipped)
  type(lines, onDone, cps = 120) {
    const el = this.paper.querySelector('.typed');
    el.innerHTML = '';
    this.paper.classList.remove('done');
    const nodes = lines.map(l => { const d = document.createElement('div'); d.className = 'tl ' + (l.cls || ''); el.appendChild(d); return d; });
    const job = this.typing = { lines, nodes, li: 0, ci: 0, onDone, acc: 0, last: performance.now() };
    const step = (now) => {
      if (this.typing !== job) return;
      job.acc += (now - job.last) / 1000 * cps; job.last = now;
      while (job.acc >= 1 && job.li < lines.length) {
        job.acc -= 1;
        const L = lines[job.li];
        if (job.ci < L.text.length) {
          job.ci++;
          nodes[job.li].textContent = L.text.slice(0, job.ci);
          if (job.ci % 2 === 0 && L.text[job.ci - 1] !== ' ') sfx('type', 0.35);
        } else {
          if (L.text.length > 24) sfx('bell', 0.25);
          job.li++; job.ci = 0; job.acc -= L.pause || 3; // short pause at each line end
        }
        nodes.forEach((n, i) => n.classList.toggle('cur', i === job.li));
      }
      if (job.li >= lines.length) return this.done(job);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  finishTyping() {
    const job = this.typing; if (!job || job.finished) return;
    job.lines.forEach((l, i) => { job.nodes[i].textContent = l.text; job.nodes[i].classList.remove('cur'); });
    job.li = job.lines.length; this.done(job);
  }
  done(job) {
    if (job.finished) return; job.finished = true;
    job.nodes.forEach(n => n.classList.remove('cur'));
    this.paper.classList.add('done');
    setTimeout(() => sfx('stamp', 0.7), 150);
    job.onDone && job.onDone();
  }
}

// dossier text for a mission
export function dossierLines(m, idx) {
  const b = m.briefing, out = [];
  out.push({ text: `${b.from || 'MI9 · LONDON'}`, cls: 'hdr' });
  out.push({ text: `MISSION ${idx + 1} — ${b.op}`, cls: 'op' });
  out.push({ text: `DATE: ${b.date}    LOCATION: ${b.where}`, cls: 'meta' });
  out.push({ text: '—'.repeat(30), cls: 'rule', pause: 1 });
  for (const l of b.lines) out.push({ text: l, cls: 'body', pause: 8 });
  out.push({ text: 'OBJECTIVES', cls: 'sub' });
  for (const o of b.objectives) out.push({ text: `☐ ${o.toUpperCase()}`, cls: 'obj' });
  if (m.bonus && m.bonus.length) {
    out.push({ text: 'BONUS', cls: 'sub' });
    for (const o of m.bonus) out.push({ text: `☐ ${o.text.toUpperCase()}`, cls: 'obj bonus' });
  }
  return out;
}
