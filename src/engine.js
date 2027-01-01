export const ARENA = Object.freeze({ width: 360, height: 640 });
export const PADDLE = Object.freeze({ width: 82, height: 12, y: 592 });
export const BALL_RADIUS = 6;

const COLUMNS = 8;
const SIDE = 18;
const TOP = 64;
const GAP = 6;
const BRICK_HEIGHT = 18;
const COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#fbbf24', '#34d399'];
const POWER_UPS = ['wide', 'multi', 'slow', 'life'];

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function getLevelConfig(level) {
  const safeLevel = Math.max(1, Math.floor(level));
  return {
    speed: Math.min(250 + (safeLevel - 1) * 18, 390),
    rows: Math.min(4 + Math.floor((safeLevel - 1) / 2), 7),
    powerUpChance: Math.min(0.16 + safeLevel * 0.01, 0.28),
  };
}

export function createBricks(level = 1) {
  const { rows } = getLevelConfig(level);
  const brickWidth = (ARENA.width - SIDE * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const bricks = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const index = row * COLUMNS + column;
      const hp = level >= 5 && row < 2 ? 2 : 1;
      bricks.push({
        id: `${level}-${index}`,
        x: SIDE + column * (brickWidth + GAP),
        y: TOP + row * (BRICK_HEIGHT + GAP),
        w: brickWidth,
        h: BRICK_HEIGHT,
        hp,
        maxHp: hp,
        color: COLORS[row % COLORS.length],
      });
    }
  }

  return bricks;
}

export function createBall(speed = getLevelConfig(1).speed) {
  return {
    x: ARENA.width / 2,
    y: PADDLE.y - BALL_RADIUS - 2,
    vx: 0,
    vy: -speed,
    r: BALL_RADIUS,
    stuck: true,
  };
}

export function launchBall(ball, speed, angle = 0.18) {
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.abs(Math.cos(angle) * speed);
  ball.stuck = false;
}

export function circleRectOverlap(circle, rect) {
  const nearestX = clamp(circle.x, rect.x, rect.x + rect.w);
  const nearestY = clamp(circle.y, rect.y, rect.y + rect.h);
  const dx = circle.x - nearestX;
  const dy = circle.y - nearestY;
  return dx * dx + dy * dy <= circle.r * circle.r;
}

export function bounceOffWalls(ball, width = ARENA.width) {
  let event = null;

  if (ball.x - ball.r < 0 && ball.vx < 0) {
    ball.x = ball.r;
    ball.vx = Math.abs(ball.vx);
    event = 'left';
  } else if (ball.x + ball.r > width && ball.vx > 0) {
    ball.x = width - ball.r;
    ball.vx = -Math.abs(ball.vx);
    event = 'right';
  }

  if (ball.y - ball.r < 0 && ball.vy < 0) {
    ball.y = ball.r;
    ball.vy = Math.abs(ball.vy);
    event = event ?? 'top';
  }

  return event;
}

export function bounceOffPaddle(ball, paddle) {
  if (ball.vy <= 0 || !circleRectOverlap(ball, paddle)) {
    return false;
  }

  const speed = Math.min(Math.hypot(ball.vx, ball.vy) * 1.04, 460);
  const center = paddle.x + paddle.w / 2;
  const relative = clamp((ball.x - center) / (paddle.w / 2), -1, 1);
  const angle = relative * 1.05;

  ball.y = paddle.y - ball.r;
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.abs(Math.cos(angle) * speed);
  return true;
}

export function bounceOffBrick(
  ball,
  brick,
  previousX = ball.x - ball.vx,
  previousY = ball.y - ball.vy,
) {
  if (!circleRectOverlap(ball, brick)) {
    return false;
  }

  const wasAbove = previousY + ball.r <= brick.y;
  const wasBelow = previousY - ball.r >= brick.y + brick.h;
  const wasLeft = previousX + ball.r <= brick.x;
  const wasRight = previousX - ball.r >= brick.x + brick.w;

  if (wasAbove && ball.vy > 0) {
    ball.y = brick.y - ball.r;
    ball.vy = -Math.abs(ball.vy);
  } else if (wasBelow && ball.vy < 0) {
    ball.y = brick.y + brick.h + ball.r;
    ball.vy = Math.abs(ball.vy);
  } else if (wasLeft && ball.vx > 0) {
    ball.x = brick.x - ball.r;
    ball.vx = -Math.abs(ball.vx);
  } else if (wasRight && ball.vx < 0) {
    ball.x = brick.x + brick.w + ball.r;
    ball.vx = Math.abs(ball.vx);
  } else if (Math.abs(ball.vy) >= Math.abs(ball.vx)) {
    ball.vy *= -1;
  } else {
    ball.vx *= -1;
  }

  return true;
}

export function damageBrick(brick, amount = 1) {
  brick.hp = Math.max(0, brick.hp - amount);
  const destroyed = brick.hp === 0;
  return {
    destroyed,
    points: destroyed ? brick.maxHp * 100 : 25,
  };
}

export function randomPowerUp(random = Math.random) {
  const index = Math.min(POWER_UPS.length - 1, Math.floor(random() * POWER_UPS.length));
  return POWER_UPS[index];
}
