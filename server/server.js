import { createServer as createHttpServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { clamp } from '../src/engine.js';
import { applyLoadout, normalizeLoadout } from '../src/economy.js';
import {
  applyDamage,
  canShoot,
  updateContainerInteraction,
  createBots,
  createLoot,
  createPlayer,
  createShot,
  movePlayer,
  reloadPlayer,
  resetPlayer,
  shotHitsObstacle,
  shotHitsPlayer,
  updateBots,
  updateExtraction,
  updatePlayerWeapon,
  updateShots,
  useMedkit,
} from '../src/fps-engine.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WWW = join(ROOT, 'www');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function serveStatic(request, response) {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  if (pathname === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end('{"ok":true}');
    return;
  }

  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const filePath = resolve(WWW, relative);
  if (!filePath.startsWith(WWW + sep)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  try {
    const data = readFileSync(filePath);
    response.writeHead(200, {
      'content-type': MIME_TYPES[extname(filePath)] || 'application/octet-stream',
    });
    response.end(data);
  } catch {
    response.writeHead(404);
    response.end('Not found');
  }
}

export function createGameServer() {
  const server = createHttpServer(serveStatic);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
  const rooms = new Map();
  let nextPlayerId = 1;

  function getRoom(name) {
    if (!rooms.has(name)) {
      rooms.set(name, {
        name,
        players: new Map(),
        bots: createBots(),
        shots: [],
        loot: createLoot(),
        events: [],
        nextShotId: 1,
      });
    }
    return rooms.get(name);
  }

  function roomState(room) {
    return {
      players: [...room.players.values()].map((entry) => entry.player),
      bots: room.bots,
      shots: room.shots,
      loot: room.loot,
      events: room.events,
    };
  }

  function broadcast(room) {
    const message = JSON.stringify({ type: 'state', state: roomState(room) });
    for (const entry of room.players.values()) {
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(message);
      }
    }
    room.events = [];
  }

  function damage(room, target, amount) {
    applyDamage(target, amount);
    if (target.health > 0) {
      return;
    }
    target.dead = true;
    target.loot = [];
    if (target.isBot) {
      return;
    }
    target.respawn = 2;
    room.events.push({ type: 'eliminated', id: target.id });
  }

  function updateRoom(room, dt, now) {
    for (const entry of room.players.values()) {
      const player = entry.player;
      if (player.dead) {
        player.respawn -= dt;
        if (player.respawn <= 0) {
          resetPlayer(player, room.players.size);
        }
        continue;
      }

      updatePlayerWeapon(player, dt);
      if (entry.input.reload) {
        reloadPlayer(player);
        entry.input.reload = false;
      }
      movePlayer(player, entry.input, dt);
      if (entry.input.shooting && canShoot(player, now)) {
        room.shots.push(createShot(player, now, `${player.id}-shot-${room.nextShotId}`));
        room.nextShotId += 1;
      }
      updateContainerInteraction(player, room.loot, dt, entry.input.interacting);

      if (updateExtraction(player, dt)) {
        const value = player.loot.reduce((total, item) => total + item.value, 0);
        player.banked += value;
        player.extractions += 1;
        player.loot = [];
        room.events.push({ type: 'extracted', id: player.id, value });
        resetPlayer(player, room.players.size);
      }
    }

    room.nextShotId = updateBots(
      room.bots,
      [...room.players.values()].map((entry) => entry.player),
      now,
      room.shots,
      room.nextShotId,
      dt,
      room.loot,
    );

    const survivors = [];
    for (const shot of updateShots(room.shots, dt)) {
      if (shotHitsObstacle(shot)) {
        continue;
      }

      let hit = false;
      for (const entry of room.players.values()) {
        if (shotHitsPlayer(shot, entry.player)) {
          damage(room, entry.player, shot.damage || 34);
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (const bot of room.bots) {
          const friendlyFire = bot.isBot && shot.owner.startsWith('bot-');
          if (!friendlyFire && shotHitsPlayer(shot, bot)) {
            damage(room, bot, shot.damage || 34);
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        survivors.push(shot);
      }
    }
    room.shots = survivors;
  }

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (message.type === 'join') {
          const roomName =
            String(message.room || 'demo').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'demo';
          const room = getRoom(roomName);
          const id = `p-${nextPlayerId}`;
          nextPlayerId += 1;
          const player = createPlayer(id, room.players.size);
          const ammo = Number.isFinite(Number(message.ammo)) ? clamp(Number(message.ammo), 0, 90) : 0;
          const medkit = Number.isFinite(Number(message.medkit)) ? clamp(Number(message.medkit), 0, 3) : 0;
          applyLoadout(player, {
            loadout: normalizeLoadout(message.loadout),
            inventory: { ammo, medkit },
          });
          room.players.set(id, {
            ws,
            player,
            input: { forward: 0, strafe: 0, shooting: false, aiming: false, interacting: false, reload: false },
          });
          ws.room = room;
          ws.playerId = id;
          ws.send(JSON.stringify({ type: 'joined', id, room: roomName, state: roomState(room) }));
          broadcast(room);
          return;
        }

        if (message.type === 'medkit' && ws.room) {
          const entry = ws.room.players.get(ws.playerId);
          if (entry) {
            useMedkit(entry.player);
            broadcast(ws.room);
          }
          return;
        }

        if (message.type === 'input' && ws.room) {
          const entry = ws.room.players.get(ws.playerId);
          if (!entry) {
            return;
          }
          entry.input.forward = clamp(Number(message.forward) || 0, -1, 1);
          entry.input.strafe = clamp(Number(message.strafe) || 0, -1, 1);
          entry.input.shooting = Boolean(message.shooting);
          entry.input.aiming = Boolean(message.aiming);
          entry.input.interacting = Boolean(message.interacting);
          entry.input.reload = entry.input.reload || Boolean(message.reload);
          if (Number.isFinite(message.yaw)) {
            entry.player.yaw = message.yaw;
          }
          if (Number.isFinite(message.pitch)) {
            entry.player.pitch = clamp(message.pitch, -1.2, 1.2);
          }
        }
      } catch {
        return;
      }
    });

    ws.on('close', () => {
      if (!ws.room) {
        return;
      }
      ws.room.players.delete(ws.playerId);
      if (ws.room.players.size === 0) {
        rooms.delete(ws.room.name);
      } else {
        broadcast(ws.room);
      }
    });
  });

  const interval = setInterval(() => {
    const now = Date.now() / 1000;
    for (const room of rooms.values()) {
      updateRoom(room, 1 / 15, now);
      broadcast(room);
    }
  }, 1000 / 15);

  server.on('close', () => {
    clearInterval(interval);
    wss.close();
  });

  return { server, wss, rooms };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const { server } = createGameServer();
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () => {
    console.log(`Arena FPS server listening on http://${host}:${port}`);
  });
}
