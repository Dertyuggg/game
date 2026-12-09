const KEY = 'ola-settings';
export const DEFAULT_SETTINGS = {
  graphics: 'low',        // low | medium | high (default LOW for older Macs)
  sensitivity: 1.0,
  showFps: false,
  master: 0.8, music: 0.5, effects: 0.8,
  name: '',
};
export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
