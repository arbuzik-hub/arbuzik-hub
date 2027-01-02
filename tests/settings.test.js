import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from '../src/settings.js';

class MockStorage {
  constructor() {
    this.values = new Map();
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }
}

test('settings use defaults when storage is empty', () => {
  assert.deepEqual(loadSettings(new MockStorage()), { ...DEFAULT_SETTINGS });
});

test('settings are saved and normalized', () => {
  const storage = new MockStorage();
  saveSettings({ sensitivity: 4, gyro: true, invertY: true, leftHanded: true, graphics: 'low' }, storage);
  const restored = loadSettings(storage);
  assert.equal(restored.sensitivity, 2);
  assert.equal(restored.gyro, true);
  assert.equal(restored.invertY, true);
  assert.equal(restored.leftHanded, true);
  assert.equal(restored.graphics, 'low');
  assert.ok(storage.getItem(SETTINGS_KEY));
});

test('invalid settings fall back safely', () => {
  const storage = new MockStorage();
  storage.setItem(SETTINGS_KEY, '{broken');
  assert.deepEqual(loadSettings(storage), { ...DEFAULT_SETTINGS });
});
