// Musikreaktion: Pegel, Bass und Beats aus Mikrofon oder Systemton.

export function createMusic() {
  let ctx = null, analyser = null, data = null, stream = null;
  let avgBass = 0, lastBeat = 0, beatEnv = 0, level = 0, bass = 0;
  const state = { active: false, level: 0, bass: 0, beat: 0, glow: 0, punch: 0, speed: 1, flash: 0 };

  async function connect(kind) {
    disconnect();
    if (kind === 'mic') {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } else {
      // Systemton: Chrome verlangt das Teilen eines Bildschirms/Tabs mit Ton
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stream.getVideoTracks().forEach((t) => t.stop());
      if (!stream.getAudioTracks().length) throw new Error('kein Ton geteilt');
    }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    src.connect(analyser);
    data = new Uint8Array(analyser.frequencyBinCount);
    state.active = true;
    stream.getAudioTracks()[0].addEventListener('ended', disconnect);
  }

  function disconnect() {
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
    ctx = analyser = data = stream = null;
    state.active = false;
  }

  // strength: 0 = aus, 1 = subtil, 2 = stark
  function update(dt, strength, now) {
    if (!state.active || !strength) {
      state.glow = state.punch = state.flash = 0; state.speed = 1; state.beat = 0;
      return state;
    }
    analyser.getByteFrequencyData(data);
    const hz = ctx.sampleRate / analyser.fftSize;
    let b = 0, nb = 0, all = 0;
    for (let i = 1; i < data.length; i++) {
      const f = i * hz;
      const v = data[i] / 255;
      if (f < 150) { b += v; nb++; }
      if (f < 8000) all += v;
    }
    b /= Math.max(nb, 1);
    all /= data.length * 0.4;
    bass += (b - bass) * Math.min(1, dt * 20);
    level += (all - level) * Math.min(1, dt * 4);
    avgBass += (b - avgBass) * Math.min(1, dt * 1.5);
    // Beat: Bass deutlich über dem gleitenden Mittel, mit Sperrzeit
    if (b > avgBass * 1.3 && b > 0.25 && now - lastBeat > 0.28) { lastBeat = now; beatEnv = 1; }
    beatEnv = Math.max(0, beatEnv - dt * 4);
    const s = strength === 2 ? 1 : 0.35;
    state.level = level;
    state.bass = bass;
    state.beat = beatEnv;
    state.glow = (bass * 0.5 + beatEnv * 0.5) * s * 0.9;
    state.punch = strength === 2 ? beatEnv * beatEnv : 0;
    state.flash = strength === 2 ? beatEnv * 0.22 : 0;
    state.speed = 1 + level * (strength === 2 ? 0.9 : 0.35);
    return state;
  }

  return { state, connect, disconnect, update };
}
