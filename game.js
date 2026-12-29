"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const levelDisplay = document.getElementById("level-display");
const bpmDisplay = document.getElementById("bpm-display");
const beatDisplay = document.getElementById("beat-display");
const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");

const state = {
  mode: "start", // "start" | "playing"
  level: 1,
  bpm: 90,
  beat: 0,
  running: false,
  title: "TEMPO TOWER",
  subtitle: "Climb in sync with the beat!",
  beatTimer: 0,
  lastTime: 0,
  elapsed: 0,
  pulse: 0,
  rafId: null,
};

const GRAVITY = 1350;
const MOVE_SPEED = 270;
const JUMP_SPEED = -580;

const keys = {
  left: false,
  right: false,
};

const player = {
  x: 184,
  y: 472,
  w: 32,
  h: 48,
  vx: 0,
  vy: 0,
  grounded: true,
  facing: 1,
  animState: "idle", // "idle" | "jump" | "fall"
  scaleX: 1,
  scaleY: 1,
  trail: [],
};

function resetPlayer() {
  player.x = 184;
  player.y = 472;
  player.vx = 0;
  player.vy = 0;
  player.grounded = true;
  player.facing = 1;
  player.animState = "idle";
  player.scaleX = 1;
  player.scaleY = 1;
  player.trail = [];
}

const platforms = [
  { x: 110, y: 520, w: 180, h: 18, color: "#00f5ff" },
  { x: 330, y: 440, w: 170, h: 18, color: "#ff4fd8" },
  { x: 520, y: 360, w: 165, h: 18, color: "#ffd166" },
  { x: 260, y: 280, w: 175, h: 18, color: "#5dff9e" },
  { x: 460, y: 200, w: 170, h: 18, color: "#ff7b54" },
  { x: 170, y: 125, w: 190, h: 18, color: "#b16cff" },
];

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, "#1c0f3f");
  grad.addColorStop(0.5, "#111a42");
  grad.addColorStop(1, "#090b1a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Colourful rhythm bars along the bottom
  const barCount = 16;
  const barW = canvas.width / barCount;
  for (let i = 0; i < barCount; i++) {
    const wave = Math.sin(i * 0.65 + state.beat * 0.9) * 0.5 + 0.5;
    const h = 24 + wave * (36 + state.pulse * 32);
    const hue = (i * 22 + state.beat * 18) % 360;
    ctx.fillStyle = `hsla(${hue}, 90%, 60%, 0.16)`;
    ctx.fillRect(i * barW + 4, canvas.height - h, barW - 8, h);
  }

  // Subtle glowing grid
  ctx.strokeStyle = `rgba(125, 249, 255, ${0.06 + state.pulse * 0.06})`;
  ctx.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function drawGlowingPlatforms() {
  platforms.forEach((p, idx) => {
    const beatBoost = (state.beat + idx) % 2 === 0 ? state.pulse : state.pulse * 0.35;
    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 14 + beatBoost * 18;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 8);
    ctx.fill();

    // Bright top highlight strip
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.roundRect(p.x + 10, p.y + 3, p.w - 20, 4, 2);
    ctx.fill();
    ctx.restore();
  });
}

function updateHud() {
  levelDisplay.textContent = `Level: ${state.level}`;
  bpmDisplay.textContent = `BPM: ${state.bpm}`;
  beatDisplay.textContent = `Beat: ${state.beat}`;
}

function drawStartScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(9, 11, 26, 0.62)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Card panel
  const panelW = 540;
  const panelH = 340;
  const panelX = (canvas.width - panelW) / 2;
  const panelY = (canvas.height - panelH) / 2;

  ctx.fillStyle = "rgba(22, 18, 52, 0.88)";
  ctx.strokeStyle = "rgba(125, 249, 255, 0.65)";
  ctx.lineWidth = 2;
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.stroke();

  // Title
  ctx.textAlign = "center";
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 46px system-ui, sans-serif";
  ctx.fillText(state.title, canvas.width / 2, panelY + 70);

  // Subtitle
  ctx.shadowColor = "#00f5ff";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#9ff7ff";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText(state.subtitle, canvas.width / 2, panelY + 104);

  // Instructions
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 16px system-ui, sans-serif";
  ctx.fillText("INSTRUCTIONS", canvas.width / 2, panelY + 148);

  const lines = [
    "• Use Arrow Keys / A & D to move between platforms",
    "• Press Space / W / Up on the beat to jump higher",
    "• Level 1: Learn the basic rhythm mechanics",
    "• Level 2: Environmental switches & resource limits",
    "• Level 3: Complex platforms & faster tempo",
  ];

  ctx.fillStyle = "#e6ecff";
  ctx.font = "15px system-ui, sans-serif";
  lines.forEach((line, i) => {
    ctx.fillText(line, canvas.width / 2, panelY + 180 + i * 26);
  });

  // Start prompt
  ctx.fillStyle = "#5dff9e";
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.fillText("Click Start or press Enter to begin", canvas.width / 2, panelY + 314);
  ctx.restore();
}

function updatePlayer(dt) {
  // Horizontal input
  let moveDir = 0;
  if (keys.left) moveDir -= 1;
  if (keys.right) moveDir += 1;
  player.vx = moveDir * MOVE_SPEED;
  if (moveDir !== 0) player.facing = moveDir;

  // Apply physics
  const prevBottom = player.y + player.h;
  player.x += player.vx * dt;
  player.vy += GRAVITY * dt;
  player.y += player.vy * dt;

  // Keep player inside canvas horizontally
  if (player.x < 12) player.x = 12;
  if (player.x + player.w > canvas.width - 12) player.x = canvas.width - 12 - player.w;

  // One-way collision with glowing platforms
  const wasGrounded = player.grounded;
  player.grounded = false;
  if (player.vy >= 0) {
    for (const p of platforms) {
      const overlapsX = player.x + player.w - 4 > p.x && player.x + 4 < p.x + p.w;
      const crossedTop = prevBottom <= p.y + 8 && player.y + player.h >= p.y;
      if (overlapsX && crossedTop) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.grounded = true;
        break;
      }
    }
  }

  // Floor safety net
  const floorY = canvas.height - 22;
  if (player.y + player.h >= floorY) {
    player.y = floorY - player.h;
    player.vy = 0;
    player.grounded = true;
  }

  // Update animation state & squash-stretch
  if (!wasGrounded && player.grounded) {
    // Landing squash
    player.scaleX = 1.28;
    player.scaleY = 0.74;
    player.animState = "idle";
  } else if (player.grounded) {
    player.animState = "idle";
    player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
    player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);
  } else if (player.vy < 0) {
    player.animState = "jump";
    player.scaleX += (0.82 - player.scaleX) * Math.min(1, dt * 12);
    player.scaleY += (1.22 - player.scaleY) * Math.min(1, dt * 12);
  } else {
    player.animState = "fall";
    player.scaleX += (1.1 - player.scaleX) * Math.min(1, dt * 10);
    player.scaleY += (0.92 - player.scaleY) * Math.min(1, dt * 10);
  }

  // Trail particles when jumping or falling
  if (!player.grounded) {
    player.trail.push({
      x: player.x + player.w / 2,
      y: player.y + player.h / 2,
      alpha: 0.55,
      color: player.animState === "jump" ? "#00f5ff" : "#ff4fd8",
    });
    if (player.trail.length > 8) player.trail.shift();
  }
  for (let i = player.trail.length - 1; i >= 0; i--) {
    player.trail[i].alpha -= dt * 2.4;
    if (player.trail[i].alpha <= 0) player.trail.splice(i, 1);
  }
}

function drawPlayer() {
  // Motion trail during jump/fall
  for (const t of player.trail) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.alpha);
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const cx = player.x + player.w / 2;
  const bottomY = player.y + player.h;
  const idleBob = player.grounded ? state.pulse * -3 : 0;

  ctx.save();
  ctx.translate(cx, bottomY + idleBob);
  ctx.scale(player.scaleX * player.facing, player.scaleY);

  // Flowing scarf/ribbon reacting to jump/fall
  const scarfLift = player.animState === "jump" ? 12 : player.animState === "fall" ? -14 : 2;
  ctx.strokeStyle = "#ff4fd8";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -26);
  ctx.quadraticCurveTo(-18, -24 + scarfLift, -26, -18 + scarfLift * 1.15);
  ctx.stroke();

  // Legs (animated pose for jump / fall / idle)
  ctx.strokeStyle = "#00f5ff";
  ctx.lineWidth = 5;
  if (player.animState === "jump") {
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(-10, -2);
    ctx.moveTo(6, -12);
    ctx.lineTo(10, -5);
    ctx.stroke();
  } else if (player.animState === "fall") {
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(-12, -3);
    ctx.moveTo(6, -12);
    ctx.lineTo(12, -3);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(-6, 0);
    ctx.moveTo(6, -12);
    ctx.lineTo(6, 0);
    ctx.stroke();
  }

  // Body
  ctx.shadowColor = player.animState === "jump" ? "#00f5ff" : player.animState === "fall" ? "#ff4fd8" : "#5dff9e";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#1c2248";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-13, -32, 26, 22, 7);
  ctx.fill();
  ctx.stroke();

  // Arms (raised when jumping, spread when falling)
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 4;
  if (player.animState === "jump") {
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.lineTo(-20, -38);
    ctx.moveTo(12, -24);
    ctx.lineTo(20, -38);
    ctx.stroke();
  } else if (player.animState === "fall") {
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.lineTo(-22, -32);
    ctx.moveTo(12, -24);
    ctx.lineTo(22, -32);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.lineTo(-17, -15);
    ctx.moveTo(12, -24);
    ctx.lineTo(17, -15);
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = "#7df9ff";
  ctx.beginPath();
  ctx.arc(0, -41, 10, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (shift up when jumping, down when falling)
  const eyeY = player.animState === "jump" ? -44 : player.animState === "fall" ? -38 : -41;
  ctx.fillStyle = "#090b1a";
  ctx.beginPath();
  ctx.arc(4, eyeY, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function update(dt) {
  state.elapsed += dt;

  if (state.mode === "playing") {
    const beatInterval = 60 / state.bpm;
    state.beatTimer += dt;
    if (state.beatTimer >= beatInterval) {
      state.beatTimer -= beatInterval;
      state.beat += 1;
      state.pulse = 1;
      updateHud();
    } else {
      state.pulse = Math.max(0, state.pulse - dt * 2.8);
    }

    updatePlayer(dt);
  } else {
    // Gentle ambient pulse on the start screen
    state.pulse = 0.25 + Math.sin(state.elapsed * 2.5) * 0.15;
  }
}

function render() {
  drawBackground();
  drawGlowingPlatforms();
  drawPlayer();

  if (state.mode === "start") {
    drawStartScreen();
  }
}

function gameLoop(timestamp) {
  if (!state.lastTime) state.lastTime = timestamp;
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;

  update(dt);
  render();
  state.rafId = requestAnimationFrame(gameLoop);
}

function startGame() {
  if (state.mode === "playing") return;
  state.mode = "playing";
  state.running = true;
  state.beatTimer = 0;
  state.pulse = 1;
  resetPlayer();
  updateHud();
}

function restartGame() {
  state.mode = "start";
  state.running = false;
  state.level = 1;
  state.bpm = 90;
  state.beat = 0;
  state.beatTimer = 0;
  state.pulse = 0;
  keys.left = false;
  keys.right = false;
  resetPlayer();
  updateHud();
}

function triggerJump() {
  if (state.mode !== "playing" || !player.grounded) return;
  player.vy = JUMP_SPEED;
  player.grounded = false;
  player.animState = "jump";
  player.scaleX = 0.78;
  player.scaleY = 1.28;
}

function handleKeyDown(e) {
  if (state.mode === "start" && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    startGame();
    return;
  }

  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = true;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = true;
  } else if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
    e.preventDefault();
    triggerJump();
  }
}

function handleKeyUp(e) {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = false;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = false;
  }
}

function init() {
  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", restartGame);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  updateHud();
  state.rafId = requestAnimationFrame(gameLoop);
}

init();
