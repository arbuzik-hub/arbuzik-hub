export const SETTINGS_KEY = 'arena-fps-settings-v1';
export const DEFAULT_SETTINGS = Object.freeze({
  sensitivity: 1,
  gyro: false,
  invertY: false,
  leftHanded: false,
  graphics: 'high',
});

function normalize(settings) {
  const value = settings && typeof settings === 'object' ? settings : {};
  const sensitivity = Number(value.sensitivity);
  return {
    sensitivity: Number.isFinite(sensitivity) ? Math.min(2, Math.max(0.5, sensitivity)) : 1,
    gyro: Boolean(value.gyro),
    invertY: Boolean(value.invertY),
    leftHanded: Boolean(value.leftHanded),
    graphics: ['low', 'medium', 'high'].includes(value.graphics) ? value.graphics : 'high',
  };
}

export function loadSettings(storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    const raw = target?.getItem(SETTINGS_KEY);
    return normalize(raw ? JSON.parse(raw) : {});
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    target?.setItem(SETTINGS_KEY, JSON.stringify(normalize(settings)));
  } catch {
    return;
  }
}
