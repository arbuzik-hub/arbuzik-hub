import {
  ARENA,
  BALL_RADIUS,
  PADDLE,
  bounceOffBrick,
  bounceOffPaddle,
  bounceOffWalls,
  clamp,
  createBricks,
  createBall,
  damageBrick,
  getLevelConfig,
  launchBall,
  randomPowerUp,
} from './engine.js';

const canvas = document.querySelector('#game');
const context = canvas.getContext('2d');
const overlay = document.querySelector('#overlay');
const overlayKicker = document.querySelector('#overlayKicker');
const overlayTitle = document.querySelector('#overlayTitle');
const overlayText = document.querySelector('#overlayText');
const overlayButton = document.querySelector('#overlayButton');
const pauseButton = document.querySelector('#pauseButton');
const launchButton = document.querySelector('#launchButton');
const scoreValue = document.querySelector('#scoreValue');
const levelValue = document.querySelector('#levelValue');
const livesValue = document.querySelector('#livesValue');
const bestValue = document.querySelector('#bestValue');

function readBest() {
  try {
    return Number.parseInt(localStorage.getItem('breakout-arena-best') ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest() {
  try {
    localStorage.setItem('breakout-arena-best', String(state.best));
  } catch {
    return;
  }
}

function vibrate(pattern) {
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

const state = {
  mode: 'ready',
  level: 1,
  score: 0,
  best: readBest(),
  lives: 3,
  bricks: [],
  balls: [],
  powerUps: [],
  particles: [],
  paddle: {
    x: (ARENA.width - PADDLE.width) / 2,
    y: PADDLE.y,
    w: PADDLE.width,
    h: PADDLE.height,
  },
  wideTimer: 0,
  slowTimer: 0,
  keys: new Set(),
  lastTime: 0,
};

let overlayAction = startGame;

function showOverlay(kicker, title, text, buttonText, action) {
  overlayKicker.textContent = kicker;
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayButton.textContent = buttonText;
  overlayAction = action;
  overlay.hidden = false;
}

function hideOverlay() {
  overlay.hidden = true;
}

function updateHud() {
  scoreValue.textContent = String(state.score).padStart(5, '0');
  levelValue.textContent = String(state.level);
  livesValue.textContent = String(state.lives);
  bestValue.textContent = String(Math.max(state.best, state.score));
  pauseButton.disabled = !['playing', 'paused'].includes(state.mode);
  pauseButton.textContent = state.mode === 'paused' ? 'Продолжить' : 'Пауза';
  const hasStuckBall = state.balls.some((ball) => ball.stuck);
  launchButton.disabled = state.mode !== 'playing' || !hasStuckBall;
  launchButton.textContent = hasStuckBall ? 'Запустить мяч' : 'Мяч в игре';
}

function resetBall() {
  const ball = createBall(getLevelConfig(state.level).speed);
  ball.x = state.paddle.x + state.paddle.w / 2;
  state.balls = [ball];
}

function resetPaddle() {
  state.paddle.w = PADDLE.width;
  state.paddle.x = (ARENA.width - PADDLE.width) / 2;
  state.wideTimer = 0;
  state.slowTimer = 0;
}

function startGame() {
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.bricks = createBricks(state.level);
  state.powerUps = [];
  state.particles = [];
  resetPaddle();
  resetBall();
  state.mode = 'playing';
  hideOverlay();
  updateHud();
  vibrate(15);
}

function startNextLevel() {
  state.level += 1;
  state.bricks = createBricks(state.level);
  state.powerUps = [];
  state.particles = [];
  resetPaddle();
  resetBall();
  state.mode = 'playing';
  hideOverlay();
  updateHud();
  vibrate(15);
}

function completeLevel() {
  state.mode = 'levelComplete';
  state.best = Math.max(state.best, state.score);
  saveBest();
  showOverlay(
    `УРОВЕНЬ ${state.level}`,
    'Арена очищена',
    `Счёт: ${state.score}. Следующий уровень будет быстрее.`,
    'Следующий уровень',
    startNextLevel,
  );
}

function endGame() {
  state.mode = 'gameOver';
  state.best = Math.max(state.best, state.score);
  saveBest();
  showOverlay(
    'GAME OVER',
    'Игра окончена',
    `Твой счёт: ${state.score}. Рекорд: ${state.best}.`,
    'Играть снова',
    startGame,
  );
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    showOverlay('ПАУЗА', 'Передышка', 'Арена подождёт. Продолжай, когда будешь готов.', 'Продолжить', togglePause);
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    hideOverlay();
  }
  updateHud();
}

function launch() {
  if (state.mode !== 'playing') {
    return;
  }

  let launched = false;
  for (const ball of state.balls) {
    if (ball.stuck) {
      launchBall(ball, getLevelConfig(state.level).speed, (Math.random() - 0.5) * 0.55);
      launched = true;
    }
  }

  if (launched) {
    vibrate(10);
    updateHud();
  }
}

function spawnPowerUp(x, y) {
  state.powerUps.push({
    x: x - 14,
    y: y - 14,
    w: 28,
    h: 28,
    vy: 95,
    rotation: 0,
    type: randomPowerUp(),
  });
}

function spawnParticles(brick) {
  for (let index = 0; index < 8; index += 1) {
    state.particles.push({
      x: brick.x + brick.w / 2,
      y: brick.y + brick.h / 2,
      vx: (Math.random() - 0.5) * 150,
      vy: (Math.random() - 0.5) * 150,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      size: 2 + Math.random() * 3,
      color: brick.color,
    });
  }
}

function applyPowerUp(type) {
  if (type === 'wide') {
    state.wideTimer = 12;
  } else if (type === 'slow') {
    state.slowTimer = 8;
  } else if (type === 'life') {
    state.lives = Math.min(5, state.lives + 1);
  } else if (type === 'multi') {
    const additions = [];
    for (const ball of [...state.balls]) {
      if (state.balls.length + additions.length >= 8) {
        break;
      }
      const speed = Math.hypot(ball.vx, ball.vy) || getLevelConfig(state.level).speed;
      const angle = Math.atan2(ball.vy, ball.vx);
      for (const offset of [-0.32, 0.32]) {
        additions.push({
          x: ball.x,
          y: ball.y,
          vx: Math.cos(angle + offset) * speed,
          vy: Math.sin(angle + offset) * speed,
          r: BALL_RADIUS,
          stuck: false,
        });
      }
    }
    state.balls.push(...additions);
  }
  vibrate([20, 40, 20]);
}

function updatePaddle(dt) {
  let direction = 0;
  if (state.keys.has('ArrowLeft') || state.keys.has('KeyA')) {
    direction -= 1;
  }
  if (state.keys.has('ArrowRight') || state.keys.has('KeyD')) {
    direction += 1;
  }
  state.paddle.x = clamp(
    state.paddle.x + direction * 430 * dt,
    0,
    ARENA.width - state.paddle.w,
  );

  const targetWidth = state.wideTimer > 0 ? PADDLE.width * 1.5 : PADDLE.width;
  if (state.paddle.w !== targetWidth) {
    const center = state.paddle.x + state.paddle.w / 2;
    state.paddle.w = targetWidth;
    state.paddle.x = clamp(center - targetWidth / 2, 0, ARENA.width - targetWidth);
  }
}

function updatePowerUps(dt) {
  for (let index = state.powerUps.length - 1; index >= 0; index -= 1) {
    const powerUp = state.powerUps[index];
    powerUp.y += powerUp.vy * dt;
    powerUp.rotation += dt * 2.4;
    const caught =
      powerUp.x < state.paddle.x + state.paddle.w &&
      powerUp.x + powerUp.w > state.paddle.x &&
      powerUp.y + powerUp.h > state.paddle.y &&
      powerUp.y < state.paddle.y + state.paddle.h;

    if (caught) {
      applyPowerUp(powerUp.type);
      state.powerUps.splice(index, 1);
    } else if (powerUp.y > ARENA.height) {
      state.powerUps.splice(index, 1);
    }
  }
}

function updateParticles(dt) {
  for (let index = state.particles.length - 1; index >= 0; index -= 1) {
    const particle = state.particles[index];
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 180 * dt;
    particle.life -= dt;
    if (particle.life <= 0) {
      state.particles.splice(index, 1);
    }
  }
}

function updateBalls(dt) {
  const speedFactor = state.slowTimer > 0 ? 0.65 : 1;

  for (const ball of state.balls) {
    if (ball.stuck) {
      ball.x = state.paddle.x + state.paddle.w / 2;
      ball.y = state.paddle.y - ball.r - 2;
      continue;
    }

    const previousX = ball.x;
    const previousY = ball.y;
    ball.x += ball.vx * dt * speedFactor;
    ball.y += ball.vy * dt * speedFactor;
    bounceOffWalls(ball);
    bounceOffPaddle(ball, state.paddle);

    for (let index = 0; index < state.bricks.length; index += 1) {
      const brick = state.bricks[index];
      if (!bounceOffBrick(ball, brick, previousX, previousY)) {
        continue;
      }

      const result = damageBrick(brick);
      state.score += result.points;
      spawnParticles(brick);
      if (Math.random() < getLevelConfig(state.level).powerUpChance) {
        spawnPowerUp(brick.x + brick.w / 2, brick.y + brick.h / 2);
      }
      if (result.destroyed) {
        state.bricks.splice(index, 1);
      }
      vibrate(8);
      break;
    }

    if (ball.y - ball.r > ARENA.height) {
      ball.dead = true;
    }
  }

  state.balls = state.balls.filter((ball) => !ball.dead);

  if (state.bricks.length === 0) {
    completeLevel();
    return;
  }

  if (state.balls.length === 0) {
    state.lives -= 1;
    if (state.lives <= 0) {
      endGame();
    } else {
      resetBall();
    }
  }
}

function update(dt) {
  if (state.mode === 'playing') {
    state.wideTimer = Math.max(0, state.wideTimer - dt);
    state.slowTimer = Math.max(0, state.slowTimer - dt);
    updatePaddle(dt);
    updatePowerUps(dt);
    updateBalls(dt);
    updateParticles(dt);
  }
  updateHud();
}

function roundedRectPath(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function renderBackground() {
  const gradient = context.createLinearGradient(0, 0, 0, ARENA.height);
  gradient.addColorStop(0, '#0b1226');
  gradient.addColorStop(1, '#050815');
  context.fillStyle = gradient;
  context.fillRect(0, 0, ARENA.width, ARENA.height);

  context.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  context.lineWidth = 1;
  for (let x = 0; x <= ARENA.width; x += 36) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, ARENA.height);
    context.stroke();
  }
  for (let y = 0; y <= ARENA.height; y += 36) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(ARENA.width, y);
    context.stroke();
  }

  context.strokeStyle = 'rgba(34, 211, 238, 0.28)';
  context.lineWidth = 2;
  context.strokeRect(1, 1, ARENA.width - 2, ARENA.height - 2);
}

function renderBricks() {
  for (const brick of state.bricks) {
    context.save();
    context.globalAlpha = brick.hp < brick.maxHp ? 0.65 : 1;
    context.fillStyle = brick.color;
    context.shadowColor = brick.color;
    context.shadowBlur = 10;
    roundedRectPath(brick.x, brick.y, brick.w, brick.h, 5);
    context.fill();
    context.restore();
  }
}

function renderPowerUps() {
  const colors = {
    wide: '#22d3ee',
    multi: '#a78bfa',
    slow: '#fbbf24',
    life: '#f472b6',
  };
  const labels = {
    wide: '↔',
    multi: '×2',
    slow: '◷',
    life: '+',
  };

  for (const powerUp of state.powerUps) {
    context.save();
    context.translate(powerUp.x + powerUp.w / 2, powerUp.y + powerUp.h / 2);
    context.rotate(Math.sin(powerUp.rotation) * 0.18);
    context.fillStyle = colors[powerUp.type];
    context.shadowColor = colors[powerUp.type];
    context.shadowBlur = 14;
    roundedRectPath(-14, -14, 28, 28, 8);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#070b18';
    context.font = 'bold 13px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(labels[powerUp.type], 0, 1);
    context.restore();
  }
}

function renderParticles() {
  for (const particle of state.particles) {
    context.save();
    context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    context.fillStyle = particle.color;
    context.fillRect(particle.x, particle.y, particle.size, particle.size);
    context.restore();
  }
}

function renderPaddle() {
  const paddle = state.paddle;
  const gradient = context.createLinearGradient(paddle.x, 0, paddle.x + paddle.w, 0);
  gradient.addColorStop(0, '#22d3ee');
  gradient.addColorStop(1, '#818cf8');
  context.save();
  context.fillStyle = gradient;
  context.shadowColor = state.wideTimer > 0 ? '#a78bfa' : '#22d3ee';
  context.shadowBlur = state.wideTimer > 0 ? 24 : 16;
  roundedRectPath(paddle.x, paddle.y, paddle.w, paddle.h, 6);
  context.fill();
  context.restore();
}

function renderBalls() {
  for (const ball of state.balls) {
    context.save();
    context.fillStyle = '#f8fafc';
    context.shadowColor = '#22d3ee';
    context.shadowBlur = 16;
    context.beginPath();
    context.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    context.fill();
    context.restore();

    if (ball.stuck) {
      context.save();
      context.strokeStyle = 'rgba(248, 250, 252, 0.35)';
      context.setLineDash([4, 8]);
      context.beginPath();
      context.moveTo(ball.x, ball.y - 12);
      context.lineTo(ball.x, 110);
      context.stroke();
      context.restore();
    }
  }
}

function render() {
  context.setTransform(
    canvas.width / ARENA.width,
    0,
    0,
    canvas.height / ARENA.height,
    0,
    0,
  );
  context.clearRect(0, 0, ARENA.width, ARENA.height);
  renderBackground();
  renderBricks();
  renderPowerUps();
  renderParticles();
  renderPaddle();
  renderBalls();
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * ratio));
  canvas.height = Math.max(1, Math.round(rect.height * ratio));
}

function pointerX(event) {
  const rect = canvas.getBoundingClientRect();
  return ((event.clientX - rect.left) / rect.width) * ARENA.width;
}

function movePaddle(event) {
  if (state.mode !== 'playing') {
    return;
  }
  state.paddle.x = clamp(pointerX(event) - state.paddle.w / 2, 0, ARENA.width - state.paddle.w);
}

overlayButton.addEventListener('click', () => overlayAction());
pauseButton.addEventListener('click', togglePause);
launchButton.addEventListener('click', launch);
canvas.addEventListener('pointermove', movePaddle);
canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  movePaddle(event);
  if (state.balls.some((ball) => ball.stuck)) {
    launch();
  }
});

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  state.keys.add(event.code);
  if (event.code === 'Space') {
    launch();
  }
  if (event.code === 'KeyP') {
    togglePause();
  }
});
window.addEventListener('keyup', (event) => state.keys.delete(event.code));
window.addEventListener('resize', resizeCanvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.mode === 'playing') {
    togglePause();
  }
});

function frame(time) {
  const dt = state.lastTime ? Math.min((time - state.lastTime) / 1000, 0.033) : 0;
  state.lastTime = time;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

state.bricks = createBricks(state.level);
resetBall();
updateHud();
resizeCanvas();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
