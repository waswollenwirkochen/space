// Unheimliche Geräusche: tiefes Dröhnen, Flüstern, Schreck-Akkord.
// Alles wird erzeugt, es gibt keine Audiodateien.

export function createHorrorAudio() {
  let ac = null, master, verb, drone = [], droneGain, noiseBuf, enabled = false;

  function impulse(seconds) {
    const len = ac.sampleRate * seconds;
    const b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    }
    return b;
  }

  function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.8;
    verb = ac.createConvolver(); verb.buffer = impulse(6);
    const wet = ac.createGain(); wet.gain.value = 0.8;
    verb.connect(wet); wet.connect(master); master.connect(ac.destination);
    // Dröhnen: tiefe, gegeneinander schwebende Töne
    droneGain = ac.createGain(); droneGain.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    droneGain.connect(lp); lp.connect(master); lp.connect(verb);
    for (const f of [36.7, 37.4, 55.0, 77.8]) {
      const o = ac.createOscillator(); o.type = f > 60 ? 'triangle' : 'sawtooth'; o.frequency.value = f;
      const g = ac.createGain(); g.gain.value = f > 60 ? 0.08 : 0.18;
      o.connect(g); g.connect(droneGain); o.start();
      drone.push(o);
    }
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  return {
    get on() { return enabled; },
    // aus einem Klick heraus aufrufen
    enable() { if (!ac) build(); ac.resume(); enabled = true; },
    disable() { enabled = false; if (ac) droneGain.gain.setTargetAtTime(0, ac.currentTime, 0.5); },
    // 0..1: wie nah ist etwas?
    dread(x) {
      if (!ac || !enabled) return;
      droneGain.gain.setTargetAtTime(Math.min(Math.max(x, 0), 1) * 0.55, ac.currentTime, 1.2);
      drone[0].detune.setTargetAtTime(-30 * x, ac.currentTime, 2);
    },
    whisper(strength = 0.5) {
      if (!ac || !enabled) return;
      const t = ac.currentTime;
      for (let k = 0; k < 3; k++) {
        const src = ac.createBufferSource(); src.buffer = noiseBuf;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
        const g = ac.createGain(); g.gain.value = 0;
        const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
        src.connect(bp); bp.connect(g);
        if (pan) { pan.pan.value = Math.random() * 2 - 1; g.connect(pan); pan.connect(verb); pan.connect(master); } else { g.connect(verb); }
        const t0 = t + k * 0.35 + Math.random() * 0.3;
        // silbenartige Formantsprünge
        for (let s = 0; s < 8; s++) bp.frequency.setValueAtTime(600 + Math.random() * 2400, t0 + s * 0.16);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.25 * strength, t0 + 0.2);
        g.gain.linearRampToValueAtTime(0.18 * strength, t0 + 0.9);
        g.gain.linearRampToValueAtTime(0, t0 + 1.4);
        src.start(t0, Math.random() * 1.5, 1.6);
      }
    },
    sting() {
      if (!ac || !enabled) return;
      const t = ac.currentTime;
      const g = ac.createGain(); g.gain.value = 0;
      g.connect(master); g.connect(verb);
      for (const f of [146.8, 155.6, 207.7, 311.1, 466.2]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        o.frequency.exponentialRampToValueAtTime(f * 0.94, t + 1.5);
        o.connect(g); o.start(t); o.stop(t + 2.2);
      }
      const n = ac.createBufferSource(); n.buffer = noiseBuf;
      const ng = ac.createGain(); ng.gain.value = 0.35; n.connect(ng); ng.connect(g); n.start(t, 0, 0.5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
    },
  };
}
