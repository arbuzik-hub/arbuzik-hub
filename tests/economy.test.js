import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLoadout,
  beginRaid,
  buyItem,
  equipItem,
  finishRaid,
  normalizeLoadout,
  sellItem,
} from '../src/economy.js';
import { createPlayer, createProfile } from '../src/fps-engine.js';

test('shop buys equipment and rejects insufficient funds', () => {
  const profile = createProfile();
  profile.coins = 500;
  const bought = buyItem(profile, 'rifle');
  assert.equal(bought.profile.coins, 0);
  assert.equal(bought.profile.inventory.rifle, 1);
  assert.equal(profile.inventory.rifle, 0);

  const rejected = buyItem(bought.profile, 'armor_heavy');
  assert.equal(rejected.profile, bought.profile);
  assert.equal(rejected.message, 'Недостаточно монет');
});

test('equipped gear changes weapon armor magazine and backpack stats', () => {
  let profile = createProfile();
  profile.coins = 2000;
  for (const itemId of ['rifle', 'armor_heavy', 'backpack_large', 'magazine_extended']) {
    profile = buyItem(profile, itemId).profile;
    profile = equipItem(profile, itemId).profile;
  }
  const player = applyLoadout(createPlayer('local'), profile);
  assert.equal(player.shotDamage, 45);
  assert.equal(player.damageReduction, 0.25);
  assert.equal(player.lootCapacity, 16);
  assert.equal(player.ammoCapacity, 60);
  assert.equal(player.ammo, 60);
});

test('equipped items cannot be sold until unequipped', () => {
  const profile = createProfile();
  profile.coins = 500;
  let next = buyItem(profile, 'rifle').profile;
  next = equipItem(next, 'rifle').profile;
  const blocked = sellItem(next, 'rifle');
  assert.equal(blocked.profile, next);

  next = equipItem(next, 'rifle').profile;
  const sold = sellItem(next, 'rifle');
  assert.equal(sold.profile.inventory.rifle, 0);
  assert.equal(sold.profile.loadout.weapon, 'pistol');
  assert.equal(sold.profile.coins, 300);
});

test('ammo boxes and raid supplies are conserved', () => {
  const profile = createProfile();
  profile.coins = 100;
  const bought = buyItem(profile, 'ammo_box').profile;
  assert.equal(bought.inventory.ammo, 30);
  const sold = sellItem(bought, 'ammo_box');
  assert.equal(sold.profile.inventory.ammo, 0);
  assert.equal(sold.profile.coins, 2);

  const supplied = createProfile();
  supplied.inventory.ammo = 100;
  supplied.inventory.medkit = 5;
  const begun = beginRaid(supplied);
  assert.equal(begun.ammo, 90);
  assert.equal(begun.medkits, 3);
  assert.equal(begun.profile.inventory.ammo, 10);
  assert.equal(begun.profile.inventory.medkit, 2);

  const player = { reserveAmmo: 40, medkits: 1 };
  const extracted = finishRaid(begun.profile, player, 'extracted');
  assert.equal(extracted.inventory.ammo, 50);
  assert.equal(extracted.inventory.medkit, 3);
  const died = finishRaid(begun.profile, player, 'died');
  assert.equal(died.inventory.ammo, 10);
  assert.equal(died.inventory.medkit, 2);
});

test('loadout normalization handles old and malformed saves', () => {
  assert.deepEqual(normalizeLoadout(null), {
    weapon: 'pistol',
    backpack: 'none',
    armor: 'none',
    mod: 'none',
  });
  assert.equal(normalizeLoadout({ weapon: 'rifle', armor: 'armor_light' }).weapon, 'rifle');
});
