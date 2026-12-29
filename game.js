"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const levelDisplay = document.getElementById("level-display");
const bpmDisplay = document.getElementById("bpm-display");
const beatDisplay = document.getElementById("beat-display");
const scoreDisplay = document.getElementById("score-display");
const comboDisplay = document.getElementById("combo-display");
const timingDisplay = document.getElementById("timing-display");
const energyDisplay = document.getElementById("energy-display");
const progressDisplay = document.getElementById("progress-display");
const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");

const state = {
  mode: "start", // "start" | "playing" | "paused" | "gameOver" | "levelComplete" | "victory"
  level: 1,
  unlockedLevel: 1,
  completedLevels: [],
  bestScore: 0,
  bestCombo: 0,
  bpm: 75,
  beat: 0,
  measureBeat: 1,
  measureLength: 4,
  beatPhase: 0,
  beatTime: 0,
  tempoSeqIndex: 0,
  tempoNotice: "",
  tempoNoticeTimer: 0,
  score: 0,
  combo: 0,
  maxCombo: 0,
  energy: null, // null = unlimited (Level 1), number = limited (Level 2+)
  maxEnergy: null,
  muted: false,
  timingText: "",
  timingColor: "#ffffff",
  timingTimer: 0,
  running: false,
  title: "TEMPO TOWER",
  subtitle: "Climb in sync with the beat!",
  beatTimer: 0,
  lastTime: 0,
  elapsed: 0,
  pulse: 0,
  rafId: null,
  cameraY: 0,
  altitude: 0,
  maxAltitude: 0,
  coyoteTimer: 0,
  jumpBufferTimer: 0,
  reachedSummit: false,
};

let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playBeatSound(beatIndex) {
  if (state.muted || !audioCtx || audioCtx.state !== "running") return;

  const now = audioCtx.currentTime;
  const isDownbeat = beatIndex % 4 === 0;

  // Kick / downbeat pulse
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = isDownbeat ? "sine" : "triangle";
  osc.frequency.setValueAtTime(isDownbeat ? 150 : 220, now);
  osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 48 : 95, now + 0.11);

  gain.gain.setValueAtTime(isDownbeat ? 0.24 : 0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.14);

  // Simple melodic bass note cycling every 4 beats
  const bassNotes = [110, 130.81, 146.83, 164.81];
  const noteOsc = audioCtx.createOscillator();
  const noteGain = audioCtx.createGain();
  noteOsc.type = "sine";
  noteOsc.frequency.setValueAtTime(bassNotes[beatIndex % bassNotes.length], now);
  noteGain.gain.setValueAtTime(0.06, now);
  noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  noteOsc.connect(noteGain);
  noteGain.connect(audioCtx.destination);
  noteOsc.start(now);
  noteOsc.stop(now + 0.24);
}

function evaluateBeatTiming() {
  const phase = state.beatPhase; // 0..1 within current beat
  const distToBeat = Math.min(phase, 1 - phase);
  const tight = LEVEL_CONFIGS[state.level] && LEVEL_CONFIGS[state.level].tightTiming;
  const perfectWindow = tight ? 0.1 : 0.12;
  const earlyThreshold = tight ? 0.78 : 0.72;
  const lateThreshold = tight ? 0.22 : 0.28;

  let result = "missed";
  if (distToBeat <= perfectWindow) {
    result = "perfect";
    state.timingColor = "#5dff9e";
    state.timingTimer = 0.85;
    state.combo += 1;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    const bonus = state.combo >= 5 ? Math.floor(state.combo / 5) * 50 : 0;
    const gained = 100 + bonus;
    state.score += gained;
    state.timingText = bonus > 0 ? `PERFECT! +${gained}` : `PERFECT! +100`;
  } else if (phase >= earlyThreshold) {
    result = "good";
    state.timingColor = "#ffd166";
    state.timingTimer = 0.75;
    state.combo += 1;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    const bonus = state.combo >= 5 ? Math.floor(state.combo / 5) * 25 : 0;
    const gained = 50 + bonus;
    state.score += gained;
    state.timingText = bonus > 0 ? `GOOD · EARLY +${gained}` : `GOOD · EARLY +50`;
  } else if (phase <= lateThreshold) {
    result = "good";
    state.timingColor = "#ffd166";
    state.timingTimer = 0.75;
    state.combo += 1;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    const bonus = state.combo >= 5 ? Math.floor(state.combo / 5) * 25 : 0;
    const gained = 50 + bonus;
    state.score += gained;
    state.timingText = bonus > 0 ? `GOOD · LATE +${gained}` : `GOOD · LATE +50`;
  } else {
    state.timingText = "MISSED";
    state.timingColor = "#ff5a79";
    state.timingTimer = 0.65;
    state.combo = 0;
  }

  state.timingPopY = player.y - 16;
  state.timingPopX = player.x + player.w / 2;
  updateHud();
  return result;
}

function drawBeatTracker() {
  const barW = 300;
  const barH = 18;
  const barX = (canvas.width - barW) / 2;
  const barY = canvas.height - 34;
  const centerX = canvas.width / 2;

  ctx.save();
  // Track background
  ctx.fillStyle = "rgba(9, 11, 26, 0.78)";
  ctx.strokeStyle = "rgba(125, 249, 255, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 9);
  ctx.fill();
  ctx.stroke();

  // Converging beat markers
  const offset = (1 - state.beatPhase) * (barW / 2 - 12);
  ctx.fillStyle = "#ff4fd8";
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(centerX - offset, barY + barH / 2, 5, 0, Math.PI * 2);
  ctx.arc(centerX + offset, barY + barH / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  // Center target ring
  ctx.shadowColor = "#00f5ff";
  ctx.shadowBlur = 12 + state.pulse * 12;
  ctx.strokeStyle = state.pulse > 0.4 ? "#5dff9e" : "#00f5ff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(centerX, barY + barH / 2, 8 + state.pulse * 3, 0, Math.PI * 2);
  ctx.stroke();

  // BPM + beat count + mute hint
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#d6e0ff";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`BPM ${state.bpm}  •  Beat ${state.measureBeat}/${state.measureLength}`, barX, barY - 7);
  ctx.textAlign = "right";
  ctx.fillStyle = state.muted ? "#ff7b54" : "#9ff7ff";
  ctx.fillText(state.muted ? "MUTED (M)" : "AUDIO ON (M)", barX + barW, barY - 7);

  if (state.tempoNoticeTimer > 0) {
    ctx.globalAlpha = Math.min(1, state.tempoNoticeTimer * 1.5);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff4fd8";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(state.tempoNotice, centerX, barY - 46);
    ctx.globalAlpha = 1;
  }

  // Jump timing feedback above beat bar
  if (state.timingTimer > 0) {
    ctx.globalAlpha = Math.min(1, state.timingTimer * 2);
    ctx.textAlign = "center";
    ctx.shadowColor = state.timingColor;
    ctx.shadowBlur = 10;
    ctx.fillStyle = state.timingColor;
    ctx.font = "bold 15px system-ui, sans-serif";
    ctx.fillText(state.timingText, centerX, barY - 26);
  }
  ctx.restore();
}

function drawTimingPopup() {
  if (state.timingTimer <= 0 || state.timingPopX === undefined) return;
  const rise = (0.85 - state.timingTimer) * 32;
  const drawY = state.timingPopY - state.cameraY - rise;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.timingTimer * 1.8);
  ctx.textAlign = "center";
  ctx.shadowColor = state.timingColor;
  ctx.shadowBlur = 12;
  ctx.fillStyle = state.timingColor;
  ctx.font = "bold 16px system-ui, sans-serif";
  ctx.fillText(state.timingText, state.timingPopX, drawY);
  ctx.restore();
}

const GRAVITY = 1350;
const MOVE_SPEED = 270;
const JUMP_SPEED = -610;
const COYOTE_TIME = 0.12;
const JUMP_BUFFER_TIME = 0.12;

const keys = {
  left: false,
  right: false,
};

const player = {
  x: 384,
  y: 482,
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
  landingFlash: 0,
};

const STORAGE_KEY = "tempoTowerProgress";

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (typeof saved.unlockedLevel === "number") {
      state.unlockedLevel = Math.max(1, saved.unlockedLevel);
    }
    if (Array.isArray(saved.completedLevels)) {
      state.completedLevels = saved.completedLevels.filter((n) => typeof n === "number");
    }
    if (typeof saved.bestScore === "number") state.bestScore = saved.bestScore;
    if (typeof saved.bestCombo === "number") state.bestCombo = saved.bestCombo;
  } catch (_) {
    // Ignore storage errors
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        unlockedLevel: state.unlockedLevel,
        completedLevels: state.completedLevels,
        bestScore: state.bestScore,
        bestCombo: state.bestCombo,
      })
    );
  } catch (_) {
    // Ignore storage errors
  }
}

function getComboAchievement(maxCombo) {
  if (maxCombo >= 10) return "Rhythm Master";
  if (maxCombo >= 5) return "Beat Keeper";
  if (maxCombo >= 2) return "Steady Climber";
  return "First Steps";
}

function completeCurrentLevel() {
  if (state.mode === "levelComplete" || state.mode === "victory") return;
  state.reachedSummit = true;
  state.running = false;
  keys.left = false;
  keys.right = false;

  if (!state.completedLevels.includes(state.level)) {
    state.completedLevels.push(state.level);
    state.completedLevels.sort((a, b) => a - b);
  }
  if (state.score > state.bestScore) state.bestScore = state.score;
  if (state.maxCombo > state.bestCombo) state.bestCombo = state.maxCombo;
  if (state.level === 1 && state.unlockedLevel < 2) {
    state.unlockedLevel = 2;
  } else if (state.level === 2 && state.unlockedLevel < 3) {
    state.unlockedLevel = 3;
  }

  state.mode = state.level === 3 ? "victory" : "levelComplete";
  saveProgress();
  updateHud();
}

function drawVictoryScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(9, 11, 26, 0.78)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const panelW = 540;
  const panelH = 350;
  const panelX = (canvas.width - panelW) / 2;
  const panelY = (canvas.height - panelH) / 2;

  ctx.fillStyle = "rgba(22, 16, 56, 0.95)";
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 3;
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 28;
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelW, panelH, 18);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.fillText("VICTORY!", canvas.width / 2, panelY + 62);

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#9ff7ff";
  ctx.font = "17px system-ui, sans-serif";
  ctx.fillText("You conquered all of Tempo Tower!", canvas.width / 2, panelY + 94);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillText(`Total Score: ${state.score}`, canvas.width / 2, panelY + 144);

  ctx.fillStyle = "#d6e0ff";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText(`Best Score: ${state.bestScore}`, canvas.width / 2, panelY + 172);

  const levelsText = state.completedLevels.length
    ? state.completedLevels.join(", ")
    : "3";
  ctx.fillStyle = "#ff4fd8";
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillText(
    `Completed Levels: ${levelsText} (${state.completedLevels.length}/3)`,
    canvas.width / 2,
    panelY + 212
  );

  const achievement = getComboAchievement(state.bestCombo);
  ctx.fillStyle = "#5dff9e";
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillText(
    `Best Combo: ${state.bestCombo}  •  ${achievement}`,
    canvas.width / 2,
    panelY + 246
  );

  ctx.fillStyle = "#9ff7ff";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText("All progress & unlocked levels saved!", canvas.width / 2, panelY + 282);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("Press R or click Restart to play again", canvas.width / 2, panelY + 318);
  ctx.restore();
}

function drawLevelCompleteScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(9, 11, 26, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const panelW = 500;
  const panelH = 320;
  const panelX = (canvas.width - panelW) / 2;
  const panelY = (canvas.height - panelH) / 2;

  ctx.fillStyle = "rgba(22, 18, 52, 0.94)";
  ctx.strokeStyle = "rgba(255, 209, 102, 0.85)";
  ctx.lineWidth = 2.5;
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.shadowColor = "#ff4fd8";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.fillText(`LEVEL ${state.level} COMPLETE!`, canvas.width / 2, panelY + 62);

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#9ff7ff";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Awesome climb! You mastered the rhythm!", canvas.width / 2, panelY + 96);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${state.score}`, canvas.width / 2, panelY + 144);

  ctx.fillStyle = "#d6e0ff";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText(`Best Score: ${state.bestScore}`, canvas.width / 2, panelY + 172);

  const achievement = getComboAchievement(state.maxCombo);
  ctx.fillStyle = "#5dff9e";
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillText(`Max Combo: ${state.maxCombo}  •  ${achievement}`, canvas.width / 2, panelY + 210);

  if (state.level === 1 && state.unlockedLevel >= 2) {
    ctx.fillStyle = "#ff4fd8";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.fillText("Level 2 Unlocked! (Progress Saved)", canvas.width / 2, panelY + 248);
    ctx.fillStyle = "#e6ecff";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Press Enter / Space for Level 2  •  R to Restart", canvas.width / 2, panelY + 290);
  } else if (state.level === 2 && state.unlockedLevel >= 3) {
    ctx.fillStyle = "#ff4fd8";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.fillText("Level 3 Unlocked! (Progress Saved)", canvas.width / 2, panelY + 248);
    ctx.fillStyle = "#e6ecff";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Press Enter / Space for Level 3  •  R to Restart", canvas.width / 2, panelY + 290);
  } else if (state.level === 3) {
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 17px system-ui, sans-serif";
    ctx.fillText("ALL LEVELS COMPLETE! You conquered Tempo Tower!", canvas.width / 2, panelY + 248);
    ctx.fillStyle = "#e6ecff";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Press R or click Restart to play again", canvas.width / 2, panelY + 290);
  } else {
    ctx.fillStyle = "#e6ecff";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Press R or click Restart to play again", canvas.width / 2, panelY + 290);
  }
  ctx.restore();
}

function resetPlayer() {
  player.x = 384;
  player.y = 482;
  player.vx = 0;
  player.vy = 0;
  player.grounded = true;
  player.facing = 1;
  player.animState = "idle";
  player.scaleX = 1;
  player.scaleY = 1;
  player.trail = [];
  player.landingFlash = 0;
  state.cameraY = 0;
  state.altitude = 0;
  state.maxAltitude = 0;
  state.coyoteTimer = COYOTE_TIME;
  state.jumpBufferTimer = 0;
  state.reachedSummit = false;
}

const LEVEL_CONFIGS = {
  1: {
    bpm: 75,
    platforms: [
      { x: 220, y: 530, w: 360, h: 20, color: "#00f5ff", label: "START", hint: "1. Jump with Space / W / ↑" },
      { x: 120, y: 448, w: 220, h: 18, color: "#5dff9e", hint: "2. Jump when the ring pulses!" },
      { x: 460, y: 366, w: 220, h: 18, color: "#5dff9e", hint: "3. Keep the rhythm for combos" },
      { x: 270, y: 284, w: 260, h: 18, color: "#ffd166", baseX: 270, moveAmp: 50, beatsPerCycle: 6, phase: 0, dx: 0, hint: "4. Gently moving beat platform" },
      { x: 110, y: 202, w: 210, h: 18, color: "#ff4fd8", baseX: 110, moveAmp: 40, beatsPerCycle: 4, phase: 0, dx: 0 },
      { x: 480, y: 202, w: 210, h: 18, color: "#ff4fd8", baseX: 480, moveAmp: 40, beatsPerCycle: 4, phase: Math.PI, dx: 0 },
      { x: 280, y: 120, w: 240, h: 18, color: "#b16cff", hint: "5. Almost there!" },
      { x: 250, y: 34, w: 300, h: 20, color: "#ffd166", isGoal: true, label: "LEVEL 1 SUMMIT" },
    ],
  },
  2: {
    bpm: 105,
    maxEnergy: 12,
    switches: [
      { id: "bridge", x: 140, y: 416, r: 16, active: false, colorOff: "#ff5a79", colorOn: "#5dff9e", label: "BRIDGE" },
      { id: "turbo", x: 615, y: 248, r: 16, active: false, colorOff: "#ffd166", colorOn: "#00f5ff", label: "SLOW" },
    ],
    platforms: [
      { x: 270, y: 530, w: 260, h: 20, color: "#00f5ff", label: "LEVEL 2 START" },
      { x: 80, y: 446, w: 145, h: 18, color: "#ff4fd8", baseX: 80, moveAmp: 0, beatsPerCycle: 4, phase: 0, dx: 0 },
      { x: 560, y: 446, w: 145, h: 18, color: "#ff4fd8", baseX: 560, moveAmp: 60, beatsPerCycle: 4, phase: Math.PI, dx: 0 },
      { x: 325, y: 362, w: 135, h: 18, color: "#ffd166", baseX: 325, moveAmp: 125, beatsPerCycle: 3, phase: 0, dx: 0, switchId: "bridge", active: false },
      { x: 110, y: 278, w: 130, h: 18, color: "#5dff9e", baseX: 110, moveAmp: 75, beatsPerCycle: 2, phase: Math.PI / 2, dx: 0 },
      { x: 550, y: 278, w: 130, h: 18, color: "#5dff9e", baseX: 550, moveAmp: 0, beatsPerCycle: 2, phase: -Math.PI / 2, dx: 0 },
      { x: 320, y: 194, w: 140, h: 18, color: "#ff7b54", baseX: 320, moveAmp: 140, beatsPerCycle: 2, speedSwitchId: "turbo", phase: 0, dx: 0 },
      { x: 95, y: 110, w: 125, h: 18, color: "#b16cff", baseX: 95, moveAmp: 55, beatsPerCycle: 2, phase: 0, dx: 0 },
      { x: 575, y: 110, w: 125, h: 18, color: "#00f5ff", baseX: 575, moveAmp: 55, beatsPerCycle: 2, phase: Math.PI, dx: 0 },
      { x: 290, y: 26, w: 220, h: 20, color: "#ffd166", isGoal: true, label: "LEVEL 2 SUMMIT" },
    ],
  },
  3: {
    bpm: 128,
    tempoSequence: [128, 148, 118, 160],
    alternatingMeters: [4, 3],
    maxEnergy: 10,
    tightTiming: true,
    switches: [
      { id: "gate3", x: 645, y: 416, r: 16, active: false, colorOff: "#ff5a79", colorOn: "#5dff9e", label: "GATE" },
      { id: "slow3", x: 135, y: 162, r: 16, active: false, colorOff: "#ffd166", colorOn: "#00f5ff", label: "SLOW" },
    ],
    platforms: [
      { x: 290, y: 530, w: 220, h: 20, color: "#00f5ff", label: "LEVEL 3 START" },
      { x: 95, y: 446, w: 120, h: 18, color: "#ff4fd8", baseX: 95, moveAmp: 65, beatsPerCycle: 2, phase: 0, dx: 0 },
      { x: 590, y: 446, w: 115, h: 18, color: "#ff4fd8", baseX: 590, moveAmp: 0, beatsPerCycle: 2, phase: 0, dx: 0 },
      { x: 335, y: 362, w: 120, h: 18, color: "#ffd166", baseX: 335, moveAmp: 155, beatsPerCycle: 2, phase: Math.PI / 2, dx: 0, switchId: "gate3", active: false },
      { x: 105, y: 278, w: 115, h: 18, color: "#5dff9e", baseX: 105, moveAmp: 85, beatsPerCycle: 2, phase: 0, dx: 0 },
      { x: 565, y: 278, w: 115, h: 18, color: "#5dff9e", baseX: 565, moveAmp: 85, beatsPerCycle: 2, phase: Math.PI, dx: 0 },
      { x: 80, y: 192, w: 115, h: 18, color: "#ff7b54", baseX: 80, moveAmp: 0, beatsPerCycle: 2, phase: 0, dx: 0 },
      { x: 350, y: 106, w: 120, h: 18, color: "#b16cff", baseX: 350, moveAmp: 165, beatsPerCycle: 2, speedSwitchId: "slow3", phase: 0, dx: 0 },
      { x: 110, y: 20, w: 115, h: 18, color: "#00f5ff", baseX: 110, moveAmp: 75, beatsPerCycle: 3, phase: Math.PI / 2, dx: 0 },
      { x: 560, y: 20, w: 115, h: 18, color: "#00f5ff", baseX: 560, moveAmp: 75, beatsPerCycle: 3, phase: -Math.PI / 2, dx: 0 },
      { x: 335, y: -64, w: 120, h: 18, color: "#ff4fd8", baseX: 335, moveAmp: 145, beatsPerCycle: 2, phase: Math.PI, dx: 0 },
      { x: 300, y: -146, w: 200, h: 20, color: "#ffd166", isGoal: true, label: "TOWER SUMMIT" },
    ],
  },
};

let platforms = LEVEL_CONFIGS[1].platforms.map((p) => ({ ...p }));
let switches = [];

function loadLevel(levelNum) {
  const cfg = LEVEL_CONFIGS[levelNum] || LEVEL_CONFIGS[1];
  state.level = LEVEL_CONFIGS[levelNum] ? levelNum : 1;
  state.bpm = cfg.bpm;
  state.maxEnergy = typeof cfg.maxEnergy === "number" ? cfg.maxEnergy : null;
  state.energy = state.maxEnergy;
  platforms = cfg.platforms.map((p) => ({ ...p }));
  switches = (cfg.switches || []).map((s) => ({ ...s }));
  state.beatTimer = 0;
  state.beatPhase = 0;
  state.beatTime = 0;
  state.measureBeat = 1;
  state.measureLength = cfg.alternatingMeters ? cfg.alternatingMeters[0] : 4;
  state.tempoSeqIndex = 0;
  state.tempoNotice = "";
  state.tempoNoticeTimer = 0;
  state.timingText = "";
  state.timingTimer = 0;
  resetPlayer();
  updateHud();
}

function playSwitchSound() {
  if (state.muted || !audioCtx || audioCtx.state !== "running") return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

function updateSwitches() {
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;

  for (const sw of switches) {
    if (sw.active) continue;
    const dist = Math.hypot(px - sw.x, py - sw.y);
    if (dist <= sw.r + 22) {
      sw.active = true;
      playSwitchSound();
      // Activate platforms linked to this switch
      for (const p of platforms) {
        if (p.switchId === sw.id) p.active = true;
      }
      state.timingText = `${sw.label} SWITCH ON!`;
      state.timingColor = sw.colorOn;
      state.timingTimer = 1.0;
      state.timingPopX = sw.x;
      state.timingPopY = sw.y - 24;
    }
  }
}

function drawSwitches() {
  for (const sw of switches) {
    const drawY = sw.y - state.cameraY;
    const color = sw.active ? sw.colorOn : sw.colorOff;

    ctx.save();
    // Base pedestal
    ctx.fillStyle = "#1c2248";
    ctx.fillRect(sw.x - 14, drawY + 6, 28, 6);

    // Pulsing outer ring
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.45 + state.pulse * 0.45;
    ctx.beginPath();
    ctx.arc(sw.x, drawY, sw.r + 4 + state.pulse * 5, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing orb
    ctx.globalAlpha = 1;
    ctx.shadowColor = color;
    ctx.shadowBlur = sw.active ? 20 : 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sw.x, drawY, sw.r - 4, 0, Math.PI * 2);
    ctx.fill();

    // Status label
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${sw.label}: ${sw.active ? "ON" : "OFF"}`, sw.x, drawY - sw.r - 6);
    ctx.restore();
  }
}

function updatePlatforms(beatTime) {
  for (const p of platforms) {
    if (p.moveAmp && p.beatsPerCycle) {
      const prevX = p.x;
      let cycle = p.beatsPerCycle;
      if (p.speedSwitchId) {
        const sw = switches.find((s) => s.id === p.speedSwitchId);
        if (sw && sw.active) cycle = p.beatsPerCycle * 2; // Slowed down when switch is ON
      }
      const angle = (beatTime / cycle) * Math.PI * 2 + (p.phase || 0);
      p.x = p.baseX + Math.sin(angle) * p.moveAmp;
      // Keep inside canvas horizontally
      if (p.x < 12) p.x = 12;
      if (p.x + p.w > canvas.width - 12) p.x = canvas.width - 12 - p.w;
      p.dx = p.x - prevX;
    } else {
      p.dx = 0;
    }
  }
}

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
    const drawY = p.y - state.cameraY;
    if (drawY < -60 || drawY > canvas.height + 60) return;

    const isInactive = p.switchId && !p.active;
    const beatBoost = (state.beat + idx) % 2 === 0 ? state.pulse : state.pulse * 0.35;
    ctx.save();
    if (isInactive) {
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.roundRect(p.x, drawY, p.w, p.h, 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("LOCKED (HIT SWITCH)", p.x + p.w / 2, drawY - 6);
      ctx.restore();
      return;
    }

    ctx.shadowColor = p.color;
    ctx.shadowBlur = (p.isGoal ? 22 : 14) + beatBoost * 18;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(p.x, drawY, p.w, p.h, 8);
    ctx.fill();

    // Bright top highlight strip
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.roundRect(p.x + 10, drawY + 3, p.w - 20, 4, 2);
    ctx.fill();

    if (p.label) {
      ctx.fillStyle = p.isGoal ? "#ffd166" : "rgba(255, 255, 255, 0.78)";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.label, p.x + p.w / 2, drawY - 8);
    }

    if (p.hint && state.mode === "playing" && !state.reachedSummit) {
      ctx.fillStyle = "rgba(159, 247, 255, 0.9)";
      ctx.font = "12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.hint, p.x + p.w / 2, drawY + p.h + 16);
    }

    if (p.isGoal) {
      // Glowing summit beacon
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.4 + state.pulse * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x + p.w / 2, drawY - 26, 12 + state.pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  });

  // Visual guide indicator pointing toward the next platform above the player
  if (state.mode === "playing" && !state.reachedSummit) {
    const nextPlat = platforms.find((p) => p.y < player.y - 10);
    if (nextPlat) {
      const targetX = nextPlat.x + nextPlat.w / 2;
      const targetY = nextPlat.y - state.cameraY - 14 - state.pulse * 6;
      ctx.save();
      ctx.fillStyle = `rgba(93, 255, 158, ${0.55 + state.pulse * 0.45})`;
      ctx.beginPath();
      ctx.moveTo(targetX, targetY);
      ctx.lineTo(targetX - 8, targetY - 12);
      ctx.lineTo(targetX + 8, targetY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function updateHud() {
  levelDisplay.textContent = `Level: ${state.level}`;
  bpmDisplay.textContent = `BPM: ${state.bpm}`;
  beatDisplay.textContent = `Beat: ${state.beat} (${state.measureBeat}/${state.measureLength})`;
  scoreDisplay.textContent = `Score: ${state.score}`;
  comboDisplay.textContent = `Combo: ${state.combo}${state.combo >= 5 ? "★" : ""}`;
  timingDisplay.textContent = `Timing: ${state.timingText || "--"}`;
  timingDisplay.style.color = state.timingText ? state.timingColor : "";
  if (state.energy === null) {
    energyDisplay.textContent = "Energy: ∞";
    energyDisplay.style.color = "#9ff7ff";
  } else {
    energyDisplay.textContent = `Energy: ${state.energy}/${state.maxEnergy}`;
    energyDisplay.style.color =
      state.energy === 0 ? "#ff5a79" : state.energy <= 3 ? "#ffd166" : "#5dff9e";
  }
  progressDisplay.textContent = `Progress: ${state.completedLevels.length}/3`;
}

function drawPauseScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(9, 11, 26, 0.65)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = "center";
  ctx.shadowColor = "#00f5ff";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 46px system-ui, sans-serif";
  ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2 - 14);

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#9ff7ff";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Press P / Esc to Resume  •  R to Restart", canvas.width / 2, canvas.height / 2 + 24);
  ctx.restore();
}

function drawGameOverScreen() {
  ctx.save();
  ctx.fillStyle = "rgba(9, 11, 26, 0.78)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const panelW = 460;
  const panelH = 260;
  const panelX = (canvas.width - panelW) / 2;
  const panelY = (canvas.height - panelH) / 2;

  ctx.fillStyle = "rgba(38, 14, 34, 0.94)";
  ctx.strokeStyle = "#ff5a79";
  ctx.lineWidth = 2.5;
  ctx.shadowColor = "#ff5a79";
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.shadowColor = "#ff5a79";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#ff5a79";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.fillText("GAME OVER", canvas.width / 2, panelY + 62);

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffd166";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Out of Energy!", canvas.width / 2, panelY + 96);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillText(`Score: ${state.score}  •  Level ${state.level}`, canvas.width / 2, panelY + 138);

  ctx.fillStyle = "#5dff9e";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText(`Max Combo: ${state.maxCombo}`, canvas.width / 2, panelY + 168);

  ctx.fillStyle = "#e6ecff";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("Press Enter / R or click Restart to retry", canvas.width / 2, panelY + 216);
  ctx.restore();
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    state.running = false;
    keys.left = false;
    keys.right = false;
  } else if (state.mode === "paused") {
    state.mode = "playing";
    state.running = true;
  }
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
      if (p.switchId && !p.active) continue;
      const overlapsX = player.x + player.w - 4 > p.x && player.x + 4 < p.x + p.w;
      const crossedTop = prevBottom <= p.y + 10 && player.y + player.h >= p.y;
      if (overlapsX && crossedTop) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.grounded = true;
        // Carry player smoothly with beat-synced moving platforms
        if (p.dx) player.x += p.dx;
        if (!wasGrounded) player.landingFlash = 1;
        if (p.isGoal && !state.reachedSummit) {
          completeCurrentLevel();
        }
        break;
      }
    }
  }

  // Floor safety net
  const floorY = 580;
  if (player.y + player.h >= floorY) {
    player.y = floorY - player.h;
    player.vy = 0;
    player.grounded = true;
    if (!wasGrounded) player.landingFlash = 1;
  }

  // Coyote time & jump buffering
  if (player.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  if (state.jumpBufferTimer > 0) {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
    if (state.coyoteTimer > 0) {
      if (state.energy !== null && state.energy <= 0) {
        state.timingText = "NO ENERGY!";
        state.timingColor = "#ff5a79";
        state.timingTimer = 0.85;
        state.timingPopX = player.x + player.w / 2;
        state.timingPopY = player.y - 16;
        state.jumpBufferTimer = 0;
        updateHud();
      } else {
        const timing = evaluateBeatTiming();
        if (state.energy !== null) {
          state.energy = Math.max(0, state.energy - 1);
          if (timing === "perfect") {
            // Perfect rhythm refunds the jump energy!
            state.energy = Math.min(state.maxEnergy, state.energy + 1);
          }
          updateHud();
        }
        player.vy = timing === "perfect" ? JUMP_SPEED * 1.08 : JUMP_SPEED;
        player.grounded = false;
        player.animState = "jump";
        player.scaleX = 0.78;
        player.scaleY = 1.28;
        state.coyoteTimer = 0;
        state.jumpBufferTimer = 0;
      }
    }
  }

  // Smooth camera follow while climbing
  const targetCameraY = Math.min(0, player.y - canvas.height * 0.56);
  state.cameraY += (targetCameraY - state.cameraY) * Math.min(1, dt * 6);

  // Altitude tracking (meters climbed from start platform)
  state.altitude = Math.max(0, Math.round((482 - player.y) / 10));
  if (state.altitude > state.maxAltitude) state.maxAltitude = state.altitude;

  if (player.landingFlash > 0) {
    player.landingFlash = Math.max(0, player.landingFlash - dt * 3.5);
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
    ctx.arc(t.x, t.y - state.cameraY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const cx = player.x + player.w / 2;
  const bottomY = player.y + player.h - state.cameraY;
  const idleBob = player.grounded ? state.pulse * -3 : 0;

  if (player.landingFlash > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(93, 255, 158, ${player.landingFlash * 0.8})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, bottomY, 22 + (1 - player.landingFlash) * 18, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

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

  if (state.timingTimer > 0) {
    state.timingTimer = Math.max(0, state.timingTimer - dt);
  }
  if (state.tempoNoticeTimer > 0) {
    state.tempoNoticeTimer = Math.max(0, state.tempoNoticeTimer - dt);
  }

  if (state.mode === "playing") {
    const cfg = LEVEL_CONFIGS[state.level];
    const beatsDelta = dt * (state.bpm / 60);
    state.beatTime += beatsDelta;

    const beatInterval = 60 / state.bpm;
    state.beatTimer += dt;
    if (state.beatTimer >= beatInterval) {
      state.beatTimer -= beatInterval;
      state.beat += 1;

      // Advance measure beat & alternating beat patterns (Level 3)
      if (cfg && cfg.alternatingMeters) {
        state.measureBeat += 1;
        if (state.measureBeat > state.measureLength) {
          state.measureBeat = 1;
          const nextMeterIdx = Math.floor(state.beat / 4) % cfg.alternatingMeters.length;
          state.measureLength = cfg.alternatingMeters[nextMeterIdx];
        }
      } else {
        state.measureBeat = ((state.beat - 1) % 4) + 1;
        state.measureLength = 4;
      }

      // Rapid tempo changes every 8 beats in Level 3
      if (cfg && cfg.tempoSequence && state.beat % 8 === 0) {
        state.tempoSeqIndex = (state.tempoSeqIndex + 1) % cfg.tempoSequence.length;
        state.bpm = cfg.tempoSequence[state.tempoSeqIndex];
        state.tempoNotice = `TEMPO SHIFT: ${state.bpm} BPM (${state.measureLength}/4)`;
        state.tempoNoticeTimer = 1.6;
      }

      state.pulse = 1;
      playBeatSound(state.measureBeat - 1);
      updateHud();
    } else {
      state.pulse = Math.max(0, state.pulse - dt * 2.8);
    }
    state.beatPhase = Math.min(1, state.beatTimer / beatInterval);
    // Smooth continuous beatTime keeps platforms synced across rapid tempo shifts
    updatePlatforms(state.beatTime);

    updatePlayer(dt);
    updateSwitches();
    if (state.energy !== null && state.energy <= 0 && player.grounded && !state.reachedSummit) {
      state.mode = "gameOver";
      state.running = false;
      keys.left = false;
      keys.right = false;
      updateHud();
    }
  } else if (state.mode === "start") {
    // Gentle ambient pulse on the start screen
    state.pulse = 0.25 + Math.sin(state.elapsed * 2.5) * 0.15;
    updatePlatforms(state.elapsed * (state.bpm / 60) * 0.5);
  }
}

function render() {
  drawBackground();
  drawGlowingPlatforms();
  drawSwitches();
  drawPlayer();

  if (state.mode === "playing") {
    ctx.save();
    ctx.fillStyle = "rgba(9, 11, 26, 0.55)";
    ctx.beginPath();
    ctx.roundRect(14, 14, 178, 36, 8);
    ctx.fill();
    ctx.fillStyle = "#9ff7ff";
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`Climb: ${state.altitude}m  (Best: ${state.maxAltitude}m)`, 24, 37);

    // Keyboard controls legend
    ctx.fillStyle = "rgba(9, 11, 26, 0.55)";
    ctx.beginPath();
    ctx.roundRect(canvas.width - 274, 14, 260, 36, 8);
    ctx.fill();
    ctx.fillStyle = "#d6e0ff";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("A/D or ←/→ Move  •  W/↑/Space Jump  •  R Reset", canvas.width - 24, 36);

    if (state.reachedSummit) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd166";
      ctx.shadowColor = "#ff4fd8";
      ctx.shadowBlur = 12;
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.fillText(`Level 1 Complete! Score: ${state.score}`, canvas.width / 2, 38);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#9ff7ff";
      ctx.font = "13px system-ui, sans-serif";
      ctx.fillText("Press R to replay Level 1", canvas.width / 2, 58);
    }
    ctx.restore();

    drawBeatTracker();
    drawTimingPopup();
  }

  if (state.mode === "start") {
    drawStartScreen();
  }

  if (state.mode === "paused") {
    drawPauseScreen();
  }

  if (state.mode === "gameOver") {
    drawGameOverScreen();
  }

  if (state.mode === "levelComplete") {
    drawLevelCompleteScreen();
  }

  if (state.mode === "victory") {
    drawVictoryScreen();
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
  ensureAudio();
  if (state.mode === "levelComplete" && state.level === 1 && state.unlockedLevel >= 2) {
    loadLevel(2);
    state.mode = "playing";
    state.running = true;
    state.pulse = 1;
    updateHud();
    return;
  }
  if (state.mode === "levelComplete" && state.level === 2 && state.unlockedLevel >= 3) {
    loadLevel(3);
    state.mode = "playing";
    state.running = true;
    state.pulse = 1;
    updateHud();
    return;
  }
  state.mode = "playing";
  state.running = true;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.pulse = 1;
  loadLevel(state.level);
}

function restartGame() {
  state.mode = "start";
  state.running = false;
  state.beat = 0;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.pulse = 0;
  keys.left = false;
  keys.right = false;
  loadLevel(1);
}

function triggerJump() {
  if (state.mode !== "playing") return;
  ensureAudio();
  state.jumpBufferTimer = JUMP_BUFFER_TIME;
}

function handleKeyDown(e) {
  if (
    e.key === "ArrowLeft" ||
    e.key === "ArrowRight" ||
    e.key === "ArrowUp" ||
    e.key === "ArrowDown" ||
    e.key === " "
  ) {
    e.preventDefault();
  }

  if (e.key === "m" || e.key === "M") {
    state.muted = !state.muted;
    return;
  }

  if (e.key === "r" || e.key === "R") {
    restartGame();
    return;
  }

  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    togglePause();
    return;
  }

  if (
    (state.mode === "start" || state.mode === "levelComplete" || state.mode === "gameOver") &&
    (e.key === "Enter" || e.key === " ")
  ) {
    if (state.mode === "gameOver") {
      loadLevel(state.level);
      state.mode = "playing";
      state.running = true;
      state.pulse = 1;
      updateHud();
    } else {
      startGame();
    }
    return;
  }

  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = true;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = true;
  } else if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
    if (!e.repeat) triggerJump();
  }
}

function handleKeyUp(e) {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    keys.left = false;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    keys.right = false;
  }
}

function handleBlur() {
  keys.left = false;
  keys.right = false;
}

function init() {
  loadProgress();
  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", restartGame);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", handleBlur);
  updateHud();
  state.rafId = requestAnimationFrame(gameLoop);
}

init();
