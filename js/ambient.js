// Eigener Ambient-Klang: langsam schwebende Akkorde, „Weltraumwind“ und Hall.
// Wird erzeugt, nicht abgespielt – keine Audiodateien nötig.

const MOODS = {
  calm: [110.0, 164.81, 220.0, 277.18],     // A-Dur-Fläche
  wonder: [98.0, 146.83, 196.0, 293.66],    // G sus
  dark: [73.42, 110.0, 155.56, 207.65],     // tief, mit Tritonus-Farbe
  bright: [130.81, 196.0, 261.63, 329.63],  // C-Dur, offen
};

export function createAmbient() {
  let ac = null, master, filter, voices = [], noiseGain, lfo, mood = 'calm', on = false;

  function impulse(seconds = 4) {
    const len = ac.sampleRate * seconds;
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  function build() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0;
    const verb = ac.createConvolver(); verb.buffer = impulse(5);
    const wet = ac.createGain(); wet.gain.value = 0.7;
    const dry = ac.createGain(); dry.gain.value = 0.5;
    filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = 0.7;
    filter.connect(dry); filter.connect(verb); verb.connect(wet);
    dry.connect(master); wet.connect(master); master.connect(ac.destination);
    // langsames Atmen des Filters
    lfo = ac.createOscillator(); lfo.frequency.value = 0.04;
    const lfoGain = ac.createGain(); lfoGain.gain.value = 450;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    // vier Stimmen, je zwei leicht verstimmte Oszillatoren
    for (let i = 0; i < 4; i++) {
      const g = ac.createGain(); g.gain.value = 0.0;
      const o1 = ac.createOscillator(), o2 = ac.createOscillator();
      o1.type = 'sine'; o2.type = 'triangle';
      o2.detune.value = 7 + i * 2;
      o1.connect(g); o2.connect(g); g.connect(filter);
      o1.start(); o2.start();
      // jede Stimme schwillt in eigenem Tempo an und ab
      const trem = ac.createOscillator(); trem.frequency.value = 0.03 + i * 0.017;
      const tg = ac.createGain(); tg.gain.value = 0.035;
      trem.connect(tg); tg.connect(g.gain); trem.start();
      voices.push({ o1, o2, g });
    }
    // Rauschen als „Wind“
    const nb = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
    const nd = nb.getChannelData(0);
    let last = 0;
    for (let i = 0; i < nd.length; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; nd[i] = last * 3; }
    const ns = ac.createBufferSource(); ns.buffer = nb; ns.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = 0.6;
    noiseGain = ac.createGain(); noiseGain.gain.value = 0.25;
    ns.connect(bp); bp.connect(noiseGain); noiseGain.connect(filter); ns.start();
    setMood(mood, 0.1);
  }

  function setMood(m, fade = 6) {
    mood = MOODS[m] ? m : 'calm';
    if (!ac) return;
    const t = ac.currentTime;
    MOODS[mood].forEach((f, i) => {
      const v = voices[i];
      v.o1.frequency.setTargetAtTime(f, t, fade / 3);
      v.o2.frequency.setTargetAtTime(f * (i === 0 ? 0.5 : 1), t, fade / 3);
      v.g.gain.setTargetAtTime(0.05, t, fade / 3);
    });
    filter.Q.setTargetAtTime(mood === 'dark' ? 2 : 0.7, t, 2);
    noiseGain.gain.setTargetAtTime(mood === 'dark' ? 0.45 : mood === 'bright' ? 0.12 : 0.25, t, 2);
  }

  return {
    // muss aus einem Klick heraus aufgerufen werden (Browser-Regel)
    enable(volume = 0.5) {
      if (!ac) build();
      ac.resume();
      on = true;
      master.gain.setTargetAtTime(volume * 0.5, ac.currentTime, 2);
    },
    disable() {
      on = false;
      if (ac) master.gain.setTargetAtTime(0, ac.currentTime, 1);
    },
    setVolume(v) { if (ac && on) master.gain.setTargetAtTime(v * 0.5, ac.currentTime, 0.5); },
    duck(d) { if (ac && on) master.gain.setTargetAtTime(d, ac.currentTime, 1.5); },
    setMood,
    get on() { return on; },
  };
}
