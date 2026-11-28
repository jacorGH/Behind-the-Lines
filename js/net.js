// Network transport for co-op. Phones use PeerJS (WebRTC data channels, brokered by the free
// PeerJS cloud server); ?net=local swaps in a BroadcastChannel transport so two tabs in one
// browser can play together (handy for testing without a second phone).
const PEER_CDN = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'btl-coop-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const makeCode = () => Array.from({ length: 5 }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');

function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PEER_CDN; s.onload = () => res(); s.onerror = () => rej(new Error('Could not load the networking library — check your connection'));
    document.head.appendChild(s);
  });
}

export class Net {
  constructor(local = false) {
    this.local = local;
    this.role = null; this.code = null; this.id = null;
    this.conns = new Map();            // host: peerId -> { send, meta }
    this.onMessage = () => {}; this.onJoin = () => {}; this.onLeave = () => {}; this.onError = () => {};
  }
  get guests() { return this.conns.size; }

  // ---------------------------------------------------------------- host
  async host() {
    this.role = 'host';
    if (this.local) return this.hostLocal(makeCode());
    await loadPeer();
    for (let tries = 0; tries < 4; tries++) {
      const code = makeCode();
      try { await this.hostPeer(code); return code; }
      catch (e) { if (e.type !== 'unavailable-id') throw e; }
    }
    throw new Error('Could not open a game — try again');
  }
  hostPeer(code) {
    return new Promise((res, rej) => {
      const peer = new window.Peer(PREFIX + code, { debug: 0 });
      let opened = false;
      peer.on('open', id => { opened = true; this.peer = peer; this.code = code; this.id = 'host'; res(code); });
      peer.on('error', e => { if (!opened) { peer.destroy(); rej(e); } else this.onError(e.message || String(e)); });
      peer.on('connection', c => {
        c.on('open', () => { this.conns.set(c.peer, { send: m => c.open && c.send(m), meta: c.metadata || {}, c }); this.onJoin(c.peer, c.metadata || {}); });
        c.on('data', d => this.onMessage(c.peer, d));
        const gone = () => { if (this.conns.delete(c.peer)) this.onLeave(c.peer); };
        c.on('close', gone); c.on('error', gone);
      });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    });
  }
  hostLocal(code) {
    this.code = code; this.id = 'host';
    this.bc = new BroadcastChannel(PREFIX + code);
    this.bc.onmessage = ({ data: m }) => {
      if (m.to !== 'host') return;
      if (m.k === 'hello') {
        this.conns.set(m.from, { send: d => this.bc.postMessage({ to: m.from, from: 'host', k: 'msg', d }), meta: m.meta || {} });
        this.bc.postMessage({ to: m.from, from: 'host', k: 'ack' });
        this.onJoin(m.from, m.meta || {});
      } else if (m.k === 'msg') this.onMessage(m.from, m.d);
      else if (m.k === 'bye') { if (this.conns.delete(m.from)) this.onLeave(m.from); }
    };
    return Promise.resolve(code);
  }
  send(id, msg) { const c = this.conns.get(id); if (c) c.send(msg); }
  broadcast(msg) { for (const c of this.conns.values()) c.send(msg); }

  // ---------------------------------------------------------------- guest
  async join(code, meta) {
    this.role = 'guest'; this.code = code.toUpperCase();
    if (this.local) return this.joinLocal(meta);
    await loadPeer();
    return new Promise((res, rej) => {
      const peer = new window.Peer(undefined, { debug: 0 });
      let done = false;
      const fail = msg => { if (!done) { done = true; rej(new Error(msg)); } else this.onLeave('host'); };
      peer.on('error', e => fail(e.type === 'peer-unavailable' ? 'No game found with that code — it may have ended' : (e.message || 'Connection failed')));
      peer.on('open', id => {
        this.peer = peer; this.id = id;
        const c = peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json', metadata: meta });
        this.hostConn = c;
        c.on('open', () => { done = true; res(id); });
        c.on('data', d => this.onMessage('host', d));
        c.on('close', () => this.onLeave('host'));
        setTimeout(() => fail('Timed out reaching the host'), 15000);
      });
    });
  }
  joinLocal(meta) {
    this.id = 'g' + Math.random().toString(36).slice(2, 8);
    this.bc = new BroadcastChannel(PREFIX + this.code);
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('No game found with that code')), 4000);
      this.bc.onmessage = ({ data: m }) => {
        if (m.to !== this.id) return;
        if (m.k === 'ack') { clearTimeout(t); res(this.id); }
        else if (m.k === 'msg') this.onMessage('host', m.d);
        else if (m.k === 'close') this.onLeave('host');
      };
      this.bc.postMessage({ to: 'host', from: this.id, k: 'hello', meta });
    });
  }
  sendHost(msg) {
    if (this.local) this.bc.postMessage({ to: 'host', from: this.id, k: 'msg', d: msg });
    else if (this.hostConn && this.hostConn.open) this.hostConn.send(msg);
  }

  close() {
    if (this.local && this.bc) {
      if (this.role === 'guest') this.bc.postMessage({ to: 'host', from: this.id, k: 'bye' });
      else for (const id of this.conns.keys()) this.bc.postMessage({ to: id, from: 'host', k: 'close' });
      this.bc.close();
    }
    if (this.peer) this.peer.destroy();
    this.conns.clear();
  }

  inviteUrl() {
    const u = new URL(location.href); u.search = ''; u.hash = '';
    u.searchParams.set('join', this.code); if (this.local) u.searchParams.set('net', 'local');
    return u.toString();
  }
}
