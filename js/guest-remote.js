import { Peer } from '../vendor/guest-libs.min.js';

// Gästemodus (Handy): Abstimmung über das nächste Reisepaket + Effekte.

const hostId = new URLSearchParams(location.search).get('guest');
document.body.className = 'remote';
document.body.innerHTML = `
  <main class="rm">
    <header><h1>Space</h1><p class="rm-status">verbinde …</p></header>
    <section class="rm-now">
      <div class="rm-label">Gerade auf dem Bildschirm</div>
      <div class="rm-stop">–</div>
      <div class="rm-pkg"></div>
    </section>
    <section>
      <div class="rm-label">Wohin als Nächstes? <span class="rm-timer"></span></div>
      <div class="rm-options"></div>
    </section>
    <section>
      <div class="rm-label">Effekte</div>
      <div class="rm-fx">
        <button data-fx="flash">✨ Lichtblitz</button>
        <button data-fx="warp">🚀 Warp-Schub</button>
        <button class="rm-summon" data-summon>👁 Etwas herbeirufen</button>
      </div>
      <div class="rm-fxinfo"></div>
    </section>
    <section>
      <div class="rm-label">Einen Stern nach dir benennen</div>
      <form class="rm-name"><input maxlength="24" placeholder="Dein Name" autocomplete="off"><button>★</button></form>
      <div class="rm-nameinfo"></div>
    </section>
  </main>`;

const $ = (s) => document.querySelector(s);
let conn = null, state = null, retry = 0;

function connect() {
  const peer = new Peer();
  peer.on('open', () => {
    conn = peer.connect(hostId, { reliable: true });
    conn.on('open', () => { retry = 0; $('.rm-status').textContent = '● verbunden'; });
    conn.on('data', (m) => { if (m && m.t === 'state') { state = m; render(); } });
    conn.on('close', lost);
    conn.on('error', lost);
  });
  peer.on('error', lost);
  function lost() {
    $('.rm-status').textContent = 'Verbindung weg – versuche es erneut …';
    try { peer.destroy(); } catch { /* egal */ }
    setTimeout(connect, Math.min(1000 * 2 ** retry++, 10000));
  }
}

function render() {
  $('.rm-stop').textContent = state.stop || '–';
  $('.rm-pkg').textContent = state.pkg || '';
  $('.rm-timer').textContent = `· noch ${state.endsIn} s`;
  const total = Object.values(state.votes).reduce((a, b) => a + b, 0);
  $('.rm-options').innerHTML = state.options.map((o) => {
    const n = state.votes[o.id] || 0;
    const w = total ? Math.round((n / total) * 100) : 0;
    return `<button class="rm-opt${state.mine === o.id ? ' mine' : ''}" data-id="${o.id}">
      <span class="rm-opt-name">${o.name}</span><span class="rm-opt-mode">${o.mode === 'real' ? 'realistisch' : 'fantastisch'}</span>
      <span class="rm-opt-n">${n}</span><span class="rm-opt-bar" style="width:${w}%"></span></button>`;
  }).join('');
  document.querySelectorAll('.rm-opt').forEach((b) => b.addEventListener('click', () => {
    conn?.send({ t: 'vote', id: b.dataset.id });
    if (navigator.vibrate) navigator.vibrate(20);
  }));
  const wait = state.fxIn || 0;
  document.querySelectorAll('.rm-fx button[data-fx]').forEach((b) => { b.disabled = wait > 0; });
  const sb = document.querySelector('.rm-summon');
  if (sb) { sb.disabled = (state.summonIn || 0) > 0; sb.textContent = state.summonIn > 0 ? `👁 noch ${state.summonIn} s` : '👁 Etwas herbeirufen'; }
  $('.rm-fxinfo').textContent = wait > 0 ? `Nächster Effekt in ${wait} s` : '';
}

document.querySelectorAll('.rm-fx button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.summon !== undefined) { conn?.send({ t: 'summon' }); if (navigator.vibrate) navigator.vibrate([80, 60, 200]); return; }
  conn?.send({ t: 'fx', kind: b.dataset.fx });
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
}));

$('.rm-name').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('.rm-name input');
  const name = inp.value.trim();
  if (!name || !conn) return;
  conn.send({ t: 'name', name });
  inp.value = '';
  $('.rm-nameinfo').textContent = 'Schau auf den Bildschirm ✨';
  setTimeout(() => { $('.rm-nameinfo').textContent = ''; }, 8000);
});

if (hostId) connect(); else $('.rm-status').textContent = 'Kein Gastcode gefunden.';
