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
  } else {
    // Gentle ambient pulse on the start screen
    state.pulse = 0.25 + Math.sin(state.elapsed * 2.5) * 0.15;
  }
}

function render() {
  drawBackground();
  drawGlowingPlatforms();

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
  updateHud();
}

function handleKeyDown(e) {
  if (state.mode === "start" && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    startGame();
  }
}

function init() {
  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", restartGame);
  window.addEventListener("keydown", handleKeyDown);
  updateHud();
  state.rafId = requestAnimationFrame(gameLoop);
}

init();
