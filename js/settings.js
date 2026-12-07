const KEY = 'space-settings-v1';

export const DEFAULTS = {
  hud: 'auto',      // 'auto' (nur bei Ereignissen) | 'on' | 'off'
  dust: 'subtle',   // 'off' | 'subtle' | 'strong'
  tempo: 'normal',  // 'calm' | 'slow' | 'normal' | 'fast'
  quality: 'auto',  // 'auto' | '1' | '0.75' | '0.5'
  spikes: 'on',     // Beugungsstrahlen heller Sterne
  music: 'subtle',
  cinema: 'off',
  sleep: '0',
  bortle: '8',
  sound: 'off',
  volume: '0.5',
  lapse: '5',       // Zeitraffer im Nachthimmel: Faktor gegenüber Echtzeit
  hints: 'on',      // Hinweise auf Auf- und Untergänge
};

export const TEMPO = { calm: 0.35, slow: 0.6, normal: 1, fast: 1.8 };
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
