import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTRACTION_ZONE,
  applyRaidResult,
  canShoot,
  collectLoot,
  createBots,
  createLoot,
  createPlayer,
  createProfile,
  createShot,
  movePlayer,
  updateBots,
  updateExtraction,
  updateShots,
} from '../src/fps-engine.js';

test('players and bots start inside the arena', () => {
  const player = createPlayer('local');
  const bots = createBots();
  assert.equal(player.health, 100);
  assert.equal(bots.length, 3);
  for (const actor of [player, ...bots]) {
    assert.ok(Math.abs(actor.x) <= 20);
    assert.ok(Math.abs(actor.z) <= 30);
  }
});

test('movement follows first-person yaw', () => {
  const player = createPlayer('local');
  const startZ = player.z;
  movePlayer(player, { forward: 1, strafe: 0 }, 1);
  assert.ok(player.z < startZ);
});

test('shots respect cooldown and move forward', () => {
  const player = createPlayer('local');
  player.yaw = 0;
  const now = 10;
  assert.equal(canShoot(player, now), true);
  const shot = createShot(player, now, 'shot-1');
  assert.equal(canShoot(player, now + 0.1), false);
  const startZ = shot.z;
  const [moved] = updateShots([shot], 0.5);
  assert.ok(moved.z < startZ);
});

test('loot is collected once', () => {
  const player = createPlayer('local');
  const loot = createLoot();
  const item = loot[0];
  player.x = item.x;
  player.z = item.z;
  assert.equal(collectLoot(player, loot).length, 1);
  assert.equal(item.collected, true);
  assert.equal(player.loot.length, 1);
  assert.equal(collectLoot(player, loot).length, 0);
});

test('extraction requires standing in the zone', () => {
  const player = createPlayer('local');
  player.x = EXTRACTION_ZONE.x;
  player.z = EXTRACTION_ZONE.z;
  assert.equal(updateExtraction(player, 1), false);
  assert.equal(updateExtraction(player, 1), false);
  assert.equal(updateExtraction(player, 1), true);
  player.x = 0;
  player.z = 0;
  assert.equal(updateExtraction(player, 1), false);
  assert.equal(player.extractProgress, 0);
});

test('bots shoot at a nearby target', () => {
  const bots = createBots();
  const target = createPlayer('target');
  target.x = bots[0].x;
  target.z = bots[0].z + 2;
  const shots = [];
  const nextId = updateBots([bots[0]], [target], 10, shots);
  assert.equal(shots.length, 1);
  assert.equal(nextId, 2);
});

test('shots follow vertical aim and expire quickly', () => {
  const player = createPlayer('local');
  player.pitch = Math.PI / 2;
  const shot = createShot(player, 10, 'vertical-shot');
  assert.ok(shot.vy > 0);
  assert.ok(shot.life <= 0.7);
});

test('aiming reduces movement speed', () => {
  const normal = createPlayer('normal');
  const aimed = createPlayer('aimed');
  movePlayer(normal, { forward: 1, strafe: 0 }, 1);
  movePlayer(aimed, { forward: 1, strafe: 0, aiming: true }, 1);
  assert.ok(Math.abs(aimed.z - createPlayer('aimed').z) < Math.abs(normal.z - createPlayer('normal').z));
});

test('bots have distinct visual variants', () => {
  assert.deepEqual(createBots().map((bot) => bot.variant), ['rifle', 'scout', 'heavy']);
});

test('raid results bank loot only after extraction', () => {
  const profile = createProfile();
  const loot = [{ id: 'scrap-1', type: 'scrap', value: 20 }];
  const extracted = applyRaidResult(profile, loot, 'extracted');
  assert.equal(extracted.profile.coins, 20);
  assert.equal(extracted.profile.inventory.scrap, 1);
  assert.equal(extracted.profile.stats.extractions, 1);

  const died = applyRaidResult(profile, loot, 'died');
  assert.equal(died.profile.coins, 0);
  assert.equal(died.result.lostValue, 20);
  assert.equal(died.profile.stats.deaths, 1);
});
