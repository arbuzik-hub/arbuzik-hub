import { normalizeLoadout } from './economy.js';
import { createProfile } from './fps-engine.js';

export const PROFILE_KEY = 'arena-fps-profile-v1';
export const RAID_KEY = 'arena-fps-raid-v1';

function getStorage(storage) {
  return storage ?? globalThis.localStorage;
}

function readJSON(storage, key) {
  try {
    const target = getStorage(storage);
    if (!target) {
      return null;
    }
    const raw = target.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function numberOrZero(value) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function normalizeProfile(value) {
  const base = createProfile();
  if (!value || typeof value !== 'object') {
    return base;
  }
  return {
    version: 1,
    coins: numberOrZero(value.coins),
    inventory: {
      scrap: numberOrZero(value.inventory?.scrap),
      medkit: numberOrZero(value.inventory?.medkit),
      ammo: numberOrZero(value.inventory?.ammo),
      'weapon-part': numberOrZero(value.inventory?.['weapon-part']),
      electronics: numberOrZero(value.inventory?.electronics),
      pistol: numberOrZero(value.inventory?.pistol) || 1,
      rifle: numberOrZero(value.inventory?.rifle),
      backpack_small: numberOrZero(value.inventory?.backpack_small),
      backpack_large: numberOrZero(value.inventory?.backpack_large),
      armor_light: numberOrZero(value.inventory?.armor_light),
      armor_heavy: numberOrZero(value.inventory?.armor_heavy),
      magazine_extended: numberOrZero(value.inventory?.magazine_extended),
    },
    loadout: normalizeLoadout(value.loadout),
    stats: {
      raids: numberOrZero(value.stats?.raids),
      extractions: numberOrZero(value.stats?.extractions),
      deaths: numberOrZero(value.stats?.deaths),
    },
  };
}

export function loadProfile(storage) {
  return normalizeProfile(readJSON(storage, PROFILE_KEY));
}

export function saveProfile(profile, storage) {
  try {
    getStorage(storage).setItem(PROFILE_KEY, JSON.stringify(normalizeProfile(profile)));
  } catch {
    return;
  }
}

export function saveRaid(raid, storage) {
  try {
    getStorage(storage).setItem(RAID_KEY, JSON.stringify(raid));
  } catch {
    return;
  }
}

export function loadRaid(storage) {
  const raid = readJSON(storage, RAID_KEY);
  if (
    !raid ||
    raid.version !== 1 ||
    !raid.player ||
    !Array.isArray(raid.loot) ||
    raid.loot.some((container) => !container.kind || !Number.isFinite(container.openTime) || !Array.isArray(container.items))
  ) {
    return null;
  }
  return raid;
}

export function clearRaid(storage) {
  try {
    getStorage(storage).removeItem(RAID_KEY);
  } catch {
    return;
  }
}
