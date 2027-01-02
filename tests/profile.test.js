import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfile } from '../src/fps-engine.js';
import { RAID_KEY, clearRaid, loadProfile, loadRaid, saveProfile, saveRaid } from '../src/profile.js';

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

  removeItem(key) {
    this.values.delete(key);
  }
}

test('profile is saved and restored', () => {
  const storage = new MockStorage();
  const profile = createProfile();
  profile.coins = 120;
  profile.inventory.scrap = 3;
  profile.stats.raids = 2;
  saveProfile(profile, storage);
  const restored = loadProfile(storage);
  assert.equal(restored.coins, 120);
  assert.equal(restored.inventory.scrap, 3);
  assert.equal(restored.stats.raids, 2);
});

test('invalid profile data falls back to defaults', () => {
  const storage = new MockStorage();
  storage.setItem('arena-fps-profile-v1', '{broken');
  assert.deepEqual(loadProfile(storage), createProfile());
});

test('profile with a null loadout falls back safely', () => {
  const storage = new MockStorage();
  storage.setItem('arena-fps-profile-v1', JSON.stringify({ loadout: null }));
  assert.deepEqual(loadProfile(storage).loadout, createProfile().loadout);
});

test('old raid format is rejected safely', () => {
  const storage = new MockStorage();
  storage.setItem(RAID_KEY, JSON.stringify({ version: 1, player: {}, loot: [{ type: 'scrap' }] }));
  assert.equal(loadRaid(storage), null);
});

test('active raid can be saved, loaded and cleared', () => {
  const storage = new MockStorage();
  const raid = {
    version: 1,
    player: { id: 'local', x: 1, z: 2, health: 100, loot: [] },
    loot: [],
    timeLeft: 90,
  };
  saveRaid(raid, storage);
  assert.equal(loadRaid(storage).timeLeft, 90);
  clearRaid(storage);
  assert.equal(loadRaid(storage), null);
});
