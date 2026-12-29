"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const levelDisplay = document.getElementById("level-display");
const bpmDisplay = document.getElementById("bpm-display");
const beatDisplay = document.getElementById("beat-display");
const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");

const state = {
  level: 1,
  bpm: 90,
  beat: 0,
  running: false,
  title: "TEMPO TOWER",
  subtitle: "Press Start to Begin",
  beatTimer: 0,
  lastTime: 0,
  pulse: 0,
  rafId: null,
};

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

function render() {
  drawBackground();
  drawGlowingPlatforms();

  if (!state.running) {
    ctx.save();
    ctx.fillStyle = "rgba(9, 11, 26, 0.45)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.textAlign = "center";
    ctx.shadowColor = "#ff4fd8";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 52px system-ui, sans-serif";
    ctx.fillText(state.title, canvas.width / 2, canvas.height / 2 - 14);

    ctx.shadowColor = "#00f5ff";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#d8f8ff";
    ctx.font = "19px system-ui, sans-serif";
    ctx.fillText(state.subtitle, canvas.width / 2, canvas.height / 2 + 24);
    ctx.restore();
  }
}

function loop(timestamp) {
  if (!state.running) return;
  if (!state.lastTime) state.lastTime = timestamp;
  const dt = (timestamp - state.lastTime) / 1000;
  state.lastTime = timestamp;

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

  render();
  state.rafId = requestAnimationFrame(loop);
}

function startGame() {
  if (state.running) return;
  state.running = true;
  state.subtitle = "Running...";
  state.lastTime = 0;
  updateHud();
  state.rafId = requestAnimationFrame(loop);
}

function restartGame() {
  state.running = false;
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  state.level = 1;
  state.bpm = 90;
  state.beat = 0;
  state.beatTimer = 0;
  state.lastTime = 0;
  state.pulse = 0;
  state.subtitle = "Press Start to Begin";
  updateHud();
  render();
}

function init() {
  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", restartGame);
  updateHud();
  render();
}

init();
