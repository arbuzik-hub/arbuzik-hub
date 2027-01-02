import * as THREE from '../vendor/three.module.js';
import { clamp } from './engine.js';
import {
  EXTRACT_HOLD,
  RAID_DURATION,
  applyDamage,
  applyRaidResult,
  canShoot,
  updateContainerInteraction,
  createBots,
  createLoot,
  createPlayer,
  createShot,
  movePlayer,
  reloadPlayer,
  shotHitsObstacle,
  shotHitsPlayer,
  updateBots,
  updateExtraction,
  updatePlayerWeapon,
  updateShots,
  useMedkit,
} from './fps-engine.js';
import {
  SHOP_ITEMS,
  applyLoadout,
  beginRaid,
  buyItem,
  equipItem,
  finishRaid,
  getOwnedQuantity,
  getShopItem,
  isItemEquipped,
  sellItem,
} from './economy.js';
import { clearRaid, loadProfile, loadRaid, saveProfile, saveRaid } from './profile.js';
import { buildEnvironment, createDetailedActorMesh, createWeaponRig, updateWeaponRig } from './visuals.js';
import { loadSettings, saveSettings } from './settings.js';

const canvas = document.querySelector('#game-canvas');
const menu = document.querySelector('#menu');
const resultPanel = document.querySelector('#result');
const hud = document.querySelector('#hud');
const touchControls = document.querySelector('#touch-controls');
const offlineButton = document.querySelector('#offline-button');
const continueButton = document.querySelector('#continue-button');
const onlineButton = document.querySelector('#online-button');
const againButton = document.querySelector('#again-button');
const menuButton = document.querySelector('#menu-button');
const leaveButton = document.querySelector('#leave-button');
const roomInput = document.querySelector('#room-input');
const serverInput = document.querySelector('#server-input');
const connectionStatus = document.querySelector('#connection-status');
const onlineStatus = document.querySelector('#online-status');
const healthValue = document.querySelector('#health-value');
const timerValue = document.querySelector('#timer-value');
const lootValue = document.querySelector('#loot-value');
const ammoValue = document.querySelector('#ammo-value');
const medkitValue = document.querySelector('#medkit-value');
const extractionBar = document.querySelector('#extraction-bar');
const extractionProgress = document.querySelector('#extraction-progress');
const profileCoins = document.querySelector('#profile-coins');
const profileRaids = document.querySelector('#profile-raids');
const profileExtractions = document.querySelector('#profile-extractions');
const profileDeaths = document.querySelector('#profile-deaths');
const inventoryValue = document.querySelector('#inventory-value');
const loadoutValue = document.querySelector('#loadout-value');
const shopList = document.querySelector('#shop-list');
const shopStatus = document.querySelector('#shop-status');
const resultKicker = document.querySelector('#result-kicker');
const resultTitle = document.querySelector('#result-title');
const resultText = document.querySelector('#result-text');
const movePad = document.querySelector('#move-pad');
const moveStick = document.querySelector('#move-stick');
const fireButton = document.querySelector('#fire-button');
const aimButton = document.querySelector('#aim-button');
const scopeOverlay = document.querySelector('#scope-overlay');
const crosshair = document.querySelector('#crosshair');
const sensitivityInput = document.querySelector('#sensitivity-input');
const gyroInput = document.querySelector('#gyro-input');
const invertYInput = document.querySelector('#invert-y-input');
const leftHandedInput = document.querySelector('#left-handed-input');
const graphicsInput = document.querySelector('#graphics-input');
const gyroStatus = document.querySelector('#gyro-status');
const containerBar = document.querySelector('#container-bar');
const containerProgress = document.querySelector('#container-progress');
const containerLabel = document.querySelector('#container-label');
const lootButton = document.querySelector('#loot-button');
const reloadButton = document.querySelector('#reload-button');
const medkitButton = document.querySelector('#medkit-button');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
camera.rotation.order = 'YXZ';
scene.add(camera);
buildEnvironment(scene, renderer);
const weaponRig = createWeaponRig(camera);

const lootGroup = new THREE.Group();
const actorGroup = new THREE.Group();
const shotGroup = new THREE.Group();
const impactGroup = new THREE.Group();
scene.add(lootGroup, actorGroup, shotGroup, impactGroup);
const impacts = [];
const lootMeshes = new Map();
const actorMeshes = new Map();
const shotMeshes = new Map();

const state = {
  mode: 'menu',
  profile: loadProfile(),
  settings: loadSettings(),
  player: createPlayer('local'),
  bots: createBots(),
  loot: createLoot(),
  shots: [],
  timeLeft: RAID_DURATION,
  keys: new Set(),
  touchMove: { forward: 0, strafe: 0 },
  yaw: 0,
  pitch: 0,
  aiming: false,
  shooting: false,
  interacting: false,
  reloadRequested: false,
  savedRaid: loadRaid(),
  online: { socket: null, room: 'demo', id: null, data: null, lastSend: 0 },
  lastFrame: 0,
  lastSave: 0,
  nextBotShotId: 1,
  nextPlayerShotId: 1,
};

function defaultServerUrl() {
  if (window.location.protocol === 'file:') {
    return 'ws://127.0.0.1:8080/ws';
  }
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}/ws`;
}

serverInput.value = defaultServerUrl();

function itemName(itemId) {
  if (itemId === 'pistol') {
    return 'Пистолет (стартовый)';
  }
  if (itemId === 'none') {
    return '—';
  }
  return getShopItem(itemId)?.name || itemId;
}

function renderLobby() {
  const loadout = state.profile.loadout;
  loadoutValue.textContent = `Оружие: ${itemName(loadout.weapon)} · Рюкзак: ${itemName(loadout.backpack)} · Броня: ${itemName(loadout.armor)} · Магазин: ${itemName(loadout.mod)}`;
  shopList.replaceChildren();

  for (const item of SHOP_ITEMS) {
    const owned = getOwnedQuantity(state.profile, item);
    const equipped = isItemEquipped(state.profile, item.id);
    const row = document.createElement('div');
    row.className = 'shop-item';
    const info = document.createElement('div');
    info.className = 'shop-item-info';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const meta = document.createElement('span');
    meta.textContent = `${item.price} монет · своих: ${owned} · продажа: ${item.sellValue}`;
    info.append(name, meta);

    const actions = document.createElement('div');
    actions.className = 'shop-item-actions';
    const buyButton = document.createElement('button');
    buyButton.type = 'button';
    buyButton.className = 'shop-button';
    buyButton.dataset.action = 'buy';
    buyButton.dataset.item = item.id;
    buyButton.textContent = 'Купить';
    buyButton.disabled = state.profile.coins < item.price;

    const sellButton = document.createElement('button');
    sellButton.type = 'button';
    sellButton.className = 'shop-button sell';
    sellButton.dataset.action = 'sell';
    sellButton.dataset.item = item.id;
    sellButton.textContent = 'Продать';
    sellButton.disabled = owned <= 0 || equipped;

    actions.append(buyButton, sellButton);
    if (item.type !== 'consumable') {
      const equipButton = document.createElement('button');
      equipButton.type = 'button';
      equipButton.className = 'shop-button';
      equipButton.dataset.action = 'equip';
      equipButton.dataset.item = item.id;
      equipButton.textContent = equipped ? 'Снять' : 'Экипировать';
      equipButton.disabled = owned <= 0;
      actions.append(equipButton);
    }
    row.append(info, actions);
    shopList.append(row);
  }
}

function updateMenu() {
  profileCoins.textContent = String(state.profile.coins);
  profileRaids.textContent = String(state.profile.stats.raids);
  profileExtractions.textContent = String(state.profile.stats.extractions);
  profileDeaths.textContent = String(state.profile.stats.deaths);
  const items = Object.values(state.profile.inventory).reduce((total, value) => total + value, 0);
  inventoryValue.textContent = `Инвентарь: ${items} единиц`;
  continueButton.hidden = !state.savedRaid;
  renderLobby();
}

let gyroBaseline = null;

function applyGraphicsQuality() {
  const ratio = state.settings.graphics === 'low' ? 1 : state.settings.graphics === 'medium' ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratio));
  renderer.shadowMap.enabled = state.settings.graphics !== 'low';
  resize();
}

function applySettings() {
  sensitivityInput.value = String(state.settings.sensitivity);
  gyroInput.checked = state.settings.gyro;
  invertYInput.checked = state.settings.invertY;
  leftHandedInput.checked = state.settings.leftHanded;
  graphicsInput.value = state.settings.graphics;
  document.body.classList.toggle('left-handed', state.settings.leftHanded);
  applyGraphicsQuality();
}

function updateSetting(key, value) {
  state.settings = { ...state.settings, [key]: value };
  saveSettings(state.settings);
  applySettings();
}

function handleGyro(event) {
  if (!state.settings.gyro || state.mode === 'menu') {
    return;
  }
  const alpha = event.alpha || 0;
  const beta = event.beta || 0;
  if (!gyroBaseline) {
    gyroBaseline = { alpha, beta };
    return;
  }
  const deltaAlpha = ((alpha - gyroBaseline.alpha + 540) % 360) - 180;
  const deltaBeta = beta - gyroBaseline.beta;
  gyroBaseline = { alpha, beta };
  const sensitivity = (state.aiming ? 0.0025 : 0.005) * state.settings.sensitivity;
  const invert = state.settings.invertY ? -1 : 1;
  state.yaw -= deltaAlpha * 0.008 * sensitivity;
  state.pitch = clamp(state.pitch - deltaBeta * 0.008 * sensitivity * invert, -1.2, 1.2);
}

async function enableGyro() {
  if (!('DeviceOrientationEvent' in window)) {
    state.settings.gyro = false;
    saveSettings(state.settings);
    gyroInput.checked = false;
    gyroStatus.textContent = 'Гироскоп не поддерживается';
    return;
  }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== 'granted') {
        throw new Error('Permission denied');
      }
    }
    window.removeEventListener('deviceorientation', handleGyro);
    window.addEventListener('deviceorientation', handleGyro);
    gyroBaseline = null;
    state.settings.gyro = true;
    saveSettings(state.settings);
    gyroInput.checked = true;
    gyroStatus.textContent = 'Гироскоп включён';
  } catch {
    state.settings.gyro = false;
    saveSettings(state.settings);
    gyroInput.checked = false;
    gyroStatus.textContent = 'Не удалось включить гироскоп';
  }
}

function disableGyro() {
  window.removeEventListener('deviceorientation', handleGyro);
  gyroBaseline = null;
  state.settings.gyro = false;
  saveSettings(state.settings);
  gyroInput.checked = false;
  gyroStatus.textContent = 'Гироскоп выключен';
}

function updateAimUI() {
  const inGame = ['offline', 'online'].includes(state.mode);
  scopeOverlay.hidden = !inGame || !state.aiming;
  crosshair.hidden = !inGame || state.aiming;
  if (!inGame) {
    containerBar.hidden = true;
  }
  aimButton.classList.toggle('active', state.aiming);
  aimButton.textContent = state.aiming ? 'Прицел вкл.' : 'Прицел';
  camera.fov = state.aiming ? 45 : 75;
  camera.updateProjectionMatrix();
}

function toggleAim() {
  if (!['offline', 'online'].includes(state.mode)) {
    return;
  }
  state.aiming = !state.aiming;
  updateAimUI();
}

function requestReload() {
  if (state.mode === 'offline') {
    reloadPlayer(state.player);
  } else if (state.mode === 'online') {
    state.reloadRequested = true;
  }
}

function requestMedkit() {
  if (state.mode === 'offline') {
    useMedkit(state.player);
  } else if (
    state.mode === 'online' &&
    state.online.socket &&
    state.online.socket.readyState === WebSocket.OPEN
  ) {
    state.online.socket.send(JSON.stringify({ type: 'medkit' }));
  }
}

function showGameUI() {
  menu.hidden = true;
  resultPanel.hidden = true;
  hud.hidden = false;
  touchControls.hidden = false;
  updateAimUI();
}

function showMenu() {
  state.mode = 'menu';
  state.aiming = false;
  state.interacting = false;
  state.shooting = false;
  state.reloadRequested = false;
  menu.hidden = false;
  resultPanel.hidden = true;
  hud.hidden = true;
  touchControls.hidden = true;
  updateAimUI();
  updateMenu();
}

function rebuildLootMeshes() {
  for (const mesh of lootMeshes.values()) {
    lootGroup.remove(mesh);
  }
  lootMeshes.clear();
  const colors = { crate: 0x92400e, medical: 0xf472b6, weapon: 0xa78bfa, tech: 0x22d3ee, military: 0x64748b };
  for (const item of state.loot) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, 0.65),
      new THREE.MeshStandardMaterial({ color: colors[item.kind] || 0x22d3ee }),
    );
    mesh.position.set(item.x, 0.45, item.z);
    lootGroup.add(mesh);
    lootMeshes.set(item.id, mesh);
  }
}

function syncActors(actors, localId, now) {
  const seen = new Set();
  for (const actor of actors) {
    if (actor.id === localId || actor.dead) {
      continue;
    }
    seen.add(actor.id);
    let mesh = actorMeshes.get(actor.id);
    if (!mesh) {
      mesh = createDetailedActorMesh(actor);
      actorMeshes.set(actor.id, mesh);
      actorGroup.add(mesh);
    }
    mesh.position.set(actor.x, 0, actor.z);
    mesh.rotation.y = actor.yaw;
    const healthFill = mesh.userData.healthFill;
    if (healthFill) {
      const ratio = clamp(actor.health / (actor.maxHealth || 100), 0, 1);
      healthFill.scale.x = ratio;
      healthFill.position.x = -(1 - ratio) * 0.5;
      healthFill.material.color.setHex(ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444);
    }
    const previous = mesh.userData.lastPosition;
    const moved = previous ? Math.hypot(actor.x - previous.x, actor.z - previous.z) : 0;
    mesh.userData.lastPosition = { x: actor.x, z: actor.z };
    const moveAmount = Math.min(1, moved * 20);
    const phase = mesh.userData.phase || 0;
    mesh.position.y = Math.sin(now * 10 + phase) * 0.025 * moveAmount;
    for (const [index, leg] of (mesh.userData.legs || []).entries()) {
      leg.rotation.x = Math.sin(now * 10 + phase + index * Math.PI) * 0.35 * moveAmount;
    }
  }
  for (const [id, mesh] of actorMeshes) {
    if (!seen.has(id)) {
      actorGroup.remove(mesh);
      actorMeshes.delete(id);
    }
  }
}

function syncShots(shots) {
  const seen = new Set();
  for (const shot of shots) {
    seen.add(shot.id);
    let mesh = shotMeshes.get(shot.id);
    if (!mesh) {
      mesh = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({
          color: shot.owner.startsWith('bot-') ? 0xf43f5e : 0x22d3ee,
          transparent: true,
          opacity: 0.85,
        }),
      );
      shotMeshes.set(shot.id, mesh);
      shotGroup.add(mesh);
    }
    mesh.geometry.setFromPoints([
      new THREE.Vector3(shot.x, shot.y, shot.z),
      new THREE.Vector3(shot.x - shot.vx * 0.025, shot.y - shot.vy * 0.025, shot.z - shot.vz * 0.025),
    ]);
  }
  for (const [id, mesh] of shotMeshes) {
    if (!seen.has(id)) {
      shotGroup.remove(mesh);
      shotMeshes.delete(id);
    }
  }
}

function spawnImpact(x, y, z, color = 0xfbbf24) {
  for (let index = 0; index < 6; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 4, 4),
      new THREE.MeshBasicMaterial({ color, transparent: true }),
    );
    mesh.position.set(x, y, z);
    impactGroup.add(mesh);
    impacts.push({
      mesh,
      vx: (Math.random() - 0.5) * 2,
      vy: Math.random() * 2,
      vz: (Math.random() - 0.5) * 2,
      life: 0.35,
    });
  }
}

function updateImpacts(dt) {
  for (let index = impacts.length - 1; index >= 0; index -= 1) {
    const impact = impacts[index];
    impact.mesh.position.x += impact.vx * dt;
    impact.mesh.position.y += impact.vy * dt;
    impact.mesh.position.z += impact.vz * dt;
    impact.vy -= 5 * dt;
    impact.life -= dt;
    impact.mesh.material.opacity = Math.max(0, impact.life / 0.35);
    if (impact.life <= 0) {
      impactGroup.remove(impact.mesh);
      impacts.splice(index, 1);
    }
  }
}

function localPlayer() {
  if (state.mode === 'online') {
    return state.online.data?.players.find((player) => player.id === state.online.id) || state.player;
  }
  return state.player;
}

function currentLoot() {
  return state.mode === 'online' ? state.online.data?.loot || [] : state.loot;
}

function currentShots() {
  return state.mode === 'online' ? state.online.data?.shots || [] : state.shots;
}

function currentActors() {
  if (state.mode === 'online') {
    return [...(state.online.data?.players || []), ...(state.online.data?.bots || [])];
  }
  return [state.player, ...state.bots];
}

function updateHud() {
  if (!['offline', 'online'].includes(state.mode)) {
    return;
  }
  const player = localPlayer();
  healthValue.textContent = String(Math.max(0, Math.round(player?.health || 0)));
  timerValue.textContent = state.mode === 'online' ? 'ONLINE' : formatTime(state.timeLeft);
  const value = (player?.loot || []).reduce((total, item) => total + item.value, 0);
  lootValue.textContent = String(value);
  ammoValue.textContent = player?.reloading > 0 ? 'Перезарядка' : `${player?.ammo || 0} / ${player?.reserveAmmo || 0}`;
  medkitValue.textContent = String(player?.medkits || 0);
  const progress = player?.extractProgress || 0;
  extractionBar.hidden = progress <= 0;
  extractionProgress.style.width = `${Math.min(100, (progress / EXTRACT_HOLD) * 100)}%`;
  const container = currentLoot().find(
    (candidate) =>
      !candidate.opened &&
      player &&
      Math.hypot(candidate.x - player.x, candidate.z - player.z) <= 1.8,
  );
  containerBar.hidden = !container;
  if (container) {
    containerLabel.textContent = container.label;
    containerProgress.style.width = `${Math.min(100, container.openProgress * 100)}%`;
  }
  if (state.mode === 'online') {
    onlineStatus.hidden = false;
    onlineStatus.textContent = `Комната ${state.online.room} · банк ${player?.banked || 0}`;
  } else {
    onlineStatus.hidden = true;
  }
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function saveOfflineRaid() {
  if (state.mode !== 'offline') {
    return;
  }
  saveRaid({
    version: 1,
    savedAt: Date.now(),
    player: { ...state.player, lastShot: -Infinity },
    loot: state.loot,
    timeLeft: state.timeLeft,
  });
  state.savedRaid = loadRaid();
}

function resolveOfflineRaid(profile, player, loot, outcome) {
  const raidResult = applyRaidResult(profile, loot, outcome);
  return { profile: finishRaid(raidResult.profile, player, outcome), result: raidResult.result };
}

function startOffline(resume = false) {
  closeOnline();
  if (resume && state.savedRaid) {
    state.player = { ...createPlayer('local'), ...state.savedRaid.player, id: 'local', lastShot: -Infinity, dead: false };
    state.loot = state.savedRaid.loot;
    state.timeLeft = state.savedRaid.timeLeft;
  } else {
    if (state.savedRaid) {
      const previous = state.savedRaid;
      state.profile = resolveOfflineRaid(state.profile, previous.player, previous.loot, 'timeout').profile;
    }
    const begun = beginRaid(state.profile);
    state.profile = begun.profile;
    state.player = applyLoadout(createPlayer('local'), state.profile);
    state.player.reserveAmmo = begun.ammo;
    state.player.medkits = begun.medkits;
    state.loot = createLoot();
    state.timeLeft = RAID_DURATION;
    clearRaid();
    state.savedRaid = null;
    saveProfile(state.profile);
  }
  state.bots = createBots();
  state.shots = [];
  state.yaw = state.player.yaw;
  state.pitch = 0;
  state.aiming = false;
  state.interacting = false;
  state.reloadRequested = false;
  state.touchMove = { forward: 0, strafe: 0 };
  state.shooting = false;
  state.mode = 'offline';
  state.lastSave = 0;
  rebuildLootMeshes();
  showGameUI();
  saveOfflineRaid();
}

function endOfflineRaid(outcome) {
  const { profile, result } = resolveOfflineRaid(state.profile, state.player, state.player.loot, outcome);
  state.profile = profile;
  saveProfile(state.profile);
  clearRaid();
  state.savedRaid = null;
  state.mode = 'result';
  state.aiming = false;
  hud.hidden = true;
  touchControls.hidden = true;
  updateAimUI();
  resultPanel.hidden = false;
  resultKicker.textContent = outcome === 'extracted' ? 'ЭВАКУАЦИЯ УСПЕШНА' : 'РЕЙД ЗАВЕРШЁН';
  resultTitle.textContent = outcome === 'extracted' ? 'Лут сохранён' : 'Лут потерян';
  resultText.textContent =
    outcome === 'extracted'
      ? `Эвакуирован. Получено ${result.value} монет и ${result.items.length} предметов.`
      : `Потеряно ${result.lostValue} монет лута. Профиль и статистика сохранены.`;
  updateMenu();
}

function closeOnline() {
  if (state.online.socket) {
    state.online.socket.close();
  }
  state.online = { socket: null, room: 'demo', id: null, data: null, lastSend: 0 };
  state.reloadRequested = false;
}

function connectOnline() {
  closeOnline();
  let socket;
  try {
    socket = new WebSocket(serverInput.value.trim() || defaultServerUrl());
  } catch {
    connectionStatus.textContent = 'Некорректный WebSocket-адрес';
    return;
  }
  const room = roomInput.value.trim() || 'demo';
  state.online = { socket, room, id: null, data: null, lastSend: 0 };
  connectionStatus.textContent = 'Подключение...';

  socket.addEventListener('open', () => {
    socket.send(
      JSON.stringify({
        type: 'join',
        room,
        loadout: state.profile.loadout,
        ammo: state.profile.inventory.ammo || 0,
        medkit: state.profile.inventory.medkit || 0,
      }),
    );
  });
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'joined') {
      state.online.id = message.id;
      state.online.data = message.state;
      state.mode = 'online';
      state.aiming = false;
      state.interacting = false;
      state.reloadRequested = false;
      state.loot = message.state.loot;
      rebuildLootMeshes();
      connectionStatus.textContent = `Подключено к комнате ${message.room}`;
      showGameUI();
    } else if (message.type === 'state') {
      state.online.data = message.state;
      for (const event of message.state.events || []) {
        if (event.id !== state.online.id) {
          continue;
        }
        if (event.type === 'extracted') {
          connectionStatus.textContent = `Эвакуация: +${event.value} монет`;
        } else if (event.type === 'eliminated') {
          connectionStatus.textContent = 'Ты выбыл. Лут потерян, ожидай возрождения.';
        }
      }
    }
  });
  socket.addEventListener('close', () => {
    if (state.online.socket !== socket) {
      return;
    }
    connectionStatus.textContent = 'Соединение закрыто';
    if (state.mode === 'online') {
      showMenu();
    }
  });
  socket.addEventListener('error', () => {
    if (state.online.socket === socket) {
      connectionStatus.textContent = 'Не удалось подключиться к WebSocket';
    }
  });
}

function sendOnlineInput(now) {
  const socket = state.online.socket;
  if (state.mode !== 'online' || !socket || socket.readyState !== WebSocket.OPEN || now - state.online.lastSend < 0.1) {
    return;
  }
  state.online.lastSend = now;
  const input = getMoveInput();
  socket.send(
    JSON.stringify({
      type: 'input',
      forward: input.forward,
      strafe: input.strafe,
      yaw: state.yaw,
      pitch: state.pitch,
      shooting: state.shooting,
      aiming: state.aiming,
      interacting: state.interacting,
      reload: state.reloadRequested,
    }),
  );
  state.reloadRequested = false;
}

function getMoveInput() {
  let forward = 0;
  let strafe = 0;
  if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) forward += 1;
  if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) forward -= 1;
  if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) strafe += 1;
  if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) strafe -= 1;
  if (forward === 0 && strafe === 0) {
    return { ...state.touchMove, aiming: state.aiming, interacting: state.interacting };
  }
  return { forward, strafe, aiming: state.aiming, interacting: state.interacting };
}

function updateOffline(dt, now) {
  state.timeLeft -= dt;
  updatePlayerWeapon(state.player, dt);
  state.player.yaw = state.yaw;
  state.player.pitch = state.pitch;
  movePlayer(state.player, getMoveInput(), dt);

  if (state.shooting && canShoot(state.player, now)) {
    state.shots.push(createShot(state.player, now, `local-shot-${state.nextPlayerShotId}`));
    state.nextPlayerShotId += 1;
  }
  state.nextBotShotId = updateBots(state.bots, [state.player], now, state.shots, state.nextBotShotId, dt, state.loot);

  const survivors = [];
  for (const shot of updateShots(state.shots, dt)) {
    if (shotHitsObstacle(shot)) {
      spawnImpact(shot.x, shot.y, shot.z, 0x94a3b8);
      continue;
    }
    if (shotHitsPlayer(shot, state.player)) {
      spawnImpact(shot.x, shot.y, shot.z, 0xef4444);
      applyDamage(state.player, shot.damage || 34);
      if (state.player.health <= 0) {
        state.player.dead = true;
        endOfflineRaid('died');
        return;
      }
      continue;
    }

    let hitBot = false;
    for (const bot of state.bots) {
      const friendlyFire = bot.isBot && shot.owner.startsWith('bot-');
      if (!friendlyFire && shotHitsPlayer(shot, bot)) {
        spawnImpact(shot.x, shot.y, shot.z, 0xf59e0b);
        applyDamage(bot, shot.damage || 34);
        if (bot.health <= 0) {
          bot.dead = true;
        }
        hitBot = true;
        break;
      }
    }
    if (!hitBot) {
      survivors.push(shot);
    }
  }
  state.shots = survivors;
  updateContainerInteraction(state.player, state.loot, dt, state.interacting);

  if (updateExtraction(state.player, dt)) {
    endOfflineRaid('extracted');
    return;
  }
  if (state.timeLeft <= 0) {
    endOfflineRaid('timeout');
    return;
  }
  if (now - state.lastSave >= 5) {
    saveOfflineRaid();
    state.lastSave = now;
  }
}

function updateScene(dt, now) {
  const loot = currentLoot();
  for (const item of loot) {
    const mesh = lootMeshes.get(item.id);
    if (mesh) {
      mesh.visible = true;
      mesh.rotation.y = item.openProgress * Math.PI * 0.5;
      mesh.scale.setScalar(1 - item.openProgress * 0.15);
    }
  }
  if (state.mode === 'online' && loot.length > 0 && lootMeshes.size === 0) {
    state.loot = loot;
    rebuildLootMeshes();
  }

  const player = localPlayer();
  if (state.mode === 'menu') {
    camera.position.set(0, 12, 24);
    camera.lookAt(0, 0, 0);
  } else if (player) {
    camera.position.set(player.x, 1.65, player.z);
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
  }
  syncActors(currentActors(), state.mode === 'online' ? state.online.id : 'local', now);
  syncShots(currentShots());
  weaponRig.group.visible = ['offline', 'online'].includes(state.mode) && !state.aiming;
  const input = getMoveInput();
  const movement = Math.hypot(input.forward || 0, input.strafe || 0);
  updateWeaponRig(weaponRig, { aiming: state.aiming, shooting: state.shooting, dt, time: now, movement });
  if (scene.userData.dust) {
    scene.userData.dust.rotation.y = now * 0.005;
  }
  updateHud();
}

function frame(time) {
  const dt = state.lastFrame ? Math.min((time - state.lastFrame) / 1000, 0.05) : 0;
  state.lastFrame = time;
  const now = time / 1000;
  if (state.mode === 'offline') {
    updateOffline(dt, now);
  } else if (state.mode === 'online') {
    sendOnlineInput(now);
  }
  updateImpacts(dt);
  updateScene(dt, now);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function resize() {
  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

let lookPointer = null;
let lookX = 0;
let lookY = 0;
let movePointer = null;
let moveOrigin = { x: 0, y: 0 };

function updateLook(event) {
  const dx = event.clientX - lookX;
  const dy = event.clientY - lookY;
  lookX = event.clientX;
  lookY = event.clientY;
  const sensitivity = (state.aiming ? 0.0025 : 0.005) * state.settings.sensitivity;
  const invert = state.settings.invertY ? -1 : 1;
  state.yaw -= dx * sensitivity;
  state.pitch = clamp(state.pitch - dy * sensitivity * invert, -1.2, 1.2);
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse') {
    state.shooting = true;
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
  } else if (event.clientX > window.innerWidth / 2) {
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId === lookPointer) {
    updateLook(event);
  } else if (event.pointerType === 'mouse' && (event.buttons & 1)) {
    updateLook(event);
  }
});
window.addEventListener('pointerup', (event) => {
  state.shooting = false;
  if (event.pointerId === lookPointer) {
    lookPointer = null;
  }
});

function updateMovePad(event) {
  const dx = (event.clientX - moveOrigin.x) / 45;
  const dy = (event.clientY - moveOrigin.y) / 45;
  state.touchMove = { forward: clamp(-dy, -1, 1), strafe: clamp(dx, -1, 1) };
  moveStick.style.transform = `translate(${clamp(dx * 45, -32, 32)}px, ${clamp(dy * 45, -32, 32)}px)`;
}

movePad.addEventListener('pointerdown', (event) => {
  movePointer = event.pointerId;
  moveOrigin = { x: event.clientX, y: event.clientY };
  movePad.setPointerCapture(event.pointerId);
  updateMovePad(event);
});
movePad.addEventListener('pointermove', (event) => {
  if (event.pointerId === movePointer) {
    updateMovePad(event);
  }
});
function releaseMovePad(event) {
  if (event.pointerId !== movePointer) {
    return;
  }
  movePointer = null;
  state.touchMove = { forward: 0, strafe: 0 };
  moveStick.style.transform = 'translate(0, 0)';
}
movePad.addEventListener('pointerup', releaseMovePad);
movePad.addEventListener('pointercancel', releaseMovePad);

fireButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  state.shooting = true;
});
fireButton.addEventListener('pointerup', () => {
  state.shooting = false;
});
fireButton.addEventListener('pointercancel', () => {
  state.shooting = false;
});
aimButton.addEventListener('click', toggleAim);
lootButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  lootButton.setPointerCapture(event.pointerId);
  state.interacting = true;
});
lootButton.addEventListener('pointerup', () => {
  state.interacting = false;
});
lootButton.addEventListener('pointercancel', () => {
  state.interacting = false;
});
reloadButton.addEventListener('click', requestReload);
medkitButton.addEventListener('click', requestMedkit);
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  toggleAim();
});

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  state.keys.add(event.code);
  if (event.code === 'Space') {
    state.shooting = true;
  }
  if (event.code === 'KeyF' && !event.repeat) {
    toggleAim();
  }
  if (event.code === 'KeyR' && !event.repeat) {
    requestReload();
  }
  if (event.code === 'KeyH' && !event.repeat) {
    requestMedkit();
  }
  if (event.code === 'KeyE') {
    state.interacting = true;
  }
});
window.addEventListener('keyup', (event) => {
  state.keys.delete(event.code);
  if (event.code === 'Space') {
    state.shooting = false;
  }
  if (event.code === 'KeyE') {
    state.interacting = false;
  }
});

sensitivityInput.addEventListener('input', () => {
  updateSetting('sensitivity', Number(sensitivityInput.value));
});
gyroInput.addEventListener('change', () => {
  if (gyroInput.checked) {
    enableGyro();
  } else {
    disableGyro();
  }
});
invertYInput.addEventListener('change', () => {
  updateSetting('invertY', invertYInput.checked);
});
leftHandedInput.addEventListener('change', () => {
  updateSetting('leftHanded', leftHandedInput.checked);
});
graphicsInput.addEventListener('change', () => {
  updateSetting('graphics', graphicsInput.value);
});

shopList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }
  const itemId = button.dataset.item;
  let result;
  if (button.dataset.action === 'buy') {
    result = buyItem(state.profile, itemId);
  } else if (button.dataset.action === 'sell') {
    result = sellItem(state.profile, itemId);
  } else if (button.dataset.action === 'equip') {
    result = equipItem(state.profile, itemId);
  }
  if (!result) {
    return;
  }
  state.profile = result.profile;
  saveProfile(state.profile);
  shopStatus.textContent = result.message;
  updateMenu();
});

offlineButton.addEventListener('click', () => startOffline(false));
continueButton.addEventListener('click', () => startOffline(true));
onlineButton.addEventListener('click', connectOnline);
againButton.addEventListener('click', () => startOffline(false));
menuButton.addEventListener('click', showMenu);
leaveButton.addEventListener('click', () => {
  if (state.mode === 'offline') {
    saveOfflineRaid();
  }
  closeOnline();
  showMenu();
});
window.addEventListener('resize', resize);
window.addEventListener('beforeunload', saveOfflineRaid);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveOfflineRaid();
  }
});

rebuildLootMeshes();
updateMenu();
applySettings();
updateAimUI();
resize();
if (state.settings.gyro) {
  enableGyro();
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
