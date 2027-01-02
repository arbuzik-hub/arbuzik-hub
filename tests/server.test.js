import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createGameServer } from '../server/server.js';

function waitForMessage(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, 5000);
    function handler(raw) {
      const message = JSON.parse(raw.toString());
      if (!predicate(message)) {
        return;
      }
      clearTimeout(timer);
      ws.off('message', handler);
      resolve(message);
    }
    ws.on('message', handler);
  });
}

async function openSocket(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  return ws;
}

function closeSocket(ws) {
  if (ws.readyState === WebSocket.CLOSED) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    ws.once('close', resolve);
    ws.close();
  });
}

async function startServer() {
  const { server } = createGameServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

test('WebSocket room joins and synchronizes player input', async () => {
  const { server, port } = await startServer();
  const ws = await openSocket(port);
  try {
    const joinedPromise = waitForMessage(ws, (message) => message.type === 'joined');
    ws.send(
      JSON.stringify({
        type: 'join',
        room: 'test',
        loadout: { weapon: 'rifle', armor: 'armor_heavy', mod: 'magazine_extended' },
        ammo: 60,
        medkit: 2,
      }),
    );
    const joined = await joinedPromise;
    const player = joined.state.players.find((candidate) => candidate.id === joined.id);
    assert.ok(player);
    assert.equal(player.shotDamage, 45);
    assert.equal(player.damageReduction, 0.25);
    assert.equal(player.ammoCapacity, 60);
    assert.equal(player.reserveAmmo, 60);
    assert.equal(player.medkits, 2);
    const startZ = player.z;

    const movedPromise = waitForMessage(
      ws,
      (message) =>
        message.type === 'state' &&
        message.state.players.some((candidate) => candidate.id === joined.id && candidate.z < startZ - 0.05),
    );
    ws.send(JSON.stringify({ type: 'input', forward: 1, strafe: 0, yaw: 0, shooting: false }));
    await movedPromise;
  } finally {
    await closeSocket(ws);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('two clients see each other in the same room', async () => {
  const { server, port } = await startServer();
  const first = await openSocket(port);
  const second = await openSocket(port);
  try {
    const firstJoinedPromise = waitForMessage(first, (message) => message.type === 'joined');
    first.send(JSON.stringify({ type: 'join', room: 'duo-test' }));
    await firstJoinedPromise;

    const secondJoinedPromise = waitForMessage(second, (message) => message.type === 'joined');
    second.send(JSON.stringify({ type: 'join', room: 'duo-test' }));
    await secondJoinedPromise;

    await waitForMessage(
      first,
      (message) => message.type === 'state' && message.state.players.length === 2,
    );
  } finally {
    await Promise.all([closeSocket(first), closeSocket(second)]);
    await new Promise((resolve) => server.close(resolve));
  }
});
