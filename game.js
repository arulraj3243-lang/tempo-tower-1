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
};

function updateHud() {
  levelDisplay.textContent = `Level: ${state.level}`;
  bpmDisplay.textContent = `BPM: ${state.bpm}`;
  beatDisplay.textContent = `Beat: ${state.beat}`;
}

function render() {
  ctx.fillStyle = "#090b18";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle tower grid background
  ctx.strokeStyle = "rgba(125, 249, 255, 0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Center title text
  ctx.fillStyle = "#7df9ff";
  ctx.font = "bold 48px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(state.title, canvas.width / 2, canvas.height / 2 - 14);

  ctx.fillStyle = "#b7c0e0";
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillText(state.subtitle, canvas.width / 2, canvas.height / 2 + 24);
}

function startGame() {
  if (state.running) return;
  state.running = true;
  state.subtitle = "Running...";
  updateHud();
  render();
}

function restartGame() {
  state.running = false;
  state.level = 1;
  state.bpm = 90;
  state.beat = 0;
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
