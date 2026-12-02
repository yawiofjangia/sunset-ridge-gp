// Sunset Ridge GP — bootstrap and main loop.
// Menu -> countdown -> racing -> results. ?shot=<name>&seed=<n> stages a
// deterministic screenshot scene instead of the menu and freezes it.

import { VIEW_W, VIEW_H, TRACKS, CARS } from './config.js';
import { createRace, updateRace, COUNTDOWN_TOTAL } from './race.js';
import { createInput, readDriveInput, wasPressed, clickedIn, consumeClick } from './input.js';
import { drawGame, drawMenu } from './render.js';
import { stageShot } from './shots.js';
import { unlockAudio, updateEngineSound, toggleMute, beep, playFanfare } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? '7') || 7;

const input = createInput(canvas);
const statusEl = document.getElementById('status');

// mode: 'menu' | 'race'
let mode = 'menu';
let menuState = { trackIndex: 0, carIndex: 0 };
let menuHits = null;
let race = null;
let lastTime = performance.now();
let lastLights = 0;
let fanfarePlayed = false;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startRace() {
  race = createRace(TRACKS[menuState.trackIndex], CARS[menuState.carIndex], (Date.now() % 2147483647) || 7);
  mode = 'race';
  lastLights = 0;
  fanfarePlayed = false;
  announce(`Race started on ${race.track.name}. Lap 1 of 3.`);
}

function backToMenu() {
  mode = 'menu';
  race = null;
  announce('Menu. Choose a track and a car, then start the race.');
}

function updateMenu() {
  // Keyboard: left/right pick a car, up/down pick a track, Enter starts.
  if (wasPressed(input, 'ArrowLeft') || wasPressed(input, 'KeyA')) {
    menuState.carIndex = (menuState.carIndex + CARS.length - 1) % CARS.length;
  }
  if (wasPressed(input, 'ArrowRight') || wasPressed(input, 'KeyD')) {
    menuState.carIndex = (menuState.carIndex + 1) % CARS.length;
  }
  if (wasPressed(input, 'ArrowUp') || wasPressed(input, 'KeyW')) {
    menuState.trackIndex = (menuState.trackIndex + TRACKS.length - 1) % TRACKS.length;
  }
  if (wasPressed(input, 'ArrowDown') || wasPressed(input, 'KeyS')) {
    menuState.trackIndex = (menuState.trackIndex + 1) % TRACKS.length;
  }
  if (wasPressed(input, 'Enter') || wasPressed(input, 'Space')) {
    unlockAudio();
    startRace();
    return;
  }
  if (menuHits) {
    for (const hit of menuHits.tracks) {
      if (clickedIn(input, hit)) menuState.trackIndex = hit.index;
    }
    for (const hit of menuHits.cars) {
      if (clickedIn(input, hit)) menuState.carIndex = hit.index;
    }
    if (clickedIn(input, menuHits.start)) {
      unlockAudio();
      startRace();
      return;
    }
  }
  consumeClick(input);
}

function updateRaceFrame(dt) {
  if (wasPressed(input, 'KeyR')) {
    startRace();
    return;
  }
  if (wasPressed(input, 'Escape')) {
    backToMenu();
    return;
  }
  if (wasPressed(input, 'KeyM')) toggleMute();
  if (wasPressed(input, 'Enter') && race.phase === 'results') {
    startRace();
    return;
  }
  const drive = readDriveInput(input);
  const prevPhase = race.phase;
  updateRace(race, drive, dt);
  // Countdown beeps: one per light, higher on GO.
  if (race.phase === 'countdown') {
    const lit = Math.floor((COUNTDOWN_TOTAL - race.countdownT) / 0.8) + 1;
    if (lit !== lastLights && lit >= 1 && lit <= 3) {
      beep(440, 0.1);
      lastLights = lit;
    }
  } else if (prevPhase === 'countdown' && race.phase === 'racing') {
    beep(880, 0.25);
  }
  if (race.phase === 'finished' && !fanfarePlayed) {
    fanfarePlayed = true;
    playFanfare();
  }
  updateEngineSound(race.player.speed, race.player.drifting, race.phase === 'racing');
}

function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (mode === 'menu') {
    updateMenu();
    menuHits = drawMenu(ctx, menuState);
  } else if (race) {
    if (!race.frozen) updateRaceFrame(dt);
    drawGame(ctx, race);
  }
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: stage the scene synchronously, then keep rendering
  // the frozen frame so a headless capture always sees the staged moment.
  race = stageShot(shotName, seed);
  mode = 'race';
  announce(`Screenshot scene: ${shotName}.`);
  drawGame(ctx, race);
  requestAnimationFrame(frame);
} else {
  announce('Sunset Ridge GP. Choose a track and a car, then start the race.');
  requestAnimationFrame(frame);
}
