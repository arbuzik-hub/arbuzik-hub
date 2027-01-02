export const SHOP_ITEMS = Object.freeze([
  { id: 'rifle', name: 'АВ-15', type: 'weapon', price: 500, sellValue: 300 },
  { id: 'backpack_small', name: 'Лёгкий рюкзак', type: 'backpack', price: 250, sellValue: 150 },
  { id: 'backpack_large', name: 'Тактический рюкзак', type: 'backpack', price: 600, sellValue: 360 },
  { id: 'armor_light', name: 'Лёгкая разгрузка', type: 'armor', price: 300, sellValue: 180 },
  { id: 'armor_heavy', name: 'Бронежилет', type: 'armor', price: 700, sellValue: 420 },
  { id: 'magazine_extended', name: 'Удлинённый магазин', type: 'mod', price: 200, sellValue: 120 },
  { id: 'ammo_box', name: 'Короб патронов ×30', type: 'consumable', price: 100, sellValue: 2, grant: { ammo: 30 } },
  { id: 'medkit', name: 'Аптечка', type: 'consumable', price: 80, sellValue: 20, grant: { medkit: 1 } },
]);

const EQUIPMENT_TYPES = new Set(['weapon', 'backpack', 'armor', 'mod']);

export function normalizeLoadout(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    weapon: source.weapon === 'rifle' ? 'rifle' : 'pistol',
    backpack: ['backpack_small', 'backpack_large'].includes(source.backpack) ? source.backpack : 'none',
    armor: ['armor_light', 'armor_heavy'].includes(source.armor) ? source.armor : 'none',
    mod: source.mod === 'magazine_extended' ? 'magazine_extended' : 'none',
  };
}

export function getShopItem(itemId) {
  return SHOP_ITEMS.find((item) => item.id === itemId);
}

function copyProfile(profile) {
  return {
    ...profile,
    inventory: { ...profile.inventory },
    loadout: normalizeLoadout(profile.loadout),
    stats: { ...profile.stats },
  };
}

function storageFor(item) {
  return item.id === 'ammo_box' ? { key: 'ammo', quantity: 30 } : { key: item.id, quantity: 1 };
}

export function getOwnedQuantity(profile, item) {
  const storage = storageFor(item);
  return Math.floor((profile.inventory[storage.key] || 0) / storage.quantity);
}

export function isItemEquipped(profile, itemId) {
  return Object.values(normalizeLoadout(profile.loadout)).includes(itemId);
}

export function buyItem(profile, itemId) {
  const item = getShopItem(itemId);
  if (!item) {
    return { profile, message: 'Предмет не найден' };
  }
  if (profile.coins < item.price) {
    return { profile, message: 'Недостаточно монет' };
  }
  const next = copyProfile(profile);
  next.coins -= item.price;
  const grant = item.grant || { [item.id]: 1 };
  for (const [key, quantity] of Object.entries(grant)) {
    next.inventory[key] = (next.inventory[key] || 0) + quantity;
  }
  return { profile: next, message: `Куплено: ${item.name}` };
}

export function sellItem(profile, itemId) {
  const item = getShopItem(itemId);
  if (!item) {
    return { profile, message: 'Предмет не найден' };
  }
  if (isItemEquipped(profile, itemId)) {
    return { profile, message: 'Сначала сними предмет с экипировки' };
  }
  const storage = storageFor(item);
  if ((profile.inventory[storage.key] || 0) < storage.quantity) {
    return { profile, message: 'Предмет отсутствует' };
  }
  const next = copyProfile(profile);
  next.inventory[storage.key] -= storage.quantity;
  next.coins += item.sellValue;
  return { profile: next, message: `Продано: ${item.name}` };
}

export function equipItem(profile, itemId) {
  const item = getShopItem(itemId);
  if (!item || !EQUIPMENT_TYPES.has(item.type)) {
    return { profile, message: 'Этот предмет нельзя экипировать' };
  }
  if ((profile.inventory[itemId] || 0) <= 0) {
    return { profile, message: 'Предмет отсутствует' };
  }
  const next = copyProfile(profile);
  const slot = item.type;
  const unequipping = next.loadout[slot] === itemId;
  next.loadout[slot] = unequipping ? (slot === 'weapon' ? 'pistol' : 'none') : itemId;
  return {
    profile: next,
    message: `${unequipping ? 'Снято' : 'Экипировано'}: ${item.name}`,
  };
}

export function applyLoadout(player, profile) {
  const loadout = normalizeLoadout(profile.loadout);
  const inventory = profile.inventory || {};
  player.weapon = loadout.weapon;
  player.backpack = loadout.backpack;
  player.armor = loadout.armor;
  player.mod = loadout.mod;
  player.shotDamage = loadout.weapon === 'rifle' ? 45 : 34;
  player.damageReduction = loadout.armor === 'armor_heavy' ? 0.25 : loadout.armor === 'armor_light' ? 0.1 : 0;
  player.lootCapacity = loadout.backpack === 'backpack_large' ? 16 : loadout.backpack === 'backpack_small' ? 8 : 12;
  player.ammoCapacity = loadout.mod === 'magazine_extended' ? 60 : 30;
  player.ammo = player.ammoCapacity;
  player.reserveAmmo = Math.min(90, Math.max(0, Math.floor(inventory.ammo || 0)));
  player.medkits = Math.min(3, Math.max(0, Math.floor(inventory.medkit || 0)));
  player.reloading = 0;
  return player;
}

export function beginRaid(profile) {
  const next = copyProfile(profile);
  const ammo = Math.min(90, Math.max(0, Math.floor(next.inventory.ammo || 0)));
  const medkits = Math.min(3, Math.max(0, Math.floor(next.inventory.medkit || 0)));
  next.inventory.ammo -= ammo;
  next.inventory.medkit -= medkits;
  return { profile: next, ammo, medkits };
}

export function finishRaid(profile, player, outcome) {
  const next = copyProfile(profile);
  if (outcome === 'extracted') {
    next.inventory.ammo += Math.max(0, Math.floor(player.reserveAmmo || 0));
    next.inventory.medkit += Math.max(0, Math.floor(player.medkits || 0));
  }
  return next;
}
