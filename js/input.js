// Twin-stick touch controls (floating sticks) + keyboard/mouse fallback for desktop testing.
// Left half = move stick. Right half = aim stick: inside the inner ring you AIM (steadies the shot),
// push past it to FIRE. NADE: hold to cook, drag your thumb to place the throw, release to throw.
export const FIRE_RING = 0.58;

export class Input {
  constructor(el) {
    this.el = el;
    this.move = { x: 0, y: 0 };
    this.aim = { x: 0, y: 0, active: false, fire: false };
    this.sticks = {};            // pointerId -> stick
    this.actions = new Set();    // one-shot presses this frame
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, rdown: false, used: false };
    this.nade = null;            // active grenade drag
    this.R = 58;                 // stick radius in CSS px
    this.ring = FIRE_RING;       // fire ring for the current weapon (semi rifles use a wider one)
    this.trig = { hist: [], armed: true, peak: 0, prevM: 0, prevMouse: false }; // semi-auto trigger state

    el.addEventListener('pointerdown', e => this.down(e));
    window.addEventListener('pointermove', e => this.moveP(e));
    window.addEventListener('pointerup', e => this.up(e));
    window.addEventListener('pointercancel', e => this.up(e));
    el.addEventListener('contextmenu', e => e.preventDefault());

    document.querySelectorAll('[data-act]').forEach(b => {
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (this.editing) return;
        const act = b.dataset.act;
        if (act === 'grenade') {
          this.nade = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' };
          this.actions.add('nadeStart'); b.classList.add('on');
          return;
        }
        this.actions.add(act);
        b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120);
      });
    });

    const KEYACT = { Space: 'roll', KeyQ: 'swap', KeyR: 'reload', Escape: 'pause', KeyP: 'pause', KeyF: 'takedown', KeyE: 'takedown', KeyB: 'gadget', KeyT: 'tamper', KeyC: 'crack', KeyV: 'signal', KeyX: 'take', KeyH: 'drag' };
    window.addEventListener('keydown', e => {
      if (e.repeat) { e.preventDefault(); return; }
      this.keys.add(e.code);
      if (e.code === 'KeyG') { this.nade = { key: true }; this.actions.add('nadeStart'); e.preventDefault(); }
      if (KEYACT[e.code]) { this.actions.add(KEYACT[e.code]); e.preventDefault(); }
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyG' && this.nade && this.nade.key) { this.released = { mouse: true, x: this.mouse.x, y: this.mouse.y }; this.nade = null; this.actions.add('nadeThrow'); }
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = this.mouse.rdown = false; });
  }

  down(e) {
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      this.mouse.used = true;
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.mouse.rdown = true;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      return;
    }
    if (this.editing) return;
    const side = (e.clientX < window.innerWidth * 0.5) !== !!this.mirror ? 'move' : 'aim';
    for (const s of Object.values(this.sticks)) if (s.side === side) return;
    this.sticks[e.pointerId] = { side, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now() };
    this.update();
  }
  moveP(e) {
    if (this.nade && this.nade.id === e.pointerId) { this.nade.x = e.clientX; this.nade.y = e.clientY; }
    if (e.pointerType === 'mouse') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; return; }
    const s = this.sticks[e.pointerId];
    if (!s) return;
    s.x = e.clientX; s.y = e.clientY;
    const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy), max = this.R * 1.25;
    if (d > max) { s.ox = s.x - dx / d * max; s.oy = s.y - dy / d * max; }
    this.update();
  }
  up(e) {
    if (this.nade && this.nade.id === e.pointerId) {
      this.released = this.nade.mouse ? { mouse: true, x: this.mouse.x, y: this.mouse.y } : { dx: this.nade.x - this.nade.ox, dy: this.nade.y - this.nade.oy };
      this.nade = null; this.actions.add('nadeThrow');
      document.querySelector('[data-act="grenade"]')?.classList.remove('on');
    }
    if (e.pointerType === 'mouse') {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.rdown = false;
      return;
    }
    // swipe-to-dive gesture: a quick, decisive swipe on the move side
    const st = this.sticks[e.pointerId];
    if (st && st.side === 'move' && this.swipeDive) {
      const dx = e.clientX - st.sx, dy = e.clientY - st.sy, d = Math.hypot(dx, dy);
      if (performance.now() - st.t0 < 230 && d > 50) { this.actions.add('roll'); this.rollDir = { x: dx / d, y: dy / d }; }
    }
    delete this.sticks[e.pointerId];
    this.update();
  }
  update() {
    this.move.x = this.move.y = 0;
    this.aim.x = this.aim.y = 0; this.aim.active = this.aim.fire = false;
    for (const s of Object.values(this.sticks)) {
      let x = (s.x - s.ox) / this.R, y = (s.y - s.oy) / this.R;
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      if (s.side === 'move') { this.move.x = x; this.move.y = y; }
      else { this.aim.x = x; this.aim.y = y; this.aim.active = l > 0.18; this.aim.fire = l > this.ring; }
    }
  }

  // called once per frame by the game
  poll(playerScreen) {
    let mx = this.move.x, my = this.move.y;
    if (this.keys.size) {
      const k = this.keys;
      const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const ky = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (kx || ky) { const l = Math.hypot(kx, ky); mx = kx / l; my = ky / l; }
    }
    let ax = this.aim.x, ay = this.aim.y, aiming = this.aim.active, firing = this.aim.fire, steadyAim = this.aim.active && !this.aim.fire;
    if (this.mouse.used && !this.aim.active) {
      ax = this.mouse.x - playerScreen.x; ay = this.mouse.y - playerScreen.y;
      aiming = true; firing = this.mouse.down; steadyAim = this.mouse.rdown;
    }
    // grenade drag: vector in CSS px from where the thumb pressed NADE (touch), or the mouse position
    let nade = null;
    if (this.nade) {
      if (this.nade.key || this.nade.mouse) nade = { mouse: true, x: this.mouse.x, y: this.mouse.y };
      else nade = { dx: this.nade.x - this.nade.ox, dy: this.nade.y - this.nade.oy };
    } else if (this.released) { nade = this.released; this.released = null; } // the frame you let go
    // Semi-auto trigger (used by the Garand): one shot per pull. A pull is either pushing the
    // stick out past the fire ring, or a light forward flick (a quick outward push) from wherever
    // you were holding. Rotating at the same distance never fires. Ease back a little to re-arm.
    let fireEdge = false;
    const T = this.trig, now = performance.now();
    if (this.aim.active) {
      const m = Math.min(1, Math.hypot(this.aim.x, this.aim.y)), a = Math.atan2(this.aim.y, this.aim.x);
      T.hist.push({ t: now, m, a });
      while (T.hist.length && now - T.hist[0].t > 160) T.hist.shift();
      let low = T.hist[0];
      for (const h of T.hist) if (h.m < low.m) low = h;
      const turn = Math.abs(Math.atan2(Math.sin(a - low.a), Math.cos(a - low.a)));
      if (T.armed) {
        const crossed = m > this.ring && T.prevM <= this.ring;
        const flick = m - low.m > 0.24 && turn < 0.4 && m > 0.45 && now - (T.lastFire || 0) > 180;
        if (crossed || flick) {
          fireEdge = true; T.armed = false; T.peak = m; T.hist = []; T.lastFire = now;
          // shoot where you were aiming before the flick, not where the thumb slid to
          ax = Math.cos(low.a); ay = Math.sin(low.a);
        }
      } else {
        T.peak = Math.max(T.peak, m);
        if (m < T.peak - 0.12 || m < 0.25) T.armed = true;
      }
      T.prevM = m;
    } else { T.hist = []; T.armed = true; T.prevM = 0; }
    if (this.mouse.used && !this.aim.active) { fireEdge = this.mouse.down && !T.prevMouse; }
    T.prevMouse = this.mouse.down;
    const acts = new Set(this.actions); this.actions.clear();
    const rollDir = acts.has('roll') ? this.rollDir || null : null; this.rollDir = null;
    return { mx, my, ax, ay, aiming, firing, fireEdge, steadyAim, acts, nade, rollDir, touch: !this.mouse.used };
  }
}
