// Level: tile grid, collision, line of sight and a shared flow field (BFS toward the player).

// solid = blocks movement, opaque = blocks sight, cover: 2 = stops bullets, 1 = low cover (partial)
export const TILES = {
  '.': { kind: 'grass' },
  ',': { kind: 'road' },
  ':': { kind: 'cobble' },
  '=': { kind: 'dock' },
  'X': { kind: 'extract', extract: true },
  'f': { kind: 'ford', slow: 0.6 },
  'w': { kind: 'water', solid: true },
  '#': { kind: 'building', solid: true, opaque: true, cover: 2, h: 2.2 },
  'H': { kind: 'hedge', solid: true, opaque: true, cover: 2, h: 1.25 },
  'T': { kind: 'tree', solid: true, opaque: true, cover: 2, h: 2.7 },
  'R': { kind: 'ruin', solid: true, opaque: true, cover: 2, h: 1.35 },
  's': { kind: 'sandbag', solid: true, cover: 1, h: 0.55 },
  'c': { kind: 'crate', solid: true, cover: 1, h: 0.8 },
  'K': { kind: 'rock', solid: true, opaque: true, cover: 2, h: 1.7 },
  'Q': { kind: 'tower', solid: true, opaque: true, cover: 2, h: 3.0 },
  // the night train
  'o': { kind: 'void', solid: true },
  'L': { kind: 'ledge', slow: 0.55 },
  '_': { kind: 'floor' },
  'W': { kind: 'trainwall', solid: true, opaque: true, cover: 2, h: 1.3 },
  'Z': { kind: 'loco', solid: true, opaque: true, cover: 2, h: 2.3 },
  'b': { kind: 'bench', solid: true, cover: 1, h: 0.6 },
  't': { kind: 'table', solid: true, cover: 1, h: 0.75 },
  // cutaway building interiors (no roof drawn)
  'I': { kind: 'iwall', solid: true, opaque: true, cover: 2, h: 1.5 },
  // a parked vehicle, drawn as one piece by the renderer
  'n': { kind: 'van', solid: true, opaque: true, cover: 2, h: 1.7 },
};
// P player, A held airman, F airman already with you, E rifleman, V patrolling rifleman,
// U MP40 trooper, M MG42, O officer, S searchlight tower, B barrel, h/a/g pickups
const SPAWN_CHARS = 'PAFEVUMOSDKCYJBhag%k';   // % = field radio   // Y = main objective (safe), J = bonus objective (files)

export class Level {
  constructor(def) {
    this.def = def;
    const rows = def.map;
    this.h = rows.length;
    this.w = Math.max(...rows.map(r => r.length));
    this.grid = [];
    this.spawns = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        let c = rows[y][x] || '.';
        if (SPAWN_CHARS.includes(c)) {
          this.spawns.push({ c, x: x + 0.5, y: y + 0.5 });
          // spawns stand on whatever is around them (road/cobble/grass)
          const n = (rows[y][x - 1] || '.');
          c = c === 'S' ? 'Q' : ',:=f_L'.includes(n) ? n : SPAWN_CHARS.includes(n) && (rows[y][x + 1] || '.') === '_' ? '_' : (this.def.spawnGround || '.');
        }
        if (!TILES[c]) c = '.';
        this.grid.push(c);
      }
    }
    this.dist = new Int16Array(this.w * this.h);
    this.queue = new Int32Array(this.w * this.h);
    this.flowFrom = -1;
    this.buildings = this.findBuildings();
  }

  ch(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 'T';
    return this.grid[ty * this.w + tx];
  }
  tile(tx, ty) { return TILES[this.ch(tx, ty)]; }
  solid(tx, ty) { return !!this.tile(tx, ty).solid; }
  opaque(tx, ty) { return !!this.tile(tx, ty).opaque; }
  cover(tx, ty) { return this.tile(tx, ty).cover || 0; }
  isExtract(x, y) { return !!this.tile(Math.floor(x), Math.floor(y)).extract; }
  slowAt(x, y) { return this.tile(Math.floor(x), Math.floor(y)).slow || 1; }

  // group '#' tiles into rectangles so they render as single houses with gable roofs
  findBuildings() {
    const seen = new Uint8Array(this.w * this.h), out = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (seen[y * this.w + x] || this.ch(x, y) !== '#') continue;
      let x1 = x; while (this.ch(x1 + 1, y) === '#' && !seen[y * this.w + x1 + 1]) x1++;
      let y1 = y;
      outer: while (true) {
        for (let xx = x; xx <= x1; xx++) if (this.ch(xx, y1 + 1) !== '#') break outer;
        y1++;
      }
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) seen[yy * this.w + xx] = 1;
      const i = out.length;
      out.push({ x0: x, y0: y, x1: x1 + 1, y1: y1 + 1, wall: 2.2, ridge: 3.3,
        roof: (this.def.roofs || ['#8e4b37', '#565d68', '#7d4334', '#6b6f5e'])[i % (this.def.roofs || [0, 0, 0, 0]).length],
        plaster: (this.def.walls || ['#d2c6ab', '#bdb39d', '#c9bca0'])[i % (this.def.walls || [0, 0, 0]).length] });
    }
    return out;
  }

  // Grid traversal line of sight (Amanatides & Woo)
  los(x0, y0, x1, y1) {
    let tx = Math.floor(x0), ty = Math.floor(y0);
    const ex = Math.floor(x1), ey = Math.floor(y1);
    const dx = x1 - x0, dy = y1 - y0;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    let tmx = dx !== 0 ? (dx > 0 ? tx + 1 - x0 : x0 - tx) * tdx : Infinity;
    let tmy = dy !== 0 ? (dy > 0 ? ty + 1 - y0 : y0 - ty) * tdy : Infinity;
    const n = Math.abs(ex - tx) + Math.abs(ey - ty);
    for (let i = 0; i < n; i++) {
      if (tmx < tmy) { tmx += tdx; tx += sx; } else { tmy += tdy; ty += sy; }
      if (tx === ex && ty === ey) return true;
      if (this.opaque(tx, ty)) return false;
    }
    return true;
  }

  // like los, but low cover (sandbags, hedges, crates) also blocks — used to see a crouched
  // player. Cover right next to the viewer doesn't count (they can look over their own sandbags).
  losLow(x0, y0, x1, y1) {
    let tx = Math.floor(x0), ty = Math.floor(y0);
    const ex = Math.floor(x1), ey = Math.floor(y1);
    const dx = x1 - x0, dy = y1 - y0;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    let tmx = dx !== 0 ? (dx > 0 ? tx + 1 - x0 : x0 - tx) * tdx : Infinity;
    let tmy = dy !== 0 ? (dy > 0 ? ty + 1 - y0 : y0 - ty) * tdy : Infinity;
    const n = Math.abs(ex - tx) + Math.abs(ey - ty);
    for (let i = 0; i < n; i++) {
      if (tmx < tmy) { tmx += tdx; tx += sx; } else { tmy += tdy; ty += sy; }
      if (tx === ex && ty === ey) return true;
      if (this.opaque(tx, ty)) return false;
      if (this.cover(tx, ty) >= 1 && Math.hypot(tx + 0.5 - x0, ty + 0.5 - y0) > 1.2) return false;
    }
    return true;
  }

  // can a circle of radius r walk straight from a to b?
  walkClear(x0, y0, x1, y1, r) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 0.01) return true;
    const nx = -dy / len * r, ny = dx / len * r;
    const steps = Math.ceil(len / 0.3);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, px = x0 + dx * t, py = y0 + dy * t;
      if (this.solid(Math.floor(px + nx), Math.floor(py + ny)) ||
          this.solid(Math.floor(px - nx), Math.floor(py - ny))) return false;
    }
    return true;
  }

  // push a circle out of solid tiles
  resolve(e) {
    for (let it = 0; it < 2; it++) {
      const r = e.r;
      const minx = Math.floor(e.x - r), maxx = Math.floor(e.x + r);
      const miny = Math.floor(e.y - r), maxy = Math.floor(e.y + r);
      for (let ty = miny; ty <= maxy; ty++) for (let tx = minx; tx <= maxx; tx++) {
        if (!this.solid(tx, ty)) continue;
        const cx = Math.max(tx, Math.min(e.x, tx + 1));
        const cy = Math.max(ty, Math.min(e.y, ty + 1));
        let dx = e.x - cx, dy = e.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = r - d;
          e.x += dx / d * push; e.y += dy / d * push;
        } else {
          // centre inside the tile: push out along the shortest axis
          const l = e.x - tx, rr = tx + 1 - e.x, t = e.y - ty, b = ty + 1 - e.y;
          const m = Math.min(l, rr, t, b);
          if (m === l) e.x = tx - r; else if (m === rr) e.x = tx + 1 + r;
          else if (m === t) e.y = ty - r; else e.y = ty + 1 + r;
        }
      }
    }
  }

  // BFS distance field from the player's tile; everyone (enemies + rescued airmen) follows it
  updateFlow(px, py) { this.updateFlowMulti([{ x: px, y: py }]); }
  // flow toward the nearest of several players (co-op); one source = the old behaviour
  updateFlowMulti(players) {
    const starts = players.map(p => Math.floor(p.y) * this.w + Math.floor(p.x));
    const key = starts.join(',');
    if (key === this.flowFrom) return;
    this.flowFrom = key;
    const { w, h, dist, queue } = this;
    dist.fill(-1);
    let head = 0, tail = 0;
    for (const st of starts) if (st >= 0 && st < w * h && dist[st] === -1) { dist[st] = 0; queue[tail++] = st; }
    while (head < tail) {
      const i = queue[head++], x = i % w, y = (i / w) | 0, d = dist[i] + 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (dist[j] !== -1 || this.solid(nx, ny)) continue;
        if (dx && dy && (this.solid(x + dx, y) || this.solid(x, y + dy))) continue;
        dist[j] = d; queue[tail++] = j;
      }
    }
  }

  // static distance field from the extraction zone (for airmen running on your signal)
  buildExtractField() {
    const src = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.isExtract(x + 0.5, y + 0.5)) src.push(y * this.w + x);
    this.xdist = this.buildField(src);
  }
  // breadth-first distance field from a set of tile indices
  buildField(src) {
    const { w, h } = this, d = new Int16Array(w * h).fill(-1), q = new Int32Array(w * h);
    let head = 0, tail = 0;
    for (const i of src) if (i >= 0 && i < w * h && d[i] === -1) { d[i] = 0; q[tail++] = i; }
    while (head < tail) {
      const i = q[head++], x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx; if (d[j] !== -1 || this.solid(nx, ny)) continue;
        if (dx && dy && (this.solid(x + dx, y) || this.solid(x, y + dy))) continue;
        d[j] = d[i] + 1; q[tail++] = j;
      }
    }
    return d;
  }
  // cached field toward one point (guards answering fake radio orders)
  fieldTo(x, y) {
    const k = Math.floor(y) * this.w + Math.floor(x);
    this.fields = this.fields || new Map();
    if (!this.fields.has(k)) this.fields.set(k, this.buildField([k]));
    return this.fields.get(k);
  }
  extractDir(x, y) {
    if (!this.xdist) this.buildExtractField();
    return this.fieldDir(this.xdist, x, y);
  }
  fieldDir(field, x, y) {
    const tx = Math.floor(x), ty = Math.floor(y), w = this.w, here = field[ty * w + tx];
    if (here <= 0) return null;
    let best = here, bx = 0, by = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
      const v = field[ny * w + nx]; if (v < 0 || v >= best) continue;
      if (dx && dy && (this.solid(tx + dx, ty) || this.solid(tx, ty + dy))) continue;
      best = v; bx = dx; by = dy;
    }
    if (!bx && !by) return null;
    const gx = tx + bx + 0.5 - x, gy = ty + by + 0.5 - y, l = Math.hypot(gx, gy) || 1;
    return { x: gx / l, y: gy / l };
  }

  // direction (unit vector) to step toward the player, or null
  flowDir(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y), w = this.w;
    const here = this.dist[ty * w + tx];
    if (here <= 0) return null;
    let best = here, bx = 0, by = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
      const d = this.dist[ny * w + nx];
      if (d < 0 || d >= best) continue;
      if (dx && dy && (this.solid(tx + dx, ty) || this.solid(tx, ty + dy))) continue;
      best = d; bx = dx; by = dy;
    }
    if (!bx && !by) return null;
    const gx = tx + bx + 0.5 - x, gy = ty + by + 0.5 - y, l = Math.hypot(gx, gy) || 1;
    return { x: gx / l, y: gy / l };
  }
}
