// 2.5D canvas renderer: a pre-painted ground texture plus extruded blocks that lean away from the
// camera centre (true perspective from above), so houses, hedges and trees read as 3D.
import { TILES } from './level.js';
import { FUSE } from './game.js';

const GPX = 40;          // ground texture pixels per tile
const CAMZ = 14;         // camera height in tiles — lower = stronger lean
export const THEMES = {
  normandy: {
    col: { grass: '#5d7637', road: '#8a7552', cobble: '#7c766a', dock: '#6b4f33', water: '#2a4b57', yard: '#6e6a4e', ford: '#4f6f78' },
    blotch: ['rgba(40,60,20,0.07)', 'rgba(140,150,70,0.06)'], bank: 'rgba(90,80,50,0.9)',
    grade: 'rgb(232,214,196)', bg: '#2f3d22', tree: 'oak',
  },
  pyrenees: {
    col: { grass: '#d5dce3', road: '#a7a59d', cobble: '#8c8a84', dock: '#5e4a38', water: '#1d3644', yard: '#b9b9b2', ford: '#5d7a86' },
    blotch: ['rgba(120,140,170,0.025)', 'rgba(255,255,255,0.03)'], bank: 'rgba(120,115,105,0.9)',
    grade: 'rgb(100,114,158)', shadow: 0.16, bg: '#1c2430', tree: 'pine', snow: true, night: true,
  },
};
// how each gun looks in a soldier's hands: length, wooden furniture, extras
const LOOK = {
  thompson: { len: 0.68, drum: true }, grease: { len: 0.6 }, bar: { len: 0.98, wood: true, w: 0.1 }, shotgun: { len: 0.82, wood: true, w: 0.09 },
  garand: { len: 0.86, wood: true }, springfield: { len: 0.92, wood: true, scope: true }, sten: { len: 0.74, supp: true }, welrod: { len: 0.5, supp: true, pistol: true },
  mp40p: { len: 0.66 }, kar98p: { len: 0.86, wood: true },
  kar: { len: 0.86, wood: true }, mp40: { len: 0.66 }, mg42: { len: 0.96, w: 0.11 }, pistol: { len: 0.45, pistol: true },
};
THEMES.train = {
  col: { grass: '#4e3b2a', floor: '#4e3b2a', ledge: '#2c2e31', dock: '#5a4632', water: '#1d3644', yard: '#4e3b2a', ford: '#4e3b2a', road: '#4e3b2a', cobble: '#4e3b2a' },
  blotch: ['rgba(0,0,0,0.04)', 'rgba(255,230,200,0.03)'], bank: 'rgba(0,0,0,0)',
  grade: 'rgb(150,146,172)', bg: '#141c16', tree: 'oak', night: true, under: 'floor', shadow: 0.22,
};
THEMES.paris = {
  col: { grass: '#34402c', road: '#55514a', cobble: '#5e5a52', floor: '#5a4632', dock: '#4c3b2b', water: '#18303c', yard: '#4a4640', ford: '#3b5560' },
  blotch: ['rgba(0,0,0,0.05)', 'rgba(200,190,170,0.03)'], bank: 'rgba(60,55,45,0.9)',
  grade: 'rgb(112,116,158)', bg: '#141812', tree: 'oak', night: true, shadow: 0.2,
  roofs: ['#4a4f5a', '#3e434c', '#56504a'],
};
const rnd = (s) => { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// co-op team-mates: same olive kit with a different helmet band so you can tell who's who
const MATES = [
  { body: '#5d6838', dark: '#3f4826', helm: '#4c5729', rim: '#3a4220' },
  { body: '#56653f', dark: '#3a4629', helm: '#3f5560', rim: '#2b3c44' },
  { body: '#606339', dark: '#424526', helm: '#6a5a2c', rim: '#4a3e1e' },
  { body: '#5a6340', dark: '#3e452b', helm: '#5c3f3a', rim: '#3e2a26' },
];
const TAGS = ['#e8f5c8', '#8fd3ff', '#ffd36e', '#ff9a8a'];

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = 1;
    this.resize();
  }
  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(window.innerWidth * this.dpr);
    this.cv.height = Math.round(window.innerHeight * this.dpr);
  }

  // ---------------------------------------------------------------- ground texture
  setGame(game) {
    this.game = game;
    const L = game.level, def = game.def;
    const TH = this.th = THEMES[def.theme] || THEMES.normandy;
    const c = document.createElement('canvas');
    c.width = L.w * GPX; c.height = L.h * GPX;
    const g = c.getContext('2d');
    this.ground = c; this.gctx = g;
    const kindAt = (x, y) => {
      const t = TILES[L.ch(x, y)];
      if (t.kind === 'extract') return def.extractGround || 'grass';
      if (!t.solid || t.kind === 'water') return t.kind;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = TILES[L.ch(x + dx, y + dy)];
        if (n.kind === 'cobble') return 'cobble';
      }
      if (t.kind === 'void' || t.kind === 'loco') return 'void';
      return t.kind === 'building' ? 'yard' : (TH.under || 'grass');
    };
    const COL = TH.col;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const k = kindAt(x, y); if (k === 'void') continue;
      g.fillStyle = COL[k]; g.fillRect(x * GPX, y * GPX, GPX + 1, GPX + 1);
    }
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * c.width, y = Math.random() * c.height, r = 20 + Math.random() * 90;
      g.fillStyle = Math.random() < 0.5 ? TH.blotch[0] : TH.blotch[1];
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (const k of ['road', 'yard', 'cobble', 'ford']) {
      g.fillStyle = COL[k];
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        if (kindAt(x, y) !== k) continue;
        for (let i = 0; i < 7; i++) {
          g.beginPath();
          g.arc((x + 0.5 + (Math.random() - 0.5) * 1.1) * GPX, (y + 0.5 + (Math.random() - 0.5) * 1.1) * GPX, GPX * (0.25 + Math.random() * 0.25), 0, 7);
          g.fill();
        }
      }
    }
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const k = kindAt(x, y), px = x * GPX, py = y * GPX;
      if (k === 'grass') {
        if (TH.snow) {
          for (let i = 0; i < 6; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.6)' : 'rgba(120,135,160,0.25)'; g.fillRect(px + Math.random() * GPX, py + Math.random() * GPX, 2, 2); }
          if (Math.random() < 0.08) { g.strokeStyle = 'rgba(90,80,60,0.5)'; g.lineWidth = 1.5; const gx = px + Math.random() * GPX, gy = py + Math.random() * GPX; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + 4, gy - 5); g.moveTo(gx + 2, gy); g.lineTo(gx - 2, gy - 4); g.stroke(); }
        } else {
          for (let i = 0; i < 14; i++) {
            const gx = px + Math.random() * GPX, gy = py + Math.random() * GPX;
            g.strokeStyle = Math.random() < 0.5 ? 'rgba(30,50,15,0.45)' : 'rgba(150,170,80,0.35)';
            g.lineWidth = 1.2; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + (Math.random() - 0.5) * 3, gy - 3 - Math.random() * 3); g.stroke();
          }
          if (Math.random() < 0.05) { g.fillStyle = ['#d8d39a', '#c96a5a', '#e9e6d8'][(Math.random() * 3) | 0]; for (let i = 0; i < 5; i++) g.fillRect(px + Math.random() * GPX, py + Math.random() * GPX, 2, 2); }
        }
      } else if (k === 'road' || k === 'yard') {
        for (let i = 0; i < 10; i++) {
          g.fillStyle = Math.random() < 0.5 ? 'rgba(60,45,25,0.3)' : (TH.snow ? 'rgba(235,240,245,0.5)' : 'rgba(180,160,120,0.3)');
          g.fillRect(px + Math.random() * GPX, py + Math.random() * GPX, 2 + Math.random() * 3, 2 + Math.random() * 2);
        }
        if (k === 'road') {
          const vert = kindAt(x, y - 1) === 'road' && kindAt(x, y + 1) === 'road';
          g.strokeStyle = TH.snow ? 'rgba(90,85,80,0.3)' : 'rgba(60,45,28,0.28)'; g.lineWidth = 4;
          if (TH.snow) { // boot prints instead of wheel ruts
            g.fillStyle = 'rgba(95,95,100,0.35)';
            for (let i = 0; i < 3; i++) g.fillRect(px + 8 + Math.random() * (GPX - 16), py + 4 + i * 12 + Math.random() * 4, 3, 5);
          } else for (const o of [0.3, 0.7]) {
            g.beginPath();
            if (vert) { g.moveTo(px + GPX * o, py); g.lineTo(px + GPX * o + (Math.random() - 0.5) * 3, py + GPX); }
            else { g.moveTo(px, py + GPX * o); g.lineTo(px + GPX, py + GPX * o + (Math.random() - 0.5) * 3); }
            g.stroke();
          }
        }
      } else if (k === 'cobble') {
        const n = 4, sz = GPX / n;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const off = (j % 2) * sz / 2, v = 95 + Math.random() * 40;
          g.fillStyle = `rgb(${v + 8},${v + 2},${v - 10})`;
          g.beginPath(); g.roundRect ? g.roundRect(px + i * sz + off + 1, py + j * sz + 1, sz - 2.5, sz - 2.5, 3) : g.rect(px + i * sz + off + 1, py + j * sz + 1, sz - 2.5, sz - 2.5); g.fill();
        }
      } else if (k === 'floor' && !def.train) { // parquet
        g.strokeStyle = 'rgba(20,12,6,0.35)'; g.lineWidth = 1.5;
        for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(px, py + i * GPX / 4); g.lineTo(px + GPX, py + i * GPX / 4); g.stroke(); }
        for (let i = 0; i < 4; i++) { const ox = ((x + i) % 2) * GPX / 2; g.beginPath(); g.moveTo(px + ox + GPX / 4, py + i * GPX / 4); g.lineTo(px + ox + GPX / 4, py + (i + 1) * GPX / 4); g.stroke(); }
      } else if (k === 'dock') {
        for (let i = 0; i < 4; i++) {
          const v = 95 + Math.random() * 25;
          g.fillStyle = `rgb(${v + 10},${v - 15},${v - 45})`; g.fillRect(px, py + i * GPX / 4 + 1, GPX, GPX / 4 - 2);
          g.fillStyle = '#2b2118'; g.fillRect(px + 4, py + i * GPX / 4 + 4, 2, 2); g.fillRect(px + GPX - 6, py + i * GPX / 4 + 4, 2, 2);
        }
      } else if (k === 'water' || k === 'ford') {
        g.strokeStyle = k === 'ford' ? 'rgba(220,235,240,0.3)' : 'rgba(160,200,210,0.18)'; g.lineWidth = 2;
        for (let i = 0; i < 3; i++) { const wx = px + Math.random() * GPX, wy = py + Math.random() * GPX; g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 6, wy - 3, wx + 12, wy); g.stroke(); }
        if (k === 'ford') for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(120,120,110,0.6)'; g.beginPath(); g.arc(px + Math.random() * GPX, py + Math.random() * GPX, 3 + Math.random() * 3, 0, 7); g.fill(); }
      }
    }
    if (def.train) {
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const k = kindAt(x, y), px = x * GPX, py = y * GPX;
        if (k === 'floor') {
          g.strokeStyle = 'rgba(20,12,6,0.35)'; g.lineWidth = 1.5;
          for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(px, py + i * GPX / 4); g.lineTo(px + GPX, py + i * GPX / 4); g.stroke(); }
          if (y >= 6 && y <= 8) { // the aisle runner
            g.fillStyle = y === 7 ? 'rgba(120,28,24,0.75)' : 'rgba(120,28,24,0.45)'; g.fillRect(px, py + (y === 6 ? GPX * 0.55 : 0), GPX + 1, y === 7 ? GPX : GPX * 0.45);
            if (y === 7) { g.fillStyle = 'rgba(200,160,80,0.35)'; g.fillRect(px, py + 3, GPX + 1, 2); g.fillRect(px, py + GPX - 5, GPX + 1, 2); }
          }
        } else if (k === 'ledge') {
          g.strokeStyle = 'rgba(120,120,125,0.35)'; g.lineWidth = 2;
          for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(px + i * GPX / 5 + 4, py + 4); g.lineTo(px + i * GPX / 5 + 4, py + GPX - 4); g.stroke(); }
        }
      }
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (kindAt(x, y) === 'void') g.clearRect(x * GPX, y * GPX, GPX, GPX);
      // scenery for the countryside rushing past (repeats every 48 tiles)
      this.scenery = [];
      for (let i = 0; i < 26; i++) {
        const top = i % 2 === 0, x = Math.random() * 48, y = top ? -4 + Math.random() * 6.2 : 12.8 + Math.random() * 6;
        const r = Math.random();
        this.scenery.push(r < 0.6 ? { type: 'tree', x, y, s: 0.5 + Math.random() * 0.6, k: Math.random() } : r < 0.8 ? { type: 'field', x, y, w: 3 + Math.random() * 6, h: 1.5 + Math.random() * 2 } : { type: 'house', x, y, k: Math.random() });
      }
    }
    // soft banks along every water edge
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (kindAt(x, y) !== 'water') continue;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nk = kindAt(x + dx, y + dy);
        if (nk === 'water' || nk === 'dock' || nk === 'ford') continue;
        const x0 = (x + (dx > 0 ? 1 : 0)) * GPX, y0 = (y + (dy > 0 ? 1 : 0)) * GPX;
        const gr = dx ? g.createLinearGradient(x0, 0, x0 - dx * GPX * 0.7, 0) : g.createLinearGradient(0, y0, 0, y0 - dy * GPX * 0.7);
        gr.addColorStop(0, TH.bank); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x * GPX, y * GPX, GPX, GPX);
      }
    }
    this.zoneEdges = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (!L.isExtract(x + 0.5, y + 0.5)) continue;
      if (!L.isExtract(x - 0.5, y + 0.5)) this.zoneEdges.push([x, y, x, y + 1]);
      if (!L.isExtract(x + 1.5, y + 0.5)) this.zoneEdges.push([x + 1, y, x + 1, y + 1]);
      if (!L.isExtract(x + 0.5, y - 0.5)) this.zoneEdges.push([x, y, x + 1, y]);
      if (!L.isExtract(x + 0.5, y + 1.5)) this.zoneEdges.push([x, y + 1, x + 1, y + 1]);
    }
    this.blocks = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = TILES[L.ch(x, y)];
      if (t.h && t.kind !== 'building' && t.kind !== 'van') this.blocks.push({ x, y, t, h: t.h, s: rnd(x * 31 + y * 17) });
    }
    // vehicles: one bounding box per connected run of van tiles
    this.vans = [];
    const seenV = new Set();
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (L.ch(x, y) !== 'n' || seenV.has(y * L.w + x)) continue;
      let x1 = x, y1 = y;
      while (L.ch(x1 + 1, y) === 'n') x1++;
      while (L.ch(x, y1 + 1) === 'n') y1++;
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) seenV.add(yy * L.w + xx);
      this.vans.push({ x0: x, y0: y, x1: x1 + 1, y1: y1 + 1 });
    }
  }

  paintDecals() {
    const D = this.game.decals; if (!D.length) return;
    const g = this.gctx;
    for (const d of D) {
      const x = d.x * GPX, y = d.y * GPX, s = d.s * GPX;
      if (d.type === 'scorch') {
        const gr = g.createRadialGradient(x, y, 0, x, y, s);
        gr.addColorStop(0, 'rgba(15,12,10,0.75)'); gr.addColorStop(0.6, 'rgba(25,20,15,0.4)'); gr.addColorStop(1, 'rgba(25,20,15,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
        g.fillStyle = 'rgba(10,8,6,0.5)';
        for (let i = 0; i < 14; i++) { const a = Math.random() * 7, r = s * (0.5 + Math.random() * 0.7); g.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 3); }
      } else if (d.type === 'blood') {
        g.fillStyle = 'rgba(70,12,10,0.55)';
        for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s, s * (0.15 + Math.random() * 0.25), 0, 7); g.fill(); }
      } else if (d.type === 'drop') {
        g.fillStyle = 'rgba(80,14,10,0.6)'; g.fillRect(x, y, 2.5, 2.5);
      } else if (d.type === 'casing') {
        g.save(); g.translate(x, y); g.rotate(d.a); g.fillStyle = '#c9a24a'; g.fillRect(-2, -1, 4, 2); g.restore();
      }
    }
    D.length = 0;
  }

  // ---------------------------------------------------------------- frame
  draw(game, ui) {
    this.paintDecals();
    this.uiAiming = !!ui.aiming;
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height, L = game.level;
    const ppu = Math.min(W, H) / (W > H ? 10.5 : 9.5) * (game.cam.zoom || 1) * (game.def.zoom || 1);
    const sh = game.cam.shake;
    // keep the view inside the map so we never show the void past the edges
    const hw = W / 2 / ppu, hh = H / 2 / ppu;
    const camX = L.w > hw * 2 ? Math.max(hw, Math.min(L.w - hw, game.cam.x)) : L.w / 2;
    const camY = L.h > hh * 2 ? Math.max(hh, Math.min(L.h - hh, game.cam.y)) : L.h / 2;
    const cx = camX + (Math.random() - 0.5) * sh * 0.6, cy = camY + (Math.random() - 0.5) * sh * 0.6;
    this.ppu = ppu; this.cx = cx; this.cy = cy; this.W = W; this.H = H;
    const P = (x, y, z = 0) => { const f = CAMZ / (CAMZ - z); return [(x - cx) * ppu * f + W / 2, (y - cy) * ppu * f + H / 2, f]; };
    this.P = P;

    // ground
    ctx.fillStyle = this.th.bg; ctx.fillRect(0, 0, W, H);
    if (game.def.train) this.drawLandscape(game, cx, cy, ppu, W, H);
    let sx = (cx - W / 2 / ppu) * GPX, sy = (cy - H / 2 / ppu) * GPX, sw = W / ppu * GPX, shh = H / ppu * GPX;
    let dx = 0, dy = 0, dw = W, dh = H;
    if (sx < 0) { const k = -sx / sw; dx += k * W; dw -= k * W; sw += sx; sx = 0; }
    if (sy < 0) { const k = -sy / shh; dy += k * H; dh -= k * H; shh += sy; sy = 0; }
    if (sx + sw > this.ground.width) { const over = sx + sw - this.ground.width; dw -= over / sw * dw; sw -= over; }
    if (sy + shh > this.ground.height) { const over = sy + shh - this.ground.height; dh -= over / shh * dh; shh -= over; }
    if (sw > 0 && shh > 0) ctx.drawImage(this.ground, sx, sy, sw, shh, dx, dy, dw, dh);

    const vx0 = cx - W / 2 / ppu - 3, vx1 = cx + W / 2 / ppu + 3, vy0 = cy - H / 2 / ppu - 3, vy1 = cy + H / 2 / ppu + 3;
    const vis = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

    // water shimmer + extraction dock + boat
    const t = performance.now() / 1000;
    if (game.extractCenter) {
      const e = game.extractCenter;
      ctx.strokeStyle = `rgba(255,214,110,${0.45 + Math.sin(t * 4) * 0.25})`; ctx.lineWidth = 3 * this.dpr; ctx.setLineDash([10 * this.dpr, 8 * this.dpr]);
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of this.zoneEdges) {
        if (!vis(x0, y0)) continue;
        const a = P(x0, y0), b = P(x1, y1); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke(); ctx.setLineDash([]);
      if (vis(e.x, e.y + 3)) {
        if (game.def.extract === 'boat') this.drawBoat(game.boat, t);
        else if (game.def.extract === 'border') this.drawBorderSign(e);
      }
    }

    // ---- shadows (one union path)
    ctx.fillStyle = `rgba(10,15,5,${this.th.shadow ?? 0.3})`;
    ctx.beginPath();
    const shadowRect = (x0, y0, x1, y1, h) => {
      for (const k of [0, 0.5, 1]) {
        const ox = 0.38 * h * k, oy = 0.26 * h * k;
        const [a, b] = P(x0 + ox, y0 + oy), [c, d] = P(x1 + ox, y1 + oy);
        ctx.rect(a, b, c - a, d - b);
      }
    };
    for (const b of L.buildings) if (vis((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2) || vis(b.x0, b.y0) || vis(b.x1, b.y1)) shadowRect(b.x0, b.y0, b.x1, b.y1, 3);
    for (const b of this.blocks) if (vis(b.x, b.y) && b.t.kind !== 'tree') shadowRect(b.x, b.y, b.x + 1, b.y + 1, b.h);
    ctx.fill();
    ctx.fillStyle = `rgba(10,15,5,${this.th.shadow ?? 0.32})`;
    for (const b of this.blocks) if (b.t.kind === 'tree' && vis(b.x, b.y)) {
      const [a, c] = P(b.x + 0.5 + 0.9, b.y + 0.5 + 0.6);
      ctx.beginPath(); ctx.ellipse(a, c, ppu * 0.85, ppu * 0.7, 0, 0, 7); ctx.fill();
    }

    // ---- tunnel warning: the running boards flash red
    if (game.tunnel && (game.tunnel.warned || game.tunnel.active > 0) && Math.sin(t * 10) > -0.2) {
      ctx.fillStyle = 'rgba(255,40,30,0.28)';
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.ch(x, y) === 'L' && vis(x, y)) { const [ax, ay] = P(x, y); ctx.fillRect(ax, ay, ppu + 1, ppu + 1); }
    }
    // ---- campfires
    for (const f of game.fires) if (f.z < 1 && vis(f.x, f.y)) this.drawCampfire(f);
    // ---- pickups, barrels, bodies
    for (const p of game.pickups) if (p.alive && vis(p.x, p.y)) this.drawPickup(p);
    for (const it of game.items) if (!it.taken && vis(it.x, it.y)) this.drawItem(it, game, t);
    for (const r of game.radios || []) if (vis(r.x, r.y)) this.drawRadio(r, game, t);
    if (game.def.extract === 'courier' && game.extractCenter && vis(game.extractCenter.x, game.extractCenter.y)) this.drawCourier(game.extractCenter, t);
    for (const b of game.barrels) if (b.alive && vis(b.x, b.y)) this.drawBarrel(b);
    for (const a of game.actors) if (!a.alive && !a.hidden && vis(a.x, a.y)) this.drawBody(a);

    // ---- low blocks (sandbags, crates) under the actors
    const low = [], tall = [];
    for (const b of this.blocks) if (vis(b.x, b.y)) (b.h < 1 ? low : tall).push(b);
    for (const b of low) this.drawBlock(b, L);

    // ---- actors
    for (const a of game.actors) if (a.alive && !a.hidden && vis(a.x, a.y)) {
      ctx.globalAlpha = a.state === 'boarding' || a.scared ? Math.max(0, a.fade) : 1;
      this.drawActor(a, game); ctx.globalAlpha = 1;
    }
    for (const g of game.grenades) this.drawGrenade(g, t);

    // ---- bullets (additive tracers)
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const b of game.bullets) {
      const [x0, y0] = P(b.px, b.py, 0.85), [x1, y1] = P(b.x, b.y, 0.85);
      ctx.strokeStyle = b.team === 0 ? 'rgba(255,240,170,0.9)' : 'rgba(255,170,100,0.9)';
      ctx.lineWidth = ppu * 0.055; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    this.drawParts(game, false);

    // ---- tall blocks + houses, sorted so lower/farther things draw first
    const items = tall.map(b => ({ b, z: b.h, d: -Math.hypot(b.x + 0.5 - cx, b.y + 0.5 - cy) }));
    for (const B of L.buildings) {
      if (!(vis(B.x0, B.y0) || vis(B.x1, B.y1) || vis(B.x0, B.y1) || vis(B.x1, B.y0))) continue;
      const mx = Math.max(B.x0, Math.min(cx, B.x1)), my = Math.max(B.y0, Math.min(cy, B.y1));
      items.push({ B, z: B.ridge, d: -Math.hypot(mx - cx, my - cy) });
    }
    for (const V of this.vans) if (vis(V.x0, V.y0) || vis(V.x1, V.y1)) items.push({ V, z: 1.7, d: -Math.hypot((V.x0 + V.x1) / 2 - cx, (V.y0 + V.y1) / 2 - cy) });
    items.sort((a, b) => a.z - b.z || a.d - b.d);
    for (const it of items) it.V ? this.drawVan(it.V, t, game) : it.B ? this.drawHouse(it.B, cx, cy) : this.drawBlock(it.b, L);

    if (game.def.train) this.drawLoco(t);
    this.drawSmokes(game);
    this.drawParts(game, true);

    // ---- ghosts: you can always see yourself and your airmen through roofs
    ctx.globalAlpha = 0.33;
    for (const a of game.actors) if (a.alive && !a.hidden && (a.kind === 'player' || (a.kind === 'airman' && a.state === 'follow'))) this.drawActor(a, game, true);
    ctx.globalAlpha = 1;

    // ---- colour grade (late afternoon) + lights
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = this.th.grade; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    if (game.tunnel && game.tunnel.active > 0) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H); }
    ctx.globalCompositeOperation = 'lighter';
    if (game.def.lights) for (const [lx0, ly0] of game.def.lights) {
      if (!vis(lx0, ly0)) continue;
      const [lx, ly] = P(lx0, ly0, 1.2), r = ppu * 3.4 * (0.96 + Math.sin(t * 9 + lx0) * 0.04);
      const gr2 = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
      gr2.addColorStop(0, 'rgba(255,205,130,0.5)'); gr2.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = gr2; ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
    }
    for (const l of game.lamps) if (l.on && vis(l.x, l.y)) this.drawBeam(l);
    for (const l of game.lights) {
      const [x, y] = P(l.x, l.y, 0.5), r = l.r * ppu, k = (l.life / l.max) * (l.dim || 1);
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,190,110,${(this.th.night ? 0.7 : 0.45) * k})`); gr.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const Pl = game.player;
    if (this.th.night && Pl.alive) { // soft moonlit halo keeps you readable at night
      const [hx, hy] = P(Pl.x, Pl.y, 0.5), hr = ppu * 2.6;
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
      hg.addColorStop(0, 'rgba(120,140,190,0.22)'); hg.addColorStop(1, 'rgba(120,140,190,0)');
      ctx.fillStyle = hg; ctx.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // vignette + damage
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    const hurt = Pl.alive ? Math.max(0, 1 - Pl.hp / Pl.maxHp) : 1;
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(${Math.round(60 + 140 * hurt)},0,0,${0.45 + hurt * 0.3})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    this.drawOverlay(game, ui);
  }

  // ---------------------------------------------------------------- props
  quad(a, b, c, d) { const x = this.ctx; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c[0], c[1]); x.lineTo(d[0], d[1]); x.closePath(); }

  drawBlock(b, L) {
    const ctx = this.ctx, P = this.P, { x, y, h, t } = b, cx = this.cx, cy = this.cy;
    if (t.kind === 'tree') return this.drawTree(b);
    const C = {
      hedge: ['#2f4a1f', '#3c5a26', '#29401b'],
      ruin: ['#837c70', '#9a9386', '#6f695e'],
      sandbag: ['#958457', '#b3a276', '#857650'],
      crate: ['#6a4f30', '#8d6c42', '#5a4228'],
      trainwall: ['#33432f', '#4a5c40', '#283624'],
      loco: ['#151517', '#26262a', '#0f0f11'],
      bench: ['#2f4430', '#4f6d47', '#273a28'],
      iwall: ['#7d7466', '#b3a990', '#6a6256'],
      table: ['#5a4028', '#e6dfcf', '#4a3420'],
      rock: ['#5b5f68', '#80858f', '#4b4f57'],
      tower: ['#4a3a2c', '#5e4a38', '#3e3024'],
    }[t.kind];
    const nh = (dx, dy) => L.tile(x + dx, y + dy).h || 0;
    const same = (dx, dy) => L.tile(x + dx, y + dy).kind === t.kind;
    // side faces that face the camera
    const faces = [];
    if (x + 1 < cx && nh(1, 0) < h) faces.push([[x + 1, y], [x + 1, y + 1], 0]);
    if (x > cx && nh(-1, 0) < h) faces.push([[x, y + 1], [x, y], 1]);
    if (y + 1 < cy && nh(0, 1) < h) faces.push([[x + 1, y + 1], [x, y + 1], 2]);
    if (y > cy && nh(0, -1) < h) faces.push([[x, y], [x + 1, y], 2]);
    for (const [a, c, s] of faces) {
      this.quad(P(a[0], a[1]), P(c[0], c[1]), P(c[0], c[1], h), P(a[0], a[1], h));
      ctx.fillStyle = s === 1 ? C[0] : C[2]; ctx.fill();
    }
    // top
    const tl = P(x, y, h), tr = P(x + 1, y, h), br = P(x + 1, y + 1, h), bl = P(x, y + 1, h);
    this.quad(tl, tr, br, bl); ctx.fillStyle = C[1]; ctx.fill();
    const s = tl[2] * this.ppu;
    if (t.kind === 'hedge') {
      for (let i = 0; i < 4; i++) {
        const ox = 0.2 + rnd(b.s * 9 + i) * 0.6, oy = 0.2 + rnd(b.s * 7 + i * 3) * 0.6;
        const [px, py] = P(x + ox, y + oy, h + 0.05);
        ctx.fillStyle = i % 2 ? '#47692c' : '#355222';
        ctx.beginPath(); ctx.arc(px, py, s * (0.28 + rnd(b.s + i) * 0.12), 0, 7); ctx.fill();
      }
      // fuzzy edges where the hedge row ends
      if (!same(1, 0) || !same(-1, 0) || !same(0, 1) || !same(0, -1)) {
        ctx.strokeStyle = '#2a4019'; ctx.lineWidth = s * 0.06; this.quad(tl, tr, br, bl); ctx.stroke();
      }
    } else if (t.kind === 'sandbag') {
      ctx.strokeStyle = 'rgba(60,50,30,0.6)'; ctx.lineWidth = s * 0.04;
      const horiz = same(1, 0) || same(-1, 0);
      for (const k of [0.33, 0.66]) {
        ctx.beginPath();
        if (horiz) { const a = P(x + k, y, h), c = P(x + k, y + 1, h); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); }
        else { const a = P(x, y + k, h), c = P(x + 1, y + k, h); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); }
        ctx.stroke();
      }
    } else if (t.kind === 'crate') {
      ctx.strokeStyle = '#4a3720'; ctx.lineWidth = s * 0.05;
      const i1 = P(x + 0.1, y + 0.1, h), i2 = P(x + 0.9, y + 0.1, h), i3 = P(x + 0.9, y + 0.9, h), i4 = P(x + 0.1, y + 0.9, h);
      this.quad(i1, i2, i3, i4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i1[0], i1[1]); ctx.lineTo(i3[0], i3[1]); ctx.moveTo(i2[0], i2[1]); ctx.lineTo(i4[0], i4[1]); ctx.stroke();
    } else if (t.kind === 'trainwall') {
      ctx.strokeStyle = 'rgba(210,180,90,0.55)'; ctx.lineWidth = s * 0.06;
      const m1 = P(x, y + 0.5, h), m2 = P(x + 1, y + 0.5, h); ctx.beginPath(); ctx.moveTo(m1[0], m1[1]); ctx.lineTo(m2[0], m2[1]); ctx.stroke();
    } else if (t.kind === 'iwall') {
      ctx.strokeStyle = 'rgba(60,52,44,0.5)'; ctx.lineWidth = s * 0.05; this.quad(tl, tr, br, bl); ctx.stroke();
    } else if (t.kind === 'loco') {
      if ((x + y) % 3 === 0) { const [rx, ry] = P(x + 0.5, y + 0.5, h); ctx.fillStyle = '#3a3a3e'; ctx.beginPath(); ctx.arc(rx, ry, s * 0.07, 0, 7); ctx.fill(); }
      if (y === 7 && x === 9) { const [cx2, cy2] = P(9.5, 7.5, h + 0.3); ctx.fillStyle = '#0a0a0a'; ctx.beginPath(); ctx.arc(cx2, cy2, s * 0.45, 0, 7); ctx.fill(); ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(cx2, cy2, s * 0.3, 0, 7); ctx.fill(); }
    } else if (t.kind === 'table') {
      const [cx2, cy2] = P(x + 0.5, y + 0.5, h + 0.01); ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.beginPath(); ctx.arc(cx2, cy2, s * 0.08, 0, 7); ctx.fill();
    } else if (t.kind === 'rock') {
      for (let i = 0; i < 3; i++) {
        const [px, py] = P(x + 0.2 + rnd(b.s * 4 + i) * 0.6, y + 0.2 + rnd(b.s * 6 + i) * 0.6, h + 0.02);
        ctx.fillStyle = this.th.snow ? 'rgba(235,240,246,0.85)' : 'rgba(150,155,160,0.5)';
        ctx.beginPath(); ctx.arc(px, py, s * (0.18 + rnd(b.s + i * 5) * 0.15), 0, 7); ctx.fill();
      }
    } else if (t.kind === 'tower') {
      ctx.strokeStyle = '#2c2219'; ctx.lineWidth = s * 0.06; this.quad(tl, tr, br, bl); ctx.stroke();
      const lamp = this.game.lamps.find(l => Math.floor(l.x) === x && Math.floor(l.y) === y);
      const [lx, ly] = P(x + 0.5, y + 0.5, h + 0.35);
      ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(lx, ly, s * 0.26, 0, 7); ctx.fill();
      if (lamp) {
        const a = lamp.angle, [fx, fy] = P(x + 0.5 + Math.cos(a) * 0.22, y + 0.5 + Math.sin(a) * 0.22, h + 0.35);
        ctx.fillStyle = lamp.on ? '#fff6d8' : '#555'; ctx.beginPath(); ctx.arc(fx, fy, s * 0.13, 0, 7); ctx.fill();
      }
    } else if (t.kind === 'ruin') {
      ctx.fillStyle = '#6a645a';
      for (let i = 0; i < 3; i++) {
        const [px, py] = P(x + rnd(b.s * 5 + i) * 0.8 + 0.1, y + rnd(b.s * 3 + i * 2) * 0.8 + 0.1, h);
        ctx.fillRect(px, py, s * 0.18, s * 0.12);
      }
    }
  }

  drawTree(b) {
    if (this.th.tree === 'pine') return this.drawPine(b);
    const ctx = this.ctx, P = this.P, { x, y } = b;
    const z = 2.7;
    const base = P(x + 0.5, y + 0.5, z), s = base[2] * this.ppu;
    const blobs = [[0, 0, 0.72], [0.3, -0.25, 0.45], [-0.3, 0.2, 0.45], [0.2, 0.3, 0.4], [-0.25, -0.3, 0.4]];
    ctx.fillStyle = '#22381a';
    for (const [ox, oy, r] of blobs) { const [px, py] = P(x + 0.5 + ox, y + 0.5 + oy, z - 0.2); ctx.beginPath(); ctx.arc(px, py, s * (r + 0.06), 0, 7); ctx.fill(); }
    const cols = ['#33522a', '#3d6230', '#47703a'];
    blobs.forEach(([ox, oy, r], i) => { const [px, py] = P(x + 0.5 + ox, y + 0.5 + oy, z); ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.arc(px, py, s * r, 0, 7); ctx.fill(); });
    const [hx, hy] = P(x + 0.35, y + 0.35, z + 0.1);
    ctx.fillStyle = 'rgba(160,190,100,0.25)'; ctx.beginPath(); ctx.arc(hx, hy, s * 0.3, 0, 7); ctx.fill();
  }

  drawPine(b) {
    const ctx = this.ctx, P = this.P, { x, y } = b, ppu = this.ppu;
    const rot = b.s * 6;
    const tiers = [[1.0, 0.72, '#1f3524'], [1.9, 0.52, '#28432d'], [2.7, 0.32, '#325238'], [3.3, 0.12, '#3b5e40']];
    for (const [z, r, col] of tiers) {
      const [cx, cy, f] = P(x + 0.5, y + 0.5, z), R = r * ppu * f;
      ctx.fillStyle = col; ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = rot + i / 16 * Math.PI * 2, rr = i % 2 ? R * 0.68 : R;
        i ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      if (this.th.snow) {
        ctx.fillStyle = 'rgba(235,242,248,0.8)';
        for (let i = 0; i < 4; i++) { const a = rot + i * 1.7 + z, rr = R * 0.55; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, R * 0.16, 0, 7); ctx.fill(); }
      }
    }
  }

  drawCampfire(f) {
    const ctx = this.ctx, P = this.P, [x, y, k] = P(f.x, f.y, 0.05), s = this.ppu * k;
    ctx.fillStyle = '#55524c';
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; ctx.beginPath(); ctx.arc(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.3, s * 0.08, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#3a2618'; ctx.lineWidth = s * 0.08; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - s * 0.2, y - s * 0.12); ctx.lineTo(x + s * 0.2, y + s * 0.12); ctx.moveTo(x - s * 0.2, y + s * 0.12); ctx.lineTo(x + s * 0.2, y - s * 0.12); ctx.stroke();
    const gr = ctx.createRadialGradient(x, y, 0, x, y, s * 0.25);
    gr.addColorStop(0, 'rgba(255,220,120,0.95)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, s * 0.25, 0, 7); ctx.fill();
  }

  drawBorderSign(e) {
    const ctx = this.ctx, P = this.P, s = this.ppu;
    const px = e.x, py = e.y + 1.2;
    const [bx, by] = P(px, py, 0), [tx, ty, f] = P(px, py, 1.5);
    ctx.strokeStyle = '#3e2f22'; ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
    const w = s * f * 1.5, h = s * f * 0.42;
    ctx.fillStyle = '#c8b27a'; ctx.fillRect(tx - w / 2, ty - h, w, h);
    ctx.fillStyle = '#b23a2a'; ctx.fillRect(tx - w / 2, ty - h, w, h * 0.22); ctx.fillRect(tx - w / 2, ty - h * 0.22, w, h * 0.22);
    ctx.fillStyle = '#2a2016'; ctx.font = `900 ${Math.round(h * 0.4)}px system-ui,sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('ESPAÑA', tx, ty - h * 0.33);
  }

  drawBeam(l) {
    const ctx = this.ctx, P = this.P;
    const [ox, oy] = P(l.x, l.y, 0), R = l.range * this.ppu;
    const locked = l.lock > 0 && l.spotT > 0;
    const gr = ctx.createRadialGradient(ox, oy, 0, ox, oy, R);
    const c = locked ? '255,235,200' : '210,225,255';
    gr.addColorStop(0, `rgba(${c},0.04)`); gr.addColorStop(0.55, `rgba(${c},0.16)`); gr.addColorStop(0.92, `rgba(${c},0.32)`); gr.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, R, l.angle - l.half, l.angle + l.half); ctx.closePath(); ctx.fill();
    const [lx, ly] = P(l.x, l.y, 3.35), hr = this.ppu * 0.9;
    const hg = ctx.createRadialGradient(lx, ly, 0, lx, ly, hr);
    hg.addColorStop(0, `rgba(${c},0.8)`); hg.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = hg; ctx.fillRect(lx - hr, ly - hr, hr * 2, hr * 2);
  }

  drawHouse(B, cx, cy) {
    const ctx = this.ctx, P = this.P, { x0, y0, x1, y1, wall: h, ridge: r } = B;
    const alongX = (x1 - x0) >= (y1 - y0);
    const shade = (hex, k) => {
      const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
      return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
    };
    // walls facing the camera
    const walls = [];
    if (x1 < cx) walls.push({ a: [x1, y0], b: [x1, y1], k: 0.82, gable: !alongX });
    if (x0 > cx) walls.push({ a: [x0, y1], b: [x0, y0], k: 0.92, gable: !alongX });
    if (y1 < cy) walls.push({ a: [x1, y1], b: [x0, y1], k: 1.0, gable: alongX, door: true });
    if (y0 > cy) walls.push({ a: [x0, y0], b: [x1, y0], k: 0.7, gable: alongX });
    for (const w of walls) {
      const A = P(w.a[0], w.a[1]), Bp = P(w.b[0], w.b[1]), Bt = P(w.b[0], w.b[1], h), At = P(w.a[0], w.a[1], h);
      this.quad(A, Bp, Bt, At); ctx.fillStyle = shade(B.plaster, w.k); ctx.fill();
      // gable-end triangle
      if (w.gable) {
        const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2, R = P(mx, my, r);
        ctx.beginPath(); ctx.moveTo(At[0], At[1]); ctx.lineTo(Bt[0], Bt[1]); ctx.lineTo(R[0], R[1]); ctx.closePath(); ctx.fill();
      }
      // windows + door, placed with bilinear interpolation on the wall face
      const len = Math.round(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]));
      const at = (u, v) => P(w.a[0] + (w.b[0] - w.a[0]) * u, w.a[1] + (w.b[1] - w.a[1]) * u, h * v);
      for (let i = 0; i < len; i++) {
        const isDoor = w.door && i === Math.floor(len / 2);
        const u0 = (i + 0.3) / len, u1 = (i + 0.7) / len, v0 = isDoor ? 0 : 0.4, v1 = isDoor ? 0.6 : 0.72;
        this.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1));
        ctx.fillStyle = isDoor ? '#3d2a1a' : '#1f2328'; ctx.fill();
        if (!isDoor) { ctx.strokeStyle = shade(B.plaster, w.k * 0.75); ctx.lineWidth = this.ppu * 0.03; ctx.stroke(); }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; this.quad(A, Bp, Bt, At); ctx.stroke();
    }
    // roof planes (draw the one facing away first)
    let planes;
    if (alongX) {
      const my = (y0 + y1) / 2;
      const n = [[x0, y0, h], [x1, y0, h], [x1, my, r], [x0, my, r]], s = [[x0, y1, h], [x1, y1, h], [x1, my, r], [x0, my, r]];
      planes = cy < my ? [[s, 1.0], [n, 0.78]] : [[n, 0.78], [s, 1.0]];
    } else {
      const mx = (x0 + x1) / 2;
      const w = [[x0, y0, h], [x0, y1, h], [mx, y1, r], [mx, y0, r]], e = [[x1, y0, h], [x1, y1, h], [mx, y1, r], [mx, y0, r]];
      planes = cx < mx ? [[e, 0.82], [w, 0.95]] : [[w, 0.95], [e, 0.82]];
    }
    for (const [pl, k] of planes) {
      const pts = pl.map(p => P(p[0], p[1], p[2]));
      this.quad(...pts); ctx.fillStyle = shade(B.roof, k); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, this.ppu * 0.025); ctx.stroke();
      // tile courses parallel to the ridge
      ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = Math.max(1, this.ppu * 0.02);
      for (const f of [0.25, 0.5, 0.75]) {
        const a = pl[0], b = pl[1], c = pl[2], d = pl[3];
        const p1 = P(a[0] + (d[0] - a[0]) * f, a[1] + (d[1] - a[1]) * f, a[2] + (d[2] - a[2]) * f);
        const p2 = P(b[0] + (c[0] - b[0]) * f, b[1] + (c[1] - b[1]) * f, b[2] + (c[2] - b[2]) * f);
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
      }
    }
    // ridge cap
    const R1 = alongX ? P(x0, (y0 + y1) / 2, r) : P((x0 + x1) / 2, y0, r), R2 = alongX ? P(x1, (y0 + y1) / 2, r) : P((x0 + x1) / 2, y1, r);
    ctx.strokeStyle = shade(B.roof, 0.55); ctx.lineWidth = this.ppu * 0.07;
    ctx.beginPath(); ctx.moveTo(R1[0], R1[1]); ctx.lineTo(R2[0], R2[1]); ctx.stroke();
    // chimney
    const chx = alongX ? x0 + 1.2 : (x0 + x1) / 2 + 0.6, chy = alongX ? (y0 + y1) / 2 - 0.6 : y0 + 1.2;
    const c0 = P(chx, chy, r + 0.5), c1 = P(chx + 0.4, chy + 0.4, r + 0.5);
    ctx.fillStyle = '#5e4a3e'; ctx.fillRect(c0[0], c0[1], c1[0] - c0[0], c1[1] - c0[1]);
  }

  drawBoat(b, t) {
    const ctx = this.ctx, P = this.P, bob = Math.sin(t * 1.5) * 0.04;
    const pts = [[-1.4, -0.5], [1.0, -0.5], [1.6, 0], [1.0, 0.5], [-1.4, 0.5]].map(([x, y]) => P(b.x + x * 0.8 + 0.3, b.y + y * 1.1 + bob, 0.25));
    ctx.fillStyle = '#4a3624'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
    const inner = [[-1.2, -0.35], [0.9, -0.35], [1.3, 0], [0.9, 0.35], [-1.2, 0.35]].map(([x, y]) => P(b.x + x * 0.8 + 0.3, b.y + y * 1.1 + bob, 0.3));
    ctx.fillStyle = '#7a5a3a'; ctx.beginPath(); inner.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
    // thwarts + outboard motor
    ctx.strokeStyle = '#4a3624'; ctx.lineWidth = this.ppu * 0.08;
    for (const o of [-0.5, 0.3]) { const a = P(b.x + o + 0.3, b.y - 0.38 + bob, 0.32), c = P(b.x + o + 0.3, b.y + 0.38 + bob, 0.32); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
    const m0 = P(b.x - 0.95, b.y - 0.15 + bob, 0.45), m1 = P(b.x - 0.7, b.y + 0.15 + bob, 0.45);
    ctx.fillStyle = '#2a2a28'; ctx.fillRect(m0[0], m0[1], m1[0] - m0[0], m1[1] - m0[1]);
    // wake ripples
    ctx.strokeStyle = 'rgba(200,225,230,0.25)'; ctx.lineWidth = 2 * this.dpr;
    for (let i = 0; i < 2; i++) { const r = ((t * 0.6 + i * 0.5) % 1); const [wx, wy] = P(b.x + 0.3, b.y + bob, 0.05); ctx.beginPath(); ctx.ellipse(wx, wy, this.ppu * (1.4 + r), this.ppu * (0.7 + r * 0.6), 0, 0, 7); ctx.globalAlpha = 1 - r; ctx.stroke(); ctx.globalAlpha = 1; }
  }

  drawPickup(p) {
    const ctx = this.ctx, z = 0.25 + Math.sin(p.bob) * 0.08, [x, y, f] = this.P(p.x, p.y, z), s = this.ppu * f * (p.small ? 0.8 : 1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; const [gx, gy] = this.P(p.x, p.y); ctx.beginPath(); ctx.ellipse(gx, gy, s * 0.25, s * 0.15, 0, 0, 7); ctx.fill();
    if (p.type === 'box') { // a folded-down ration box, flaps up
      const w = s * 0.34, h = s * 0.26;
      ctx.fillStyle = '#8a6a3e'; ctx.fillRect(x - w, y - h * 0.3, w * 2, h);
      ctx.fillStyle = '#b89460'; ctx.fillRect(x - w, y - h * 1.1, w * 2, h * 0.8);
      ctx.fillStyle = 'rgba(210,190,140,.9)'; ctx.fillRect(x - w * 0.15, y - h * 1.1, w * 0.3, h * 0.8);
      ctx.strokeStyle = `rgba(255,214,110,${0.35 + Math.sin(p.bob * 2) * 0.2})`; ctx.lineWidth = 2 * this.dpr;
      ctx.strokeRect(x - w - 3 * this.dpr, y - h * 1.1 - 3 * this.dpr, w * 2 + 6 * this.dpr, h * 1.9 + 6 * this.dpr);
      return;
    }
    if (p.type === 'w') {
      const lk = LOOK[p.gun] || { len: 0.7 }, a = p.a || 0.6, L2 = lk.len * s * 0.9;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.strokeStyle = 'rgba(255,240,180,0.35)'; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-L2 / 2, 0); ctx.lineTo(L2 / 2, 0); ctx.stroke();
      ctx.strokeStyle = lk.wood ? '#6a4628' : '#2a2a2a'; ctx.lineWidth = s * 0.08;
      ctx.beginPath(); ctx.moveTo(-L2 / 2, 0); ctx.lineTo(L2 / 2, 0); ctx.stroke();
      ctx.strokeStyle = '#1d1d1d'; ctx.lineWidth = s * 0.045; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L2 / 2, 0); ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.type === 'h') {
      ctx.fillStyle = '#e9e4d6'; ctx.fillRect(x - s * 0.22, y - s * 0.16, s * 0.44, s * 0.32);
      ctx.fillStyle = '#c0302a'; ctx.fillRect(x - s * 0.04, y - s * 0.12, s * 0.08, s * 0.24); ctx.fillRect(x - s * 0.12, y - s * 0.04, s * 0.24, s * 0.08);
    } else if (p.type === 'a') {
      ctx.fillStyle = '#4f5a2e'; ctx.fillRect(x - s * 0.24, y - s * 0.15, s * 0.48, s * 0.3);
      ctx.fillStyle = '#c9a24a'; for (let i = 0; i < 4; i++) ctx.fillRect(x - s * 0.18 + i * s * 0.1, y - s * 0.1, s * 0.05, s * 0.2);
    } else {
      for (const o of [-0.12, 0.12]) { ctx.fillStyle = '#3d4a2a'; ctx.beginPath(); ctx.ellipse(x + o * s, y, s * 0.1, s * 0.13, 0, 0, 7); ctx.fill(); }
    }
  }
  drawBarrel(b) {
    const ctx = this.ctx, [x, y, f] = this.P(b.x, b.y, 0.9), s = this.ppu * f, [gx, gy] = this.P(b.x, b.y);
    ctx.fillStyle = '#5a1e18'; ctx.beginPath(); ctx.moveTo(gx - s * 0.3, gy); ctx.lineTo(x - s * 0.3, y); ctx.lineTo(x + s * 0.3, y); ctx.lineTo(gx + s * 0.3, gy); ctx.fill();
    ctx.fillStyle = '#8b2c22'; ctx.beginPath(); ctx.arc(x, y, s * 0.32, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5a1e18'; ctx.lineWidth = s * 0.04; ctx.beginPath(); ctx.arc(x, y, s * 0.22, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d8c070'; ctx.beginPath(); ctx.arc(x + s * 0.12, y - s * 0.1, s * 0.05, 0, 7); ctx.fill();
  }
  drawGrenade(g, t) {
    const ctx = this.ctx, [gx, gy] = this.P(g.x, g.y), [x, y, f] = this.P(g.x, g.y, g.z + 0.08), s = this.ppu * f;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(gx, gy, s * 0.1, s * 0.07, 0, 0, 7); ctx.fill();
    ctx.fillStyle = g.smoke ? '#8a8f86' : g.owner.team === 1 ? '#5a5f55' : '#3e4a2a'; ctx.beginPath(); ctx.arc(x, y, s * 0.1, 0, 7); ctx.fill();
    if (g.smoke) { ctx.fillStyle = '#d8d8d0'; ctx.fillRect(x - s * 0.1, y - s * 0.02, s * 0.2, s * 0.04); return; }
    if (g.landed && g.fuse < 1.6 && Math.sin(t * 22) > 0) {
      ctx.strokeStyle = 'rgba(255,60,40,0.8)'; ctx.lineWidth = 2 * this.dpr;
      ctx.beginPath(); ctx.arc(gx, gy, this.ppu * 3.2 * (1 - g.fuse / 2.1) + this.ppu * 0.4, 0, 7); ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- soldiers
  drawActor(a, game, ghost = false) {
    if (a.type === 'dog') return this.drawDog(a, game);
    if (a.kind === 'civ') return this.drawCiv(a);
    const ctx = this.ctx, P = this.P, ppu = this.ppu;
    const isP = a.kind === 'player', isA = a.kind === 'airman', E = a.kind === 'enemy';
    if (isP && a.boxed) return this.drawBox(a, game, ghost);
    const plain = game.def.disguise && (isA || (isP && a.disguised));
    const pal = isP ? (plain ? { body: '#4a3a2c', dark: '#2e241b', helm: '#2b2622', rim: '#1d1916' } : MATES[(a.color || 0) % MATES.length])
      : isA ? (plain ? [{ body: '#3c4656', dark: '#262c36', helm: '#4a4038', rim: '#2e2822' }, { body: '#5a5550', dark: '#3a3733', helm: '#3c3a36', rim: '#24221f' }, { body: '#4d3f35', dark: '#30271f', helm: '#5b4a3a', rim: '#3a2e24' }][this.game.airmen.indexOf(a) % 3] : { body: '#6e4a2c', dark: '#4a3120', helm: '#5a3b22', rim: '#3e2817' })
      : a.type === 'checker' ? { body: '#5a6256', dark: '#3c423a', helm: '#4a5248', rim: '#2a2f29' }
      : a.type === 'officer' ? { body: '#4d5250', dark: '#323634', helm: '#3a3e3c', rim: '#1f2221' }
      : { body: '#666b5e', dark: '#45493f', helm: '#565c52', rim: '#3a3f37' };
    const flash = a.flash > 0 && !ghost;
    const ang = a.angle, ca = Math.cos(ang), sa = Math.sin(ang);
    const rolling = isP && a.rollT > 0;
    const sitting = isA && (a.state === 'held' || a.state === 'hiding');

    if (!ghost) {
      const [sx, sy, sf] = P(a.x + 0.12, a.y + 0.1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sx, sy, ppu * sf * 0.36, ppu * sf * 0.3, 0, 0, 7); ctx.fill();
    }
    // feet
    const sp = Math.hypot(a.vx || 0, a.vy || 0), mang = sp > 0.1 ? Math.atan2(a.vy, a.vx) : ang;
    const sw = sp > 0.1 ? Math.sin(a.walk * 2.2) * 0.2 : 0;
    if (!sitting && !rolling) {
      ctx.fillStyle = pal.dark;
      for (const side of [-1, 1]) {
        const fx = a.x + Math.cos(mang) * sw * side - Math.sin(mang) * 0.12 * side;
        const fy = a.y + Math.sin(mang) * sw * side + Math.cos(mang) * 0.12 * side;
        const [px, py, f] = P(fx, fy, 0.15);
        ctx.beginPath(); ctx.ellipse(px, py, ppu * f * 0.1, ppu * f * 0.08, mang, 0, 7); ctx.fill();
      }
    }
    const crouch = isP && a.crouch && !rolling;
    const bz = sitting ? 0.45 : rolling ? 0.35 : crouch ? 0.56 : 0.8;
    const hz = sitting ? 0.7 : rolling ? 0.45 : crouch ? 0.76 : 1.02;
    // torso (shoulders perpendicular to facing)
    const [bx, by, bf] = P(a.x, a.y, bz), s = ppu * bf;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(rolling ? a.walk * 3 : ang);
    ctx.fillStyle = flash ? '#fff' : pal.body;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-s * 0.16, -s * 0.28, s * 0.32, s * 0.56, s * 0.12) : ctx.rect(-s * 0.16, -s * 0.28, s * 0.32, s * 0.56); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-s * 0.16, -s * 0.05, s * 0.32, s * 0.1); // belt
    if (isP) { ctx.fillStyle = '#6f6a4a'; ctx.fillRect(-s * 0.2, -s * 0.12, s * 0.1, s * 0.24); } // pack
    if (isP && a.item) { ctx.fillStyle = '#7a4e2a'; ctx.fillRect(-s * 0.28, -s * 0.16, s * 0.14, s * 0.32); ctx.fillStyle = '#d8b86a'; ctx.fillRect(-s * 0.24, -s * 0.03, s * 0.05, s * 0.06); } // satchel
    ctx.restore();

    // weapon + hands
    if (!sitting && !rolling) {
      const hidden = isP && a.disguised && !(a === game.player ? this.uiAiming : a.aiming);
      const gz = crouch ? 0.64 : 0.88, gun = hidden ? null : isP ? a.guns[a.wi || 0].id : E ? a.gun.snd : null, lk = LOOK[gun] || { len: 0.68 };
      if (gun) {
        const len = lk.len;
        const [g0x, g0y, gf] = P(a.x + ca * 0.05 + sa * 0.08, a.y + sa * 0.05 - ca * 0.08, gz);
        const [g1x, g1y] = P(a.x + ca * len + sa * 0.08, a.y + sa * len - ca * 0.08, gz);
        ctx.lineCap = 'round';
        ctx.strokeStyle = lk.wood ? '#5a3d22' : '#2a2a2a';
        ctx.lineWidth = ppu * gf * (lk.w || 0.08);
        ctx.beginPath(); ctx.moveTo(g0x, g0y); ctx.lineTo(g1x, g1y); ctx.stroke();
        ctx.strokeStyle = '#1d1d1d'; ctx.lineWidth = ppu * gf * 0.045;
        const [m0x, m0y] = P(a.x + ca * len * 0.55 + sa * 0.08, a.y + sa * len * 0.55 - ca * 0.08, gz);
        ctx.beginPath(); ctx.moveTo(m0x, m0y); ctx.lineTo(g1x, g1y); ctx.stroke();
        if (lk.drum) { // Thompson drum
          const [qx, qy] = P(a.x + ca * 0.35 + sa * 0.02, a.y + sa * 0.35 - ca * 0.02, gz); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(qx, qy, ppu * gf * 0.06, 0, 7); ctx.fill();
        }
        if (lk.supp) { // fat suppressor
          const [sx0, sy0] = P(a.x + ca * len * 0.62 + sa * 0.08, a.y + sa * len * 0.62 - ca * 0.08, gz);
          ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = ppu * gf * 0.11; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(g1x, g1y); ctx.stroke();
        }
        if (lk.scope) {
          const [s0x, s0y] = P(a.x + ca * 0.3 + sa * 0.08, a.y + sa * 0.3 - ca * 0.08, gz + 0.05), [s1x, s1y] = P(a.x + ca * 0.55 + sa * 0.08, a.y + sa * 0.55 - ca * 0.08, gz + 0.05);
          ctx.strokeStyle = '#111'; ctx.lineWidth = ppu * gf * 0.06; ctx.beginPath(); ctx.moveTo(s0x, s0y); ctx.lineTo(s1x, s1y); ctx.stroke();
        }
        // hands
        ctx.fillStyle = '#c89a78';
        for (const k of [0.22, lk.pistol ? 0.3 : 0.48]) {
          const [hx, hy] = P(a.x + ca * k + sa * 0.08, a.y + sa * k - ca * 0.08, gz);
          ctx.beginPath(); ctx.arc(hx, hy, ppu * gf * 0.055, 0, 7); ctx.fill();
        }
      } else if (isA) {
        ctx.fillStyle = pal.dark;
        for (const side of [-1, 1]) {
          const [hx, hy, hf] = P(a.x - sa * 0.27 * side + ca * 0.05, a.y + ca * 0.27 * side + sa * 0.05, 0.75);
          ctx.beginPath(); ctx.arc(hx, hy, ppu * hf * 0.07, 0, 7); ctx.fill();
        }
      }
    }
    // head
    const [hx, hy, hf] = P(a.x - ca * 0.02, a.y - sa * 0.02, hz), hs = ppu * hf;
    if (plain) { // fedora / flat cap
      ctx.fillStyle = flash ? '#fff' : pal.rim; ctx.beginPath(); ctx.arc(hx, hy, hs * (isP ? 0.23 : 0.18), 0, 7); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : pal.helm; ctx.beginPath(); ctx.arc(hx - ca * hs * 0.02, hy - sa * hs * 0.02, hs * 0.14, 0, 7); ctx.fill();
      if (isP) { ctx.strokeStyle = '#6b2a22'; ctx.lineWidth = hs * 0.03; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.15, 0, 7); ctx.stroke(); }
    } else if (E && a.type !== 'officer' && a.type !== 'checker') { // stahlhelm: wide flared rim
      ctx.fillStyle = flash ? '#fff' : pal.rim; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.22, 0, 7); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : pal.helm; ctx.beginPath(); ctx.arc(hx + ca * hs * 0.02, hy + sa * hs * 0.02, hs * 0.16, 0, 7); ctx.fill();
    } else if (E) { // officer's peaked cap
      ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(hx + ca * hs * 0.1, hy + sa * hs * 0.1, hs * 0.13, ang - 1.2, ang + 1.2); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : pal.helm; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.17, 0, 7); ctx.fill();
      ctx.strokeStyle = '#a8a8a0'; ctx.lineWidth = hs * 0.02; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.12, 0, 7); ctx.stroke();
      if (a.type === 'checker') { // Feldgendarm's metal gorget on his chest
        const [gx2, gy2] = P(a.x + ca * 0.12, a.y + sa * 0.12, 0.85);
        ctx.strokeStyle = '#d8d8cc'; ctx.lineWidth = hs * 0.05; ctx.beginPath(); ctx.arc(gx2, gy2, hs * 0.1, ang - 1.3, ang + 1.3); ctx.stroke();
      }
    } else if (isA) { // leather flying cap + goggles
      ctx.fillStyle = flash ? '#fff' : pal.helm; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.16, 0, 7); ctx.fill();
      ctx.strokeStyle = '#9aa8ad'; ctx.lineWidth = hs * 0.04; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.13, ang - 0.9, ang + 0.9); ctx.stroke();
    } else { // M1 helmet with netting
      ctx.fillStyle = flash ? '#fff' : pal.rim; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : pal.helm; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.17, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(30,35,15,0.5)'; ctx.lineWidth = hs * 0.02;
      ctx.beginPath(); ctx.moveTo(hx - hs * 0.15, hy); ctx.lineTo(hx + hs * 0.15, hy); ctx.moveTo(hx, hy - hs * 0.15); ctx.lineTo(hx, hy + hs * 0.15); ctx.stroke();
    }
    if (ghost) return;

    // status icons
    const [ix, iy] = P(a.x, a.y, 1.9);
    ctx.textAlign = 'center'; ctx.font = `900 ${Math.round(ppu * 0.42)}px system-ui,sans-serif`;
    if (E && a.alive) {
      if (a.state === 'idle' && a.aware > 0.3) {
        ctx.fillStyle = `rgba(255,220,90,${Math.min(1, a.aware)})`; ctx.fillText('?', ix, iy);
      } else if (a.state === 'alert' && game.t - (a.alertT || -9) < 1.2) {
        ctx.fillStyle = '#ff4a3a'; ctx.fillText('!', ix, iy);
      }
      if (a.hp < a.maxHp) {
        const w = ppu * 0.6, [bx2, by2] = P(a.x, a.y, 1.5);
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx2 - w / 2, by2, w, ppu * 0.07);
        ctx.fillStyle = '#d24a3a'; ctx.fillRect(bx2 - w / 2, by2, w * Math.max(0, a.hp / a.maxHp), ppu * 0.07);
      }
    }
    if (isA && a.state === 'held') {
      const pulse = 0.6 + Math.sin(performance.now() / 200) * 0.4;
      ctx.fillStyle = `rgba(120,210,255,${pulse})`; ctx.fillText('✋', ix, iy);
      if (a.free > 0) {
        const [rx, ry] = P(a.x, a.y, 0.1);
        ctx.strokeStyle = '#8fd6ff'; ctx.lineWidth = 4 * this.dpr; ctx.beginPath();
        ctx.arc(rx, ry, ppu * 0.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, a.free / 0.9)); ctx.stroke();
      }
    }
    if (isA && a.state === 'follow' && a.hp < a.maxHp) {
      const w = ppu * 0.6, [bx2, by2] = P(a.x, a.y, 1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx2 - w / 2, by2, w, ppu * 0.07);
      ctx.fillStyle = '#6fc7ff'; ctx.fillRect(bx2 - w / 2, by2, w * Math.max(0, a.hp / a.maxHp), ppu * 0.07);
    }
  }

  // the engine: boiler, smokebox, chimney, dome and cab drawn over the loco tiles
  drawLoco(t) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, z = 2.35;
    const poly = (pts, z2, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = P(x, y, z2); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    poly([[3.2, 5.3], [12.6, 5.3], [12.6, 9.7], [3.2, 9.7]], z, '#1b1b20');                      // running plate
    poly([[3.6, 6.0], [12.4, 6.0], [12.4, 9.0], [3.6, 9.0]], z + 0.35, '#26262c');               // boiler
    poly([[3.6, 6.9], [12.4, 6.9], [12.4, 8.1], [3.6, 8.1]], z + 0.38, 'rgba(120,120,140,0.22)'); // boiler highlight
    for (const bx of [5.5, 8, 10.5]) poly([[bx, 6.0], [bx + 0.12, 6.0], [bx + 0.12, 9.0], [bx, 9.0]], z + 0.37, '#8a6a2a'); // brass bands
    poly([[3.2, 6.2], [3.7, 6.2], [3.7, 8.8], [3.2, 8.8]], z + 0.3, '#121214');                   // smokebox door
    const circ = (x, y, z2, r, fill) => { const [a, b, f] = P(x, y, z2); ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(a, b, ppu * f * r, 0, 7); ctx.fill(); };
    circ(9.5, 7.5, z + 0.8, 0.42, '#101012'); circ(9.5, 7.5, z + 0.85, 0.26, '#2c2a28');           // chimney (smoke rises here)
    circ(7.2, 7.5, z + 0.6, 0.38, '#3a2e1c'); circ(7.2, 7.5, z + 0.62, 0.25, '#8a6a2a');          // steam dome
    poly([[12.6, 5.2], [16.2, 5.2], [16.2, 9.8], [12.6, 9.8]], z + 0.5, '#3a1f1a');               // cab roof
    poly([[12.6, 5.2], [16.2, 5.2], [16.2, 5.5], [12.6, 5.5]], z + 0.52, '#5a2f26');
    const glow = 0.35 + Math.sin(t * 7) * 0.1; const [fx, fy] = P(13.2, 7.5, z + 0.1);              // firebox glow under the cab
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, ppu * 1.4); g.addColorStop(0, `rgba(255,140,40,${glow})`); g.addColorStop(1, 'rgba(255,100,20,0)');
    ctx.fillStyle = g; ctx.fillRect(fx - ppu * 1.4, fy - ppu * 1.4, ppu * 2.8, ppu * 2.8);
  }

  // the cardboard box. Yes, that one.
  drawBox(a, game, ghost) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, h = 0.62, r = 0.36;
    const moving = Math.hypot(a.vx || 0, a.vy || 0) > 0.3;
    const wob = moving ? Math.sin(a.walk * 2.2) * 0.05 : 0;
    const ang = (a.boxAng !== undefined ? a.boxAng : a.angle); a.boxAng = moving ? a.angle : ang;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = a.x + wob * -sa, cy = a.y + wob * ca;
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => [cx + u * ca - v * sa, cy + u * sa + v * ca]);
    if (!ghost) { // shadow
      const [sx, sy] = P(a.x + 0.1, a.y + 0.1); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(sx, sy, ppu * 0.48, ppu * 0.38, 0, 0, 7); ctx.fill();
    }
    const lo = c.map(([x, y]) => P(x, y, 0)), hi = c.map(([x, y]) => P(x, y, h + (moving ? Math.abs(wob) : 0)));
    // side walls facing the camera
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, A = lo[i], B = lo[j], C = hi[j];
      if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) <= 0) continue;
      this.quad(lo[i], lo[j], hi[j], hi[i]); ctx.fillStyle = i % 2 ? '#8a6a3e' : '#9a7a48'; ctx.fill();
    }
    this.quad(hi[0], hi[1], hi[2], hi[3]); ctx.fillStyle = a.flash > 0 && !ghost ? '#fff' : '#b89460'; ctx.fill();
    // flap seam + tape
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    ctx.strokeStyle = 'rgba(70,50,25,.7)'; ctx.lineWidth = ppu * 0.025;
    ctx.beginPath(); const m1 = mid(hi[0], hi[3]), m2 = mid(hi[1], hi[2]); ctx.moveTo(m1[0], m1[1]); ctx.lineTo(m2[0], m2[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(210,190,140,.85)'; ctx.lineWidth = ppu * 0.09;
    const t1 = mid(hi[0], hi[1]), t2 = mid(hi[3], hi[2]); ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(t2[0], t2[1]); ctx.stroke();
    // stencil
    const [tx, ty, f] = P(cx, cy, h + 0.01);
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang + Math.PI / 2); ctx.fillStyle = 'rgba(60,40,20,.55)';
    ctx.font = `900 ${Math.round(ppu * f * 0.13)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.fillText('RATIONS', 0, -ppu * f * 0.12); ctx.restore();
  }

  // a box prism: only the walls facing the camera, then the lid
  prism(x0, y0, x1, y1, z0, z1, side, side2, top) {
    const ctx = this.ctx, P = this.P;
    const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const lo = c.map(([x, y]) => P(x, y, z0)), hi = c.map(([x, y]) => P(x, y, z1));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, A = lo[i], B = lo[j], C = hi[j];
      if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) <= 0) continue;
      this.quad(lo[i], lo[j], hi[j], hi[i]); ctx.fillStyle = i % 2 ? side2 : side; ctx.fill();
    }
    this.quad(hi[0], hi[1], hi[2], hi[3]); ctx.fillStyle = top; ctx.fill();
    return hi;
  }
  // the Funkabwehr direction-finding van, loop aerial turning while it listens
  drawVan(V, t, game) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu;
    const deaf = game.items.some(i => i.main && i.taken);
    const cab = V.x1 - 1.15, m = 0.08;
    // wheels
    ctx.fillStyle = '#16181a';
    for (const wx of [V.x0 + 0.7, cab - 0.3, V.x1 - 0.5]) for (const wy of [V.y0 + 0.08, V.y1 - 0.08]) { const [x, y, f] = P(wx, wy, 0.22); ctx.beginPath(); ctx.ellipse(x, y, ppu * f * 0.26, ppu * f * 0.14, 0, 0, 7); ctx.fill(); }
    this.prism(V.x0 + m, V.y0 + m, cab, V.y1 - m, 0.25, 1.75, '#454b3e', '#3c4236', '#5a6152');
    const hi = this.prism(cab + 0.04, V.y0 + m + 0.08, V.x1 - m, V.y1 - m - 0.08, 0.25, 1.3, '#4a5042', '#40463a', '#5e6656');
    // windscreen on the cab roof edge
    const [wx0, wy0] = P(V.x1 - m - 0.02, V.y0 + 0.35, 1.28), [wx1, wy1] = P(V.x1 - m - 0.02, V.y1 - 0.35, 1.28);
    ctx.strokeStyle = '#1a2024'; ctx.lineWidth = ppu * 0.12; ctx.beginPath(); ctx.moveTo(wx0, wy0); ctx.lineTo(wx1, wy1); ctx.stroke();
    // rear doors seam + roof hatch
    const [hx, hy, hf] = P((V.x0 + cab) / 2, (V.y0 + V.y1) / 2, 1.76);
    ctx.strokeStyle = 'rgba(30,34,28,.6)'; ctx.lineWidth = ppu * 0.03; ctx.strokeRect(hx - ppu * hf * 0.5, hy - ppu * hf * 0.3, ppu * hf * 1.0, ppu * hf * 0.6);
    // loop aerial on a mast
    const ax = (V.x0 + cab) / 2 - 0.4, ay = (V.y0 + V.y1) / 2;
    const [mx0, my0] = P(ax, ay, 1.76), [mx1, my1, mf] = P(ax, ay, 2.5);
    ctx.strokeStyle = '#25282a'; ctx.lineWidth = Math.max(1.5, ppu * 0.04); ctx.beginPath(); ctx.moveTo(mx0, my0); ctx.lineTo(mx1, my1); ctx.stroke();
    const rot = deaf ? 0.6 : t * 1.7, R = ppu * mf * 0.42;
    ctx.lineWidth = Math.max(2, ppu * 0.055); ctx.strokeStyle = deaf ? '#4a4c48' : '#c9b46a';
    ctx.beginPath(); ctx.ellipse(mx1, my1 - R * 0.6, Math.max(1, R * Math.abs(Math.cos(rot))), R, 0, 0, 7); ctx.stroke();
    if (!deaf && Math.sin(t * 6) > 0.6) { ctx.fillStyle = '#ff6a4a'; ctx.beginPath(); ctx.arc(mx1, my1 - R * 1.6, ppu * mf * 0.05, 0, 7); ctx.fill(); }
    if (deaf && Math.random() < 0.08) game.parts.push({ kind: 'smoke', x: ax, y: ay, z: 1.9, vx: 0.3, vy: -0.1, vz: 0.4, life: 1.2, max: 1.2, size: 0.12, grow: 0.3, shade: 90 });
    void hi;
  }

  drawRadio(r, game, t) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, h = 0.72;
    const [gx, gy] = P(r.x, r.y);
    if (!r.tampered && !r.dead) {
      ctx.strokeStyle = `rgba(143,211,255,${0.3 + Math.sin(t * 4) * 0.18})`; ctx.lineWidth = 2.2 * this.dpr;
      ctx.beginPath(); ctx.ellipse(gx, gy, ppu * 0.62, ppu * 0.46, 0, 0, 7); ctx.stroke();
    }
    // field table
    const x0 = r.x - 0.36, x1 = r.x + 0.36, y0 = r.y - 0.28, y1 = r.y + 0.28;
    this.quad(P(x0, y1), P(x1, y1), P(x1, y1, h), P(x0, y1, h)); ctx.fillStyle = '#4a3a26'; ctx.fill();
    this.quad(P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)); ctx.fillStyle = '#6b5434'; ctx.fill();
    // the set
    const bx0 = r.x - 0.24, bx1 = r.x + 0.2, by0 = r.y - 0.18, by1 = r.y + 0.12, bh = h + 0.28;
    this.quad(P(bx0, by1, h), P(bx1, by1, h), P(bx1, by1, bh), P(bx0, by1, bh)); ctx.fillStyle = r.dead ? '#2a2a26' : '#3c4533'; ctx.fill();
    this.quad(P(bx0, by0, bh), P(bx1, by0, bh), P(bx1, by1, bh), P(bx0, by1, bh)); ctx.fillStyle = r.dead ? '#383832' : '#55604a'; ctx.fill();
    const [fx, fy, ff] = P((bx0 + bx1) / 2, by1, (h + bh) / 2), s = ppu * ff;
    ctx.fillStyle = '#c9c2a8'; ctx.fillRect(fx - s * 0.16, fy - s * 0.06, s * 0.14, s * 0.08);
    ctx.fillStyle = '#1e211a'; ctx.beginPath(); ctx.arc(fx + s * 0.09, fy - s * 0.02, s * 0.045, 0, 7); ctx.fill();
    // tally light: red while live, dark when jammed
    if (!r.dead) { ctx.fillStyle = r.tampered ? '#4a4a40' : Math.sin(t * 5) > 0 ? '#ff4a3a' : '#7a2a22'; ctx.beginPath(); ctx.arc(fx + s * 0.17, fy - s * 0.07, s * 0.03, 0, 7); ctx.fill(); }
    // whip antenna
    const [ax, ay] = P(bx1 - 0.04, by0 + 0.04, bh), [ex, ey] = P(bx1 + 0.08, by0 - 0.06, bh + 1.0 + Math.sin(t * 3) * 0.03);
    ctx.strokeStyle = '#2a2a24'; ctx.lineWidth = Math.max(1, ppu * 0.025); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
    if (r.prog > 0 && !r.tampered) {
      ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 4 * this.dpr;
      ctx.beginPath(); ctx.arc(gx, gy, ppu * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, r.prog)); ctx.stroke();
    }
  }

  // smoke screens: a soft base layer so the cloud reads as solid; particles do the billowing
  drawSmokes(game) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu;
    for (const c of game.smokes || []) {
      if (c.r < 0.2) continue;
      const [x, y] = P(c.x, c.y, 0.6), R = ppu * c.r * 1.15, a = Math.min(1, c.life / 2);
      const g = ctx.createRadialGradient(x, y, R * 0.1, x, y, R);
      g.addColorStop(0, `rgba(196,196,186,${0.82 * a})`); g.addColorStop(0.65, `rgba(186,186,176,${0.6 * a})`); g.addColorStop(1, 'rgba(180,180,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
    }
  }

  drawItem(it, game, t) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, h = it.kind === 'safe' ? 0.9 : 1.2;
    const [gx, gy] = P(it.x, it.y);
    // pulsing marker on the floor
    ctx.strokeStyle = `rgba(255,214,110,${0.35 + Math.sin(t * 4) * 0.2})`; ctx.lineWidth = 2.5 * this.dpr;
    ctx.beginPath(); ctx.ellipse(gx, gy, ppu * 0.6, ppu * 0.45, 0, 0, 7); ctx.stroke();
    if (it.kind === 'van') { // the receiver is inside the van; just the spot by the rear doors
      if (it.prog > 0) { ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 4 * this.dpr; ctx.beginPath(); ctx.arc(gx, gy, ppu * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, it.prog / it.time)); ctx.stroke(); }
      return;
    }
    const x0 = it.x - 0.32, y0 = it.y - 0.3, x1 = it.x + 0.32, y1 = it.y + 0.3;
    const side = it.kind === 'safe' ? '#24362a' : '#4e5258', top = it.kind === 'safe' ? '#35503c' : '#6a6f76';
    this.quad(P(x0, y1), P(x1, y1), P(x1, y1, h), P(x0, y1, h)); ctx.fillStyle = side; ctx.fill();
    this.quad(P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)); ctx.fillStyle = top; ctx.fill();
    const [cx, cy, f] = P(it.x, it.y, h + 0.01), s = ppu * f;
    if (it.kind === 'safe') {
      ctx.fillStyle = '#b8a36a'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.12, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2a2418'; ctx.lineWidth = s * 0.02; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * (game.player.crack === it ? 9 : 0.5)) * s * 0.1, cy + Math.sin(t * (game.player.crack === it ? 9 : 0.5)) * s * 0.1); ctx.stroke();
    } else {
      ctx.strokeStyle = '#3a3e44'; ctx.lineWidth = s * 0.03;
      for (const k of [-0.15, 0.05]) { ctx.beginPath(); ctx.moveTo(cx - s * 0.22, cy + k * s); ctx.lineTo(cx + s * 0.22, cy + k * s); ctx.stroke(); }
    }
    if (it.prog > 0) {
      ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 4 * this.dpr;
      ctx.beginPath(); ctx.arc(gx, gy, ppu * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, it.prog / it.time)); ctx.stroke();
    }
  }

  // the courier waiting on the quay with his bicycle
  drawCourier(e, t) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, x = e.x + 0.2, y = e.y;
    ctx.strokeStyle = '#1e1e1e'; ctx.lineWidth = ppu * 0.04;
    for (const oy of [-0.45, 0.45]) { const [wx, wy, f] = P(x, y + oy, 0.3); ctx.beginPath(); ctx.ellipse(wx, wy, ppu * f * 0.07, ppu * f * 0.3, 0, 0, 7); ctx.stroke(); }
    const [a1, b1] = P(x, y - 0.45, 0.6), [a2, b2] = P(x, y + 0.45, 0.6); ctx.strokeStyle = '#5a1f1a'; ctx.lineWidth = ppu * 0.06; ctx.beginPath(); ctx.moveTo(a1, b1); ctx.lineTo(a2, b2); ctx.stroke();
    const [hx, hy, hf] = P(x - 0.45, y + 0.1, 1.0), hs = ppu * hf;
    ctx.fillStyle = '#3a3a44'; ctx.beginPath(); ctx.arc(hx, hy + hs * 0.1, hs * 0.22, 0, 7); ctx.fill();
    ctx.fillStyle = '#1f1f24'; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.16, 0, 7); ctx.fill(); // beret
    if (Math.sin(t * 2) > 0.6) { ctx.fillStyle = 'rgba(255,200,120,0.9)'; ctx.beginPath(); ctx.arc(hx + hs * 0.2, hy - hs * 0.05, hs * 0.04, 0, 7); ctx.fill(); } // cigarette glow
  }

  drawCiv(a) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, ang = a.angle, ca = Math.cos(ang), sa = Math.sin(ang);
    const COATS = ['#5b4a3d', '#3e4a5a', '#6a5a4a', '#4a3a48', '#5a5a52', '#6e3e32'], HATS = ['#2a2420', '#3a3a3a', null, '#4a2e28', '#2e3440', null];
    const z = a.duck > 0 ? 0.35 : 0.6, [sx, sy, sf] = P(a.x + 0.08, a.y + 0.08);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(sx, sy, ppu * sf * 0.3, ppu * sf * 0.24, 0, 0, 7); ctx.fill();
    const [bx, by, bf] = P(a.x, a.y, z), s = ppu * bf;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
    ctx.fillStyle = COATS[a.look]; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-s * 0.15, -s * 0.26, s * 0.3, s * 0.52, s * 0.12) : ctx.rect(-s * 0.15, -s * 0.26, s * 0.3, s * 0.52); ctx.fill();
    ctx.restore();
    const [hx, hy, hf] = P(a.x - ca * 0.02, a.y - sa * 0.02, z + 0.22), hs = ppu * hf;
    ctx.fillStyle = '#c89a78'; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.13, 0, 7); ctx.fill();
    const hat = HATS[a.look];
    if (hat) { ctx.fillStyle = hat; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.16, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = '#5a3a24'; ctx.beginPath(); ctx.arc(hx - ca * hs * 0.03, hy - sa * hs * 0.03, hs * 0.13, 0, 7); ctx.fill(); }
  }

  drawLandscape(game, cx, cy, ppu, W, H) {
    const ctx = this.ctx, P = this.P, sc = game.scroll || 0, x0 = cx - W / 2 / ppu - 4, x1 = cx + W / 2 / ppu + 4;
    if (game.tunnel && game.tunnel.active > 0) { // brick tunnel walls rushing past
      ctx.fillStyle = '#0d0c0c'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(110,80,60,0.35)'; ctx.lineWidth = 3;
      for (let x = Math.floor(x0); x < x1; x++) { const wx = x + ((sc * 2) % 1); const [a1, b1] = P(wx, -6), [a2, b2] = P(wx, 22); ctx.beginPath(); ctx.moveTo(a1, b1); ctx.lineTo(a2, b2); ctx.stroke(); }
      return;
    }
    ctx.fillStyle = '#1c2a1d'; ctx.fillRect(0, 0, W, H);
    // track bed + sleepers
    for (const yy of [2.55, 11.95]) {
      const [, ya] = P(0, yy), [, yb] = P(0, yy + 0.5);
      ctx.fillStyle = '#2b2a27'; ctx.fillRect(0, ya, W, yb - ya);
      ctx.fillStyle = '#3d3226';
      for (let x = Math.floor(x0); x < x1; x += 0.7) { const wx = x + (sc % 0.7); const [sx2, sy2] = P(wx, yy + 0.05), [ex, ey] = P(wx + 0.25, yy + 0.45); ctx.fillRect(sx2, sy2, ex - sx2, ey - sy2); }
      ctx.strokeStyle = 'rgba(160,160,170,0.5)'; ctx.lineWidth = 2;
      for (const o of [0.12, 0.38]) { const [, ry] = P(0, yy + o); ctx.beginPath(); ctx.moveTo(0, ry); ctx.lineTo(W, ry); ctx.stroke(); }
    }
    // scenery repeating every 48 tiles
    for (const f of this.scenery || []) {
      for (let n = Math.floor((x0 - f.x - sc) / 48); ; n++) {
        const wx = f.x + sc % 48 + n * 48 - 48 * Math.floor(sc / 48) * 0;
        const X = f.x + ((sc % 48) + 48) % 48 + n * 48;
        if (X > x1 + 6) break;
        if (X < x0 - 8) continue;
        if (f.type === 'tree') {
          const [tx, ty] = P(X, f.y);
          ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(tx + ppu * 0.3, ty + ppu * 0.25, ppu * f.s, 0, 7); ctx.fill();
          ctx.fillStyle = f.k < 0.5 ? '#243a22' : '#2c4428'; ctx.beginPath(); ctx.arc(tx, ty, ppu * f.s, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(140,170,110,0.12)'; ctx.beginPath(); ctx.arc(tx - ppu * f.s * 0.3, ty - ppu * f.s * 0.3, ppu * f.s * 0.45, 0, 7); ctx.fill();
        } else if (f.type === 'field') {
          const [fx, fy] = P(X, f.y), [gx, gy] = P(X + f.w, f.y + f.h);
          ctx.fillStyle = 'rgba(70,80,40,0.35)'; ctx.fillRect(fx, fy, gx - fx, gy - fy);
          ctx.strokeStyle = 'rgba(40,45,25,0.4)'; ctx.lineWidth = 2;
          for (let i = 1; i < 5; i++) { const [, ly] = P(0, f.y + f.h * i / 5); ctx.beginPath(); ctx.moveTo(fx, ly); ctx.lineTo(gx, ly); ctx.stroke(); }
        } else {
          const [hx, hy] = P(X, f.y), [hx2, hy2] = P(X + 2, f.y + 1.4);
          ctx.fillStyle = '#3a2e28'; ctx.fillRect(hx, hy, hx2 - hx, hy2 - hy);
          ctx.fillStyle = '#5a3a2e'; ctx.fillRect(hx, hy, hx2 - hx, (hy2 - hy) * 0.5);
          if (f.k < 0.7) { ctx.fillStyle = 'rgba(255,210,120,0.9)'; ctx.fillRect(hx + (hx2 - hx) * 0.3, hy + (hy2 - hy) * 0.62, ppu * 0.25, ppu * 0.2); }
        }
        void wx;
      }
    }
    // telegraph poles + wires along the top
    ctx.strokeStyle = 'rgba(20,20,20,0.6)'; ctx.lineWidth = 1.5;
    { const [, wy] = P(0, 1.6); ctx.beginPath(); ctx.moveTo(0, wy); ctx.lineTo(W, wy); ctx.stroke(); }
    ctx.fillStyle = '#2a2018';
    for (let x = Math.floor(x0 / 9) * 9; x < x1; x += 9) { const [px2, py2] = P(x + (sc % 9), 1.6); ctx.beginPath(); ctx.arc(px2, py2, ppu * 0.12, 0, 7); ctx.fill(); }
  }

  drawDog(a, game) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, ang = a.angle, ca = Math.cos(ang), sa = Math.sin(ang);
    const [sx, sy, sf] = P(a.x + 0.1, a.y + 0.08);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(sx, sy, ppu * sf * 0.42, ppu * sf * 0.22, ang, 0, 7); ctx.fill();
    const moving = Math.hypot(a.vx || 0, a.vy || 0) > 0.2, sw = moving ? Math.sin(a.walk * 3) * 0.1 : 0;
    // legs
    ctx.fillStyle = '#2b2118';
    for (const [fx, side, ph] of [[0.22, 1, 1], [0.22, -1, -1], [-0.2, 1, -1], [-0.2, -1, 1]]) {
      const lx = a.x + ca * (fx + sw * ph) - sa * 0.1 * side, ly = a.y + sa * (fx + sw * ph) + ca * 0.1 * side;
      const [px, py, f] = P(lx, ly, 0.12); ctx.beginPath(); ctx.arc(px, py, ppu * f * 0.05, 0, 7); ctx.fill();
    }
    // tail
    const wag = Math.sin(performance.now() / (a.state === 'alert' ? 60 : 160)) * 0.5;
    const [t0x, t0y] = P(a.x - ca * 0.28, a.y - sa * 0.28, 0.45), [t1x, t1y] = P(a.x - Math.cos(ang + wag) * 0.55, a.y - Math.sin(ang + wag) * 0.55, 0.5);
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = ppu * 0.06; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(t0x, t0y); ctx.lineTo(t1x, t1y); ctx.stroke();
    // body: tan shepherd with a black saddle
    const [bx, by, bf] = P(a.x, a.y, 0.45), s = ppu * bf;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
    ctx.fillStyle = a.flash > 0 ? '#fff' : '#a77a45'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.4, s * 0.19, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.ellipse(-s * 0.06, 0, s * 0.22, s * 0.14, 0, 0, 7); ctx.fill();
    ctx.restore();
    // head, snout, ears
    const [hx, hy, hf] = P(a.x + ca * 0.36, a.y + sa * 0.36, 0.55), hs = ppu * hf;
    ctx.fillStyle = a.flash > 0 ? '#fff' : '#9c7040'; ctx.beginPath(); ctx.arc(hx, hy, hs * 0.15, 0, 7); ctx.fill();
    const [nx, ny] = P(a.x + ca * 0.5, a.y + sa * 0.5, 0.52); ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(nx, ny, hs * 0.06, 0, 7); ctx.fill();
    for (const side of [-1, 1]) {
      const [ex, ey] = P(a.x + ca * 0.3 - sa * 0.09 * side, a.y + sa * 0.3 + ca * 0.09 * side, 0.66);
      ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ca * hs * 0.1, ey - sa * hs * 0.1); ctx.lineTo(ex + sa * hs * 0.06 * side, ey - ca * hs * 0.06 * side); ctx.fill();
    }
    if (a.scared) return;
    const [ix, iy] = P(a.x, a.y, 1.4);
    ctx.textAlign = 'center'; ctx.font = `900 ${Math.round(ppu * 0.42)}px system-ui,sans-serif`;
    if (a.state === 'idle' && a.aware > 0.3) { ctx.fillStyle = `rgba(255,220,90,${Math.min(1, a.aware)})`; ctx.fillText('?', ix, iy); }
    else if (a.state === 'alert' && game.t - (a.alertT || -9) < 1.2) { ctx.fillStyle = '#ff4a3a'; ctx.fillText('!', ix, iy); }
  }

  drawBody(a) {
    const ctx = this.ctx, [x, y, f] = this.P(a.x, a.y, 0.12), s = this.ppu * f;
    const ang = a.deadAngle ?? a.angle;
    if (a.hiddenBody) ctx.globalAlpha = 0.4;
    const col = a.kind === 'player' ? '#5d6838' : a.kind === 'airman' ? '#6e4a2c' : a.type === 'officer' ? '#4d5250' : '#5c6155';
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-s * 0.3, -s * 0.2, s * 0.85, s * 0.45);
    ctx.fillStyle = col; ctx.fillRect(-s * 0.35, -s * 0.18, s * 0.75, s * 0.36);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-s * 0.35, -s * 0.12, s * 0.2, s * 0.1); ctx.fillRect(-s * 0.35, s * 0.03, s * 0.2, s * 0.1);
    ctx.fillStyle = a.kind === 'enemy' ? '#565c52' : '#4c5729'; ctx.beginPath(); ctx.arc(s * 0.5, 0, s * 0.17, 0, 7); ctx.fill();
    if (a.hiddenBody) { // tucked under the hedge: a few leaves and shadow over it
      ctx.globalAlpha = 0.8; ctx.fillStyle = '#2f4a22';
      for (const [u, v, r] of [[-0.2, -0.1, 0.22], [0.15, 0.12, 0.2], [0.42, -0.06, 0.16], [-0.05, 0.16, 0.14]]) { ctx.beginPath(); ctx.arc(u * s, v * s, r * s, 0, 7); ctx.fill(); }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  drawParts(game, high) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu;
    for (const p of game.parts) {
      const isHigh = !!p.high;
      if (isHigh !== high) continue;
      const k = Math.max(0, p.life / p.max);
      const [x, y, f] = P(p.x, p.y, p.z || 0), s = ppu * f * p.size;
      switch (p.kind) {
        case 'smoke':
          ctx.fillStyle = `rgba(${p.shade},${p.shade},${p.shade},${0.45 * k})`; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); break;
        case 'fire':
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = `rgba(255,${Math.round(120 + 100 * k)},40,${0.7 * k})`; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
          ctx.globalCompositeOperation = 'source-over'; break;
        case 'blast':
          ctx.strokeStyle = `rgba(255,200,120,${k * 0.8})`; ctx.lineWidth = ppu * 0.25 * k;
          ctx.beginPath(); ctx.arc(x, y, ppu * p.size * (1 - k * 0.8), 0, 7); ctx.stroke(); break;
        case 'muzzle': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.save(); ctx.translate(x, y); ctx.rotate(p.a);
          ctx.fillStyle = 'rgba(255,230,150,0.95)';
          ctx.beginPath(); ctx.moveTo(0, -s * 0.25); ctx.lineTo(s * 0.9, 0); ctx.lineTo(0, s * 0.25); ctx.lineTo(s * 0.2, 0); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(s * 0.15, 0, s * 0.25, 0, 7); ctx.fill();
          ctx.restore(); ctx.globalCompositeOperation = 'source-over'; break;
        }
        case 'spark':
          ctx.strokeStyle = `rgba(255,220,150,${k})`; ctx.lineWidth = 2 * this.dpr;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * ppu * 0.02, y - p.vy * ppu * 0.02); ctx.stroke(); break;
        case 'casing': ctx.fillStyle = '#d8b050'; ctx.fillRect(x - s, y - s * 0.5, s * 2, s); break;
        case 'clip': ctx.fillStyle = '#8a8a86'; ctx.fillRect(x - s, y - s * 0.4, s * 2, s * 0.8); break;
        case 'debris': ctx.fillStyle = '#3a3128'; ctx.fillRect(x - s, y - s, s * 2, s * 2); break;
        case 'leaf': ctx.fillStyle = '#4f7a34'; ctx.fillRect(x - s, y - s * 0.5, s * 2, s); break;
        case 'blood': ctx.fillStyle = `rgba(110,18,14,${k})`; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); break;
        case 'splash': ctx.fillStyle = `rgba(210,235,245,${k})`; ctx.beginPath(); ctx.arc(x, y, s * 1.4, 0, 7); ctx.fill(); break;
        case 'slash':
          ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 3 * this.dpr;
          ctx.beginPath(); ctx.arc(x, y, ppu * f * 0.7, p.a - 1.1 + (1 - k) * 1.2, p.a + 0.1 + (1 - k) * 1.2); ctx.stroke(); break;
      }
    }
  }

  // ---------------------------------------------------------------- screen overlay
  drawOverlay(game, ui) {
    const ctx = this.ctx, P = this.P, ppu = this.ppu, W = this.W, H = this.H, d = this.dpr, Pl = game.player;
    const [px, py] = P(Pl.x, Pl.y, 0.85);

    // co-op: name tags over team-mates, and an edge arrow when they're off screen
    if (game.players && game.players.length > 1) {
      ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(11 * d)}px system-ui,sans-serif`;
      for (const m of game.players) {
        if (m === Pl || m.hidden) continue;
        const col = TAGS[(m.color || 0) % TAGS.length];
        let [x, y] = P(m.x, m.y, 1.7);
        const off = x < 0 || y < 0 || x > W || y > H;
        if (off) {
          const cx = W / 2, cy = H / 2, ang = Math.atan2(y - cy, x - cx), k = Math.min((W / 2 - 30 * d) / Math.abs(Math.cos(ang) || 1e-3), (H / 2 - 30 * d) / Math.abs(Math.sin(ang) || 1e-3));
          x = cx + Math.cos(ang) * k; y = cy + Math.sin(ang) * k;
          ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(9 * d, 0); ctx.lineTo(-5 * d, -6 * d); ctx.lineTo(-5 * d, 6 * d); ctx.closePath(); ctx.fill(); ctx.restore();
          y -= 12 * d;
        }
        const label = m.alive ? m.name : m.respawnT > 0 ? `${m.name} · ${Math.ceil(m.respawnT)}s` : `${m.name} ✚`;
        ctx.fillStyle = 'rgba(10,12,8,.6)'; const w = ctx.measureText(label).width + 10 * d;
        ctx.fillRect(x - w / 2, y - 11 * d, w, 15 * d);
        ctx.fillStyle = m.alive ? col : '#e0715b'; ctx.fillText(label, x, y);
        if (m.alive && !off) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - 14 * d, y + 6 * d, 28 * d, 3 * d); ctx.fillStyle = col; ctx.fillRect(x - 14 * d, y + 6 * d, 28 * d * Math.max(0, m.hp / m.maxHp), 3 * d); }
      }
    }

    // speech + floating text
    ctx.textAlign = 'center';
    for (const t of game.texts) {
      const [x, y] = P(t.x, t.y, t.z + (t.follow ? 0.6 : 0));
      const a = Math.min(1, t.life / t.max * 3);
      ctx.font = `700 ${Math.round(12 * d)}px system-ui,sans-serif`;
      const w = ctx.measureText(t.text).width + 12 * d;
      if (t.follow) { ctx.fillStyle = `rgba(15,15,12,${0.65 * a})`; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 14 * d, w, 19 * d, 6 * d) : ctx.rect(x - w / 2, y - 14 * d, w, 19 * d); ctx.fill(); }
      ctx.globalAlpha = a; ctx.fillStyle = t.color; ctx.fillText(t.text, x, y); ctx.globalAlpha = 1;
    }

    // aim line + reticle (stretches and turns gold as the shot steadies)
    if (Pl.alive && ui.aiming && !Pl.cook) {
      const GW = game.weapon, ping = !!GW.steady, st = Pl.steady || 0, full = GW.steady >= 1 && st >= 1;
      const ca = Math.cos(Pl.angle), sa = Math.sin(Pl.angle);
      let len = 4 + st * (GW.scope ? 16 : ping ? 9 : 2);
      for (let k = 0.5; k < len; k += 0.25) if (game.level.opaque(Math.floor(Pl.x + ca * k), Math.floor(Pl.y + sa * k))) { len = k; break; }
      const [rx, ry] = P(Pl.x + ca * len, Pl.y + sa * len, 0.85);
      ctx.strokeStyle = full ? 'rgba(255,214,110,0.75)' : `rgba(255,255,230,${0.22 + st * 0.25})`;
      ctx.lineWidth = (full ? 2.5 : 2) * d; ctx.setLineDash(full ? [] : [4 * d, 6 * d]);
      ctx.beginPath(); ctx.moveTo(px + ca * ppu * 0.8, py + sa * ppu * 0.8); ctx.lineTo(rx, ry); ctx.stroke(); ctx.setLineDash([]);
      const hm = game.hitMark > 0;
      ctx.strokeStyle = hm ? '#fff' : full ? '#ffd36e' : 'rgba(255,255,230,0.7)'; ctx.lineWidth = (hm ? 3 : 2) * d;
      const r = (12 - st * 6) * d;
      ctx.beginPath();
      if (hm) { ctx.moveTo(rx - r, ry - r); ctx.lineTo(rx + r, ry + r); ctx.moveTo(rx + r, ry - r); ctx.lineTo(rx - r, ry + r); }
      else { ctx.arc(rx, ry, r, 0, 7); ctx.moveTo(rx - r * 1.6, ry); ctx.lineTo(rx - r * 0.6, ry); ctx.moveTo(rx + r * 0.6, ry); ctx.lineTo(rx + r * 1.6, ry); }
      ctx.stroke();
      if (full) { ctx.fillStyle = '#ffd36e'; ctx.font = `800 ${Math.round(10 * d)}px system-ui,sans-serif`; ctx.fillText('STEADY', rx, ry - r - 6 * d); }
    }
    // grenade cooking: predicted arc, blast radius, fuse ring
    if (Pl.alive && Pl.cook && Pl.cook.target) {
      const left = FUSE - Pl.cook.t, k = left / FUSE;
      const pts = game.predict(Pl.cook.target.x, Pl.cook.target.y, left);
      ctx.fillStyle = 'rgba(255,240,200,0.85)';
      pts.forEach(([x, y, z], i) => { if (i % 2) return; const [sx2, sy2] = P(x, y, z); ctx.beginPath(); ctx.arc(sx2, sy2, 2.2 * d, 0, 7); ctx.fill(); });
      const end = pts[pts.length - 1] || [Pl.cook.target.x, Pl.cook.target.y, 0];
      const [ex, ey] = P(end[0], end[1], 0);
      const blink = left < 1 && Math.sin(performance.now() / 50) > 0;
      ctx.strokeStyle = blink ? 'rgba(255,60,40,0.95)' : 'rgba(255,120,80,0.7)'; ctx.fillStyle = 'rgba(255,90,60,0.12)';
      ctx.lineWidth = 2 * d; ctx.setLineDash([6 * d, 5 * d]);
      ctx.beginPath(); ctx.arc(ex, ey, ppu * 3.2, 0, 7); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      // fuse ring around you
      ctx.strokeStyle = `rgb(255,${Math.round(80 + 170 * k)},${Math.round(60 * k)})`; ctx.lineWidth = 5 * d;
      ctx.beginPath(); ctx.arc(px, py, ppu * 0.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(13 * d)}px system-ui,sans-serif`;
      ctx.fillText(left.toFixed(1), px, py - ppu * 0.95);
    }
    // takedown prompt on the enemy you can reach
    if (game.tdTarget) {
      const e = game.tdTarget, [tx, ty] = P(e.x, e.y, 0.1), pulse = 0.6 + Math.sin(performance.now() / 120) * 0.4;
      ctx.strokeStyle = `rgba(255,255,255,${pulse})`; ctx.lineWidth = 3 * d;
      ctx.beginPath(); ctx.arc(tx, ty, ppu * 0.55, 0, 7); ctx.stroke();
    }
    // incoming-fire indicators
    for (const h of game.hurtDirs) {
      ctx.strokeStyle = `rgba(255,50,30,${Math.min(1, h.life) * 0.85})`; ctx.lineWidth = 6 * d;
      ctx.beginPath(); ctx.arc(px, py, 70 * d, h.a - 0.35, h.a + 0.35); ctx.stroke();
    }
    // reload ring
    if (Pl.reload > 0) {
      const W2 = 18 * d;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3 * d;
      ctx.beginPath(); ctx.arc(px, py - ppu * 0.9, W2 * 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - Pl.reload / 2)); ctx.stroke();
    }

    // objective marker: a faint warm-yellow guide. 'near' (default) shows it only close to the goal,
    // 'always' keeps an edge pointer on, 'off' hides it
    const obj = ui.objective, wmode = ui.waypoint || 'near';
    const objD = obj ? Math.hypot(obj.x - Pl.x, obj.y - Pl.y) : 0;
    if (obj && Pl.alive && wmode !== 'off' && (wmode === 'always' || objD < 13)) {
      const t = performance.now() / 1000, Y = '255,214,110';
      const [ox, oy] = P(obj.x, obj.y, 0.3);
      const m = 40 * d, on = ox > m && ox < W - m && oy > m && oy < H - m;
      const fade = wmode === 'always' ? 1 : Math.min(1, (13 - objD) / 3);
      if (on) {
        const b2 = Math.sin(t * 3) * 3 * d;
        ctx.strokeStyle = `rgba(${Y},${(0.3 + Math.sin(t * 3) * 0.12) * fade})`; ctx.lineWidth = 2 * d;
        ctx.beginPath(); ctx.ellipse(ox, oy + 6 * d, ppu * 0.6, ppu * 0.35, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = `rgba(${Y},${0.5 * fade})`;
        ctx.beginPath(); ctx.moveTo(ox, oy - 14 * d + b2); ctx.lineTo(ox - 7 * d, oy - 24 * d + b2); ctx.lineTo(ox + 7 * d, oy - 24 * d + b2); ctx.closePath(); ctx.fill();
      } else {
        const a2 = Math.atan2(oy - H / 2, ox - W / 2);
        const ex = Math.max(m, Math.min(W - m, W / 2 + Math.cos(a2) * W)), ey = Math.max(m + 75 * d, Math.min(H - m - 20 * d, H / 2 + Math.sin(a2) * H));
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(a2); ctx.fillStyle = `rgba(${Y},${0.5 * fade})`;
        ctx.beginPath(); ctx.moveTo(10 * d, 0); ctx.lineTo(-6 * d, -8 * d); ctx.lineTo(-2 * d, 0); ctx.lineTo(-6 * d, 8 * d); ctx.closePath(); ctx.fill(); ctx.restore();
        ctx.fillStyle = `rgba(${Y},${0.55 * fade})`; ctx.font = `700 ${Math.round(10 * d)}px system-ui,sans-serif`; ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(objD * 2)}m`, ex - Math.cos(a2) * 22 * d, ey - Math.sin(a2) * 22 * d + 4 * d);
      }
    }

    // virtual sticks
    for (const s of Object.values(ui.sticks)) {
      const ox = s.ox * d, oy = s.oy * d, R = ui.R * d;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2 * d;
      ctx.beginPath(); ctx.arc(ox, oy, R, 0, 7); ctx.stroke();
      if (s.side === 'aim') {
        ctx.strokeStyle = 'rgba(255,190,120,0.35)'; ctx.setLineDash([5 * d, 5 * d]);
        ctx.beginPath(); ctx.arc(ox, oy, R * (ui.ring || 0.58), 0, 7); ctx.stroke(); ctx.setLineDash([]);
      }
      let kx = s.x - s.ox, ky = s.y - s.oy; const l = Math.hypot(kx, ky), mx = ui.R;
      if (l > mx) { kx = kx / l * mx; ky = ky / l * mx; }
      ctx.fillStyle = s.side === 'aim' ? 'rgba(255,190,120,0.45)' : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(ox + kx * d, oy + ky * d, R * 0.42, 0, 7); ctx.fill();
    }
  }
}
