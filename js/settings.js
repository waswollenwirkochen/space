const KEY = 'space-settings-v1';

export const DEFAULTS = {
  hud: 'auto',      // 'auto' (nur bei Ereignissen) | 'on' | 'off'
  dust: 'subtle',   // 'off' | 'subtle' | 'strong'
  tempo: 'normal',  // 'slow' | 'normal' | 'fast'
  quality: 'auto',  // 'auto' | '1' | '0.75' | '0.5'
  spikes: 'on',     // Beugungsstrahlen heller Sterne
  music: 'subtle',
  cinema: 'off',
  sleep: '0',
  bortle: '8',
  sound: 'off',
  volume: '0.5',
  skyText: 'Happy Birthday!',
  horror: '0',          // 0 aus, 1 unterschwellig, 2 mittel, 3 deutlich
  horrorSound: 'on',  // 'off' | 'subtle' | 'strong' (wirkt nur mit verbundener Musikquelle)
};

export const TEMPO = { slow: 0.6, normal: 1, fast: 1.8 };
export const DUST = { off: 0, subtle: 0.13, strong: 1 };

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULTS, ...s };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* egal */ }
}
