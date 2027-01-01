import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA,
  bounceOffBrick,
  bounceOffPaddle,
  bounceOffWalls,
  circleRectOverlap,
  clamp,
  createBricks,
  createBall,
  damageBrick,
  getLevelConfig,
  launchBall,
  randomPowerUp,
} from '../src/engine.js';

test('createBricks builds a full first level inside the arena', () => {
  const bricks = createBricks(1);
  assert.equal(bricks.length, 32);
  assert.equal(new Set(bricks.map((brick) => brick.id)).size, bricks.length);
  assert.equal(bricks[0].x, 18);
  assert.equal(bricks[0].y, 64);
  for (const brick of bricks) {
    assert.ok(brick.x >= 0);
    assert.ok(brick.y >= 0);
    assert.ok(brick.x + brick.w <= ARENA.width);
    assert.ok(brick.y + brick.h <= ARENA.height);
    assert.equal(brick.hp, 1);
  }
});

test('levels add rows and increase speed up to a cap', () => {
  assert.deepEqual(getLevelConfig(1), { speed: 250, rows: 4, powerUpChance: 0.17 });
  assert.equal(getLevelConfig(3).rows, 5);
  assert.equal(getLevelConfig(3).speed, 286);
  assert.equal(getLevelConfig(10).rows, 7);
  assert.equal(getLevelConfig(10).speed, 390);
  assert.equal(createBricks(3).length, 40);
});

test('higher levels add armored bricks', () => {
  const bricks = createBricks(5);
  assert.equal(bricks[0].hp, 2);
  assert.equal(bricks[0].maxHp, 2);
  assert.equal(bricks[16].hp, 1);
});

test('clamp keeps values inside boundaries', () => {
  assert.equal(clamp(-4, 0, 10), 0);
  assert.equal(clamp(4, 0, 10), 4);
  assert.equal(clamp(14, 0, 10), 10);
});

test('circleRectOverlap detects contact and separation', () => {
  const circle = { x: 0, y: 0, r: 5 };
  assert.equal(circleRectOverlap(circle, { x: 4, y: -5, w: 10, h: 10 }), true);
  assert.equal(circleRectOverlap(circle, { x: 6, y: -5, w: 10, h: 10 }), false);
});

test('launchBall sets an upward trajectory', () => {
  const ball = createBall(250);
  launchBall(ball, 250, 0);
  assert.equal(ball.stuck, false);
  assert.equal(ball.vx, 0);
  assert.equal(ball.vy, -250);
});

test('bounceOffWalls reflects horizontal and top collisions', () => {
  const leftBall = { x: 2, y: 100, r: 6, vx: -100, vy: 100 };
  assert.equal(bounceOffWalls(leftBall), 'left');
  assert.equal(leftBall.x, 6);
  assert.equal(leftBall.vx, 100);

  const topBall = { x: 100, y: 2, r: 6, vx: 0, vy: -100 };
  assert.equal(bounceOffWalls(topBall), 'top');
  assert.equal(topBall.y, 6);
  assert.equal(topBall.vy, 100);
});

test('bounceOffPaddle redirects the ball based on hit position', () => {
  const paddle = { x: 100, y: 592, w: 82, h: 12 };
  const centerBall = { x: 141, y: 586, r: 6, vx: 0, vy: 200 };
  assert.equal(bounceOffPaddle(centerBall, paddle), true);
  assert.equal(centerBall.y, 586);
  assert.equal(centerBall.vx, 0);
  assert.ok(centerBall.vy < 0);

  const edgeBall = { x: 175, y: 586, r: 6, vx: 0, vy: 200 };
  assert.equal(bounceOffPaddle(edgeBall, paddle), true);
  assert.ok(edgeBall.vx > 0);
  assert.ok(edgeBall.vy < 0);

  const risingBall = { x: 141, y: 586, r: 6, vx: 0, vy: -200 };
  assert.equal(bounceOffPaddle(risingBall, paddle), false);
  assert.equal(risingBall.vy, -200);
});

test('bounceOffBrick reflects from below, above and the side', () => {
  const brick = { x: 100, y: 100, w: 40, h: 18 };
  const belowBall = { x: 120, y: 124, r: 6, vx: 0, vy: -200 };
  assert.equal(bounceOffBrick(belowBall, brick, 120, 130), true);
  assert.equal(belowBall.vy, 200);
  assert.equal(belowBall.y, 124);

  const aboveBall = { x: 120, y: 94, r: 6, vx: 0, vy: 200 };
  assert.equal(bounceOffBrick(aboveBall, brick, 120, 88), true);
  assert.equal(aboveBall.vy, -200);
  assert.equal(aboveBall.y, 94);

  const sideBall = { x: 94, y: 109, r: 6, vx: 200, vy: 0 };
  assert.equal(bounceOffBrick(sideBall, brick, 88, 109), true);
  assert.equal(sideBall.vx, -200);
  assert.equal(sideBall.x, 94);
});

test('damageBrick tracks armor, destruction and points', () => {
  const brick = { hp: 2, maxHp: 2 };
  assert.deepEqual(damageBrick(brick), { destroyed: false, points: 25 });
  assert.equal(brick.hp, 1);
  assert.deepEqual(damageBrick(brick), { destroyed: true, points: 200 });
  assert.equal(brick.hp, 0);
});

test('randomPowerUp maps random values to all power-ups', () => {
  assert.equal(randomPowerUp(() => 0), 'wide');
  assert.equal(randomPowerUp(() => 0.25), 'multi');
  assert.equal(randomPowerUp(() => 0.5), 'slow');
  assert.equal(randomPowerUp(() => 0.75), 'life');
  assert.equal(randomPowerUp(() => 0.999), 'life');
});
