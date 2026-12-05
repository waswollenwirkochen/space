import { Peer, qrcode } from '../vendor/guest-libs.min.js';

// Gästemodus (Fernseher): Gäste verbinden sich per QR-Code mit dem Handy,
// stimmen über das nächste Reisepaket ab und können Effekte auslösen.
// Verbindung direkt zwischen den Geräten (WebRTC über PeerJS).

const ROUND = 75;      // Sekunden pro Abstimmung
const FX_COOLDOWN = 8; // Sekunden pro Gast

export function createGuestHost({ getOptions, getNow, onWinner, onFx, onName, onSummon, getStatus }) {
  let peer = null;
  const conns = new Map(); // id -> { conn, vote, lastFx }
  let options = [], roundEnd = 0, active = false, timer = 0;
  const el = document.createElement('div');
  el.className = 'guest-card';
  el.innerHTML = `
    <div class="guest-qr"></div>
    <div class="guest-info">
      <div class="guest-title">Mitreisen &amp; abstimmen</div>
      <div class="guest-sub">Handykamera auf den Code richten</div>
      <div class="guest-votes"></div>
      <div class="guest-foot"></div>
    </div>`;
  document.body.appendChild(el);

  function newRound() {
    options = getOptions();
    roundEnd = getNow() + ROUND;
    for (const g of conns.values()) g.vote = null;
  }

  function tally() {
    const t = Object.fromEntries(options.map((o) => [o.id, 0]));
    for (const g of conns.values()) if (g.vote && g.vote in t) t[g.vote]++;
    return t;
  }

  function render() {
    const t = tally();
    const total = Object.values(t).reduce((a, b) => a + b, 0);
    el.querySelector('.guest-votes').innerHTML = options.map((o) => {
      const n = t[o.id];
      const w = total ? Math.round((n / total) * 100) : 0;
      return `<div class="gv"><span class="gv-name">${o.name}</span><span class="gv-n">${n}</span><span class="gv-bar" style="width:${w}%"></span></div>`;
    }).join('');
    const left = Math.max(0, Math.ceil(roundEnd - getNow()));
    el.querySelector('.guest-foot').textContent = `${conns.size} ${conns.size === 1 ? 'Gast' : 'Gäste'} · noch ${left} s`;
  }

  function broadcast() {
    const st = getStatus();
    const msg = {
      t: 'state', stop: st.stop, pkg: st.pkg, options, votes: tally(),
      endsIn: Math.max(0, Math.round(roundEnd - getNow())), guests: conns.size,
    };
    for (const [id, g] of conns) {
      try { g.conn.send({ ...msg, mine: g.vote, fxIn: Math.max(0, Math.ceil(g.lastFx + FX_COOLDOWN - getNow())), summonIn: Math.max(0, Math.ceil((g.lastSummon ?? -99) + 30 - getNow())) }); } catch { /* weg */ }
    }
  }

  function tick() {
    if (!active) return;
    if (getNow() >= roundEnd) {
      const t = tally();
      let best = null, bn = 0;
      for (const o of options) if (t[o.id] > bn) { bn = t[o.id]; best = o; }
      if (best) onWinner(best.id, bn);
      newRound();
    }
    render();
    broadcast();
  }

  function showQr(url) {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    el.querySelector('.guest-qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }

  return {
    get active() { return active; },
    start() {
      return new Promise((resolve, reject) => {
        if (active) return resolve();
        const id = 'space-' + Math.random().toString(36).slice(2, 8);
        peer = new Peer(id);
        peer.on('open', () => {
          const url = `${location.origin}${location.pathname}?guest=${id}`;
          showQr(url);
          el.dataset.url = url;
          active = true;
          el.classList.add('show');
          newRound();
          timer = setInterval(tick, 1000);
          tick();
          resolve(url);
        });
        peer.on('connection', (conn) => {
          conn.on('open', () => { conns.set(conn.peer, { conn, vote: null, lastFx: -99 }); tick(); });
          conn.on('data', (m) => {
            const g = conns.get(conn.peer);
            if (!g || !m) return;
            if (m.t === 'vote' && options.some((o) => o.id === m.id)) g.vote = m.id;
            if (m.t === 'fx' && getNow() - g.lastFx >= FX_COOLDOWN) { g.lastFx = getNow(); onFx(m.kind); }
            if (m.t === 'summon' && getNow() - (g.lastSummon || -99) >= 30 && getNow() - (globalThis.__lastSummon || -99) >= 15) {
              g.lastSummon = getNow(); globalThis.__lastSummon = getNow(); onSummon();
            }
            if (m.t === 'name' && typeof m.name === 'string' && getNow() - (g.lastName || -99) >= 30) {
              const name = m.name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);
              if (name) { g.lastName = getNow(); onName(name); }
            }
            tick();
          });
          conn.on('close', () => { conns.delete(conn.peer); });
          conn.on('error', () => { conns.delete(conn.peer); });
        });
        peer.on('error', (e) => { if (!active) reject(e); });
      });
    },
    stop() {
      active = false;
      clearInterval(timer);
      el.classList.remove('show');
      for (const g of conns.values()) try { g.conn.close(); } catch { /* egal */ }
      conns.clear();
      peer?.destroy();
      peer = null;
    },
    toggleCard() { if (active) el.classList.toggle('show'); },
  };
}
