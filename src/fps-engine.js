import { clamp, circleRectOverlap } from './engine.js';

export const ARENA = Object.freeze({ width: 40, depth: 60 });
export const PLAYER_RADIUS = 0.45;
export const PLAYER_SPEED = 4.2;
export const SHOT_SPEED = 90;
export const SHOT_COOLDOWN = 0.28;
export const SHOT_LIFE = 0.7;
export const RAID_DURATION = 120;
export const EXTRACT_HOLD = 3;
export const EXTRACTION_ZONE = Object.freeze({ x: 16, z: -24, r: 3 });
export const SPAWN_POINTS = Object.freeze([
  { x: -16, z: 26 },
  { x: 16, z: 26 },
  { x: -16, z: -26 },
  { x: 16, z: 26 },
]);
export const BOT_SPAWNS = Object.freeze([
  { x: 0, z: 0 },
  { x: -12, z: -12 },
  { x: 12, z: 12 },
]);
export const OBSTACLES = Object.freeze([
  { x: -14, z: -8, w: 8, d: 1, h: 3, kind: 'wall' },
  { x: 6, z: -8, w: 8, d: 1, h: 3, kind: 'wall' },
  { x: -14, z: 8, w: 1, d: 8, h: 3, kind: 'wall' },
  { x: 13, z: 8, w: 1, d: 8, h: 3, kind: 'wall' },
  { x: -4, z: -2, w: 8, d: 1, h: 3, kind: 'barrier' },
  { x: -4, z: 16, w: 8, d: 1, h: 3, kind: 'barrier' },
  { x: -18, z: -4, w: 3, d: 5, h: 2.5, kind: 'container' },
  { x: 15, z: -4, w: 3, d: 5, h: 2.5, kind: 'container' },
  { x: -8, z: -18, w: 4, d: 2, h: 2, kind: 'crate' },
  { x: 8, z: 22, w: 4, d: 2, h: 2, kind: 'crate' },
  { x: 0, z: 6, w: 6, d: 1, h: 3, kind: 'wall' },
  { x: -10, z: 14, w: 3, d: 3, h: 2, kind: 'crate' },
  { x: 10, z: -14, w: 3, d: 3, h: 2, kind: 'crate' },
]);
export const CONTAINER_TYPES = Object.freeze({
  crate: {
    label: 'Деревянный ящик',
    openTime: 1.2,
    loot: [
      { type: 'scrap', value: 20 },
      { type: 'ammo', value: 25 },
    ],
  },
  medical: {
    label: 'Медицинский контейнер',
    openTime: 1.6,
    loot: [
      { type: 'medkit', value: 35 },
      { type: 'scrap', value: 15 },
    ],
  },
  weapon: {
    label: 'Оружейный кейс',
    openTime: 2.2,
    loot: [
      { type: 'weapon-part', value: 60 },
      { type: 'ammo', value: 30 },
    ],
  },
  tech: {
    label: 'Технический контейнер',
    openTime: 2.5,
    loot: [
      { type: 'electronics', value: 55 },
      { type: 'scrap', value: 20 },
    ],
  },
  military: {
    label: 'Военный ящик',
    openTime: 1.9,
    loot: [
      { type: 'ammo', value: 30 },
      { type: 'medkit', value: 40 },
    ],
  },
});
export const LOOT_SPAWNS = Object.freeze([
  { id: 'crate-1', x: -12, z: -20, kind: 'crate' },
  { id: 'medical-1', x: 12, z: -18, kind: 'medical' },
  { id: 'ammo-1', x: -12, z: 18, kind: 'military' },
  { id: 'weapon-1', x: 12, z: 18, kind: 'weapon' },
  { id: 'tech-1', x: 0, z: -10, kind: 'tech' },
  { id: 'crate-2', x: 0, z: 10, kind: 'crate' },
]);

export function createProfile() {
  return {
    version: 1,
    coins: 0,
    inventory: {
      scrap: 0,
      medkit: 0,
      ammo: 0,
      'weapon-part': 0,
      electronics: 0,
      pistol: 1,
      rifle: 0,
      backpack_small: 0,
      backpack_large: 0,
      armor_light: 0,
      armor_heavy: 0,
      magazine_extended: 0,
    },
    loadout: { weapon: 'pistol', backpack: 'none', armor: 'none', mod: 'none' },
    stats: { raids: 0, extractions: 0, deaths: 0 },
  };
}

export function createPlayer(id = 'local', spawnIndex = 0) {
  const spawn = SPAWN_POINTS[spawnIndex % SPAWN_POINTS.length];
  return {
    id,
    x: spawn.x,
    z: spawn.z,
    yaw: 0,
    pitch: 0,
    health: 100,
    maxHealth: 100,
    ammo: 30,
    ammoCapacity: 30,
    reserveAmmo: 0,
    medkits: 0,
    reloading: 0,
    shotDamage: 34,
    damageReduction: 0,
    lootCapacity: 12,
    weapon: 'pistol',
    backpack: 'none',
    armor: 'none',
    mod: 'none',
    loot: [],
    banked: 0,
    extractProgress: 0,
    lastShot: -Infinity,
    dead: false,
    respawn: 0,
    extractions: 0,
    isBot: false,
  };
}

export function createBots() {
  const variants = ['rifle', 'scout', 'heavy'];
  return BOT_SPAWNS.map((spawn, index) => ({
    ...createPlayer(`bot-${index}`, index),
    x: spawn.x,
    z: spawn.z,
    isBot: true,
    variant: variants[index % variants.length],
    name: `BOT ${index + 1}`,
    ammo: 999,
    ammoCapacity: 999,
    reserveAmmo: 999,
  }));
}

export function createLoot(random = Math.random) {
  const nextRandom = () => Math.min(0.999999, Math.max(0, random()));
  return LOOT_SPAWNS.map((spawn) => {
    const config = CONTAINER_TYPES[spawn.kind];
    const count = 1 + Math.floor(nextRandom() * 2);
    const items = Array.from({ length: count }, (_, index) => {
      const entry = config.loot[Math.floor(nextRandom() * config.loot.length)];
      return { ...entry, id: `${spawn.id}-item-${index}` };
    });
    return {
      ...spawn,
      label: config.label,
      openTime: config.openTime,
      openProgress: 0,
      opened: false,
      items,
    };
  });
}

export function resetPlayer(player, spawnIndex = 0) {
  const preserved = {
    banked: player.banked,
    extractions: player.extractions,
    isBot: player.isBot,
    weapon: player.weapon,
    backpack: player.backpack,
    armor: player.armor,
    mod: player.mod,
    shotDamage: player.shotDamage,
    damageReduction: player.damageReduction,
    lootCapacity: player.lootCapacity,
    ammoCapacity: player.ammoCapacity,
    reserveAmmo: player.reserveAmmo,
    medkits: player.medkits,
  };
  Object.assign(player, createPlayer(player.id, spawnIndex), preserved, { ammo: preserved.ammoCapacity, reloading: 0 });
}

export function movePlayer(player, input, dt) {
  if (player.dead) {
    return;
  }

  let forward = clamp(Number(input.forward) || 0, -1, 1);
  let strafe = clamp(Number(input.strafe) || 0, -1, 1);
  const length = Math.hypot(forward, strafe);
  if (length > 1) {
    forward /= length;
    strafe /= length;
  }

  const forwardX = -Math.sin(player.yaw);
  const forwardZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);
  const aimFactor = input.aiming ? 0.65 : 1;
  const dx = (forwardX * forward + rightX * strafe) * PLAYER_SPEED * dt * aimFactor;
  const dz = (forwardZ * forward + rightZ * strafe) * PLAYER_SPEED * dt * aimFactor;
  const previousX = player.x;
  const previousZ = player.z;

  player.x = clamp(player.x + dx, -ARENA.width / 2 + PLAYER_RADIUS, ARENA.width / 2 - PLAYER_RADIUS);
  player.z = clamp(player.z + dz, -ARENA.depth / 2 + PLAYER_RADIUS, ARENA.depth / 2 - PLAYER_RADIUS);

  const circle = { x: player.x, y: player.z, r: PLAYER_RADIUS };
  const collision = OBSTACLES.some((obstacle) =>
    circleRectOverlap(circle, { x: obstacle.x, y: obstacle.z, w: obstacle.w, h: obstacle.d }),
  );
  if (collision) {
    player.x = previousX;
    player.z = previousZ;
  }
}

export function applyDamage(player, amount) {
  const reduction = clamp(Number(player.damageReduction) || 0, 0, 0.75);
  const damage = Math.max(1, Math.round((Number(amount) || 34) * (1 - reduction)));
  player.health = Math.max(0, player.health - damage);
  return damage;
}

export function reloadPlayer(player) {
  if (!player.dead && player.reloading <= 0 && player.ammo < player.ammoCapacity && player.reserveAmmo > 0) {
    player.reloading = 1.5;
  }
}

export function updatePlayerWeapon(player, dt) {
  if (player.reloading <= 0) {
    return;
  }
  player.reloading = Math.max(0, player.reloading - dt);
  if (player.reloading === 0 && player.reserveAmmo > 0) {
    const needed = player.ammoCapacity - player.ammo;
    const loaded = Math.min(needed, player.reserveAmmo);
    player.ammo += loaded;
    player.reserveAmmo -= loaded;
  }
}

export function useMedkit(player) {
  const maxHealth = player.maxHealth || 100;
  if (player.dead || player.medkits <= 0 || player.health >= maxHealth) {
    return false;
  }
  player.medkits -= 1;
  player.health = Math.min(maxHealth, player.health + 35);
  return true;
}

export function canShoot(player, now) {
  return !player.dead && player.reloading <= 0 && player.ammo > 0 && now - player.lastShot >= SHOT_COOLDOWN;
}

export function createShot(player, now, id) {
  player.lastShot = now;
  player.ammo = Math.max(0, player.ammo - 1);
  if (player.ammo === 0 && player.reserveAmmo > 0) {
    player.reloading = 1.5;
  }
  const pitch = player.pitch || 0;
  const directionX = -Math.sin(player.yaw) * Math.cos(pitch);
  const directionY = Math.sin(pitch);
  const directionZ = -Math.cos(player.yaw) * Math.cos(pitch);
  return {
    id,
    owner: player.id,
    damage: player.shotDamage || 34,
    x: player.x + directionX * 0.6,
    y: 1.4 + directionY * 0.6,
    z: player.z + directionZ * 0.6,
    vx: directionX * SHOT_SPEED,
    vy: directionY * SHOT_SPEED,
    vz: directionZ * SHOT_SPEED,
    life: SHOT_LIFE,
  };
}

export function updateShots(shots, dt) {
  for (const shot of shots) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.z += shot.vz * dt;
    shot.life -= dt;
  }
  return shots.filter(
    (shot) =>
      shot.life > 0 &&
      shot.y >= -2 &&
      shot.y <= 12 &&
      shot.x >= -ARENA.width / 2 - 2 &&
      shot.x <= ARENA.width / 2 + 2 &&
      shot.z >= -ARENA.depth / 2 - 2 &&
      shot.z <= ARENA.depth / 2 + 2,
  );
}

export function shotHitsPlayer(shot, player) {
  return (
    shot.owner !== player.id &&
    !player.dead &&
    Math.hypot(shot.x - player.x, shot.y - 1.0, shot.z - player.z) <= PLAYER_RADIUS + 0.15
  );
}

export function shotHitsObstacle(shot) {
  if (shot.y < 0 || shot.y > 4) {
    return false;
  }
  const circle = { x: shot.x, y: shot.z, r: 0.12 };
  return OBSTACLES.some(
    (obstacle) =>
      shot.y <= obstacle.h &&
      circleRectOverlap(circle, { x: obstacle.x, y: obstacle.z, w: obstacle.w, h: obstacle.d }),
  );
}

export function updateContainerInteraction(player, loot, dt, interacting) {
  if (player.dead) {
    return [];
  }

  let nearest = null;
  let nearestDistance = Infinity;
  for (const container of loot) {
    if (container.opened) {
      continue;
    }
    const distance = Math.hypot(container.x - player.x, container.z - player.z);
    if (distance < nearestDistance) {
      nearest = container;
      nearestDistance = distance;
    }
  }

  if (!nearest || nearestDistance > 1.8 || !interacting) {
    return [];
  }
  if (player.loot.length + nearest.items.length > (player.lootCapacity || Infinity)) {
    return [];
  }

  nearest.openProgress = Math.min(1, nearest.openProgress + dt / nearest.openTime);
  if (nearest.openProgress < 1) {
    return [];
  }

  nearest.opened = true;
  const items = nearest.items.map((item) => ({ ...item }));
  player.loot.push(...items);
  return items;
}

export function isInExtractionZone(player) {
  return Math.hypot(player.x - EXTRACTION_ZONE.x, player.z - EXTRACTION_ZONE.z) <= EXTRACTION_ZONE.r;
}

export function updateExtraction(player, dt) {
  if (player.dead || !isInExtractionZone(player)) {
    player.extractProgress = 0;
    return false;
  }

  player.extractProgress += dt;
  if (player.extractProgress < EXTRACT_HOLD) {
    return false;
  }

  player.extractProgress = 0;
  return true;
}

export function updateBots(bots, targets, now, shots, startId = 1, dt = 0, loot = []) {
  let nextId = startId;
  for (const bot of bots) {
    if (bot.dead) {
      continue;
    }
    if (!bot.ai) {
      bot.ai = { patrolIndex: 0, interacting: false };
    }
    updatePlayerWeapon(bot, dt);

    const target = targets
      .filter((candidate) => !candidate.dead)
      .sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z))[0];
    const targetDistance = target ? Math.hypot(target.x - bot.x, target.z - bot.z) : Infinity;

    if (target && targetDistance <= 14) {
      bot.ai.interacting = false;
      if (now - bot.lastShot >= 1.4 && canShoot(bot, now)) {
        bot.yaw = Math.atan2(-(target.x - bot.x), -(target.z - bot.z));
        shots.push(createShot(bot, now, `${bot.id}-shot-${nextId}`));
        nextId += 1;
      }
      continue;
    }

    const container = loot
      .filter((candidate) => !candidate.opened)
      .sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z))[0];
    const containerDistance = container ? Math.hypot(container.x - bot.x, container.z - bot.z) : Infinity;

    if (container && containerDistance <= 18) {
      bot.ai.interacting = true;
      bot.yaw = Math.atan2(-(container.x - bot.x), -(container.z - bot.z));
      if (containerDistance > 1.4) {
        movePlayer(bot, { forward: 1, strafe: 0, aiming: false }, dt);
      } else {
        updateContainerInteraction(bot, loot, dt, true);
      }
      continue;
    }

    bot.ai.interacting = false;
    const patrol = LOOT_SPAWNS[bot.ai.patrolIndex % LOOT_SPAWNS.length];
    const dx = patrol.x - bot.x;
    const dz = patrol.z - bot.z;
    if (Math.hypot(dx, dz) < 1.2) {
      bot.ai.patrolIndex = (bot.ai.patrolIndex + 1) % LOOT_SPAWNS.length;
    } else {
      bot.yaw = Math.atan2(-dx, -dz);
      movePlayer(bot, { forward: 1, strafe: 0, aiming: false }, dt);
    }
  }
  return nextId;
}

export function applyRaidResult(profile, loot, outcome) {
  const next = {
    ...profile,
    inventory: { ...profile.inventory },
    stats: { ...profile.stats },
  };
  const value = loot.reduce((total, item) => total + item.value, 0);
  const result = { outcome, value, lostValue: 0, items: [] };
  next.stats.raids += 1;

  if (outcome === 'extracted') {
    next.coins += value;
    next.stats.extractions += 1;
    result.items = loot.map((item) => ({ ...item }));
    for (const item of loot) {
      const quantity = item.type === 'ammo' ? 30 : 1;
      next.inventory[item.type] = (next.inventory[item.type] || 0) + quantity;
    }
  } else {
    result.lostValue = value;
    if (outcome === 'died') {
      next.stats.deaths += 1;
    }
  }

  return { profile: next, result };
}
