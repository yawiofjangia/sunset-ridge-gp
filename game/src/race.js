// Race state for Sunset Ridge GP: countdown, laps, timing, positions.
// The race is the thing the screenshots must prove: a lap counter that
// moves, a clock that runs, a field with a real order, and a finish line
// that ends the race and names a winner.

import { LAPS, CARS, RIVAL_COLORS, mulberry32 } from './config.js';
import { buildTrack } from './track.js';
import { createCar, placeOnGrid, updateCarPhysics, separateCars } from './car.js';
import { driveRival, carProgress } from './rivals.js';

export const COUNTDOWN_TOTAL = 2.4; // three lights, 0.8 s apart

// How many red lights are lit at a countdown time (3, 2, 1, then GO).
export function lightsLit(countdownT) {
  const elapsed = COUNTDOWN_TOTAL - countdownT;
  if (elapsed < 0.8) return 1;
  if (elapsed < 1.6) return 2;
  return 3;
}

export function createRace(trackDef, playerCarDef, seed) {
  const rng = mulberry32(seed);
  const track = buildTrack(trackDef);
  const cars = [];
  const player = createCar(playerCarDef, playerCarDef.color, 'YOU', true);
  player.skillJitter = 0;
  cars.push(player);
  // Rivals: the other two cars, plus a second Falcon in a fourth colour,
  // so the grid holds four cars with four silhouettes and colours.
  const rivalDefs = CARS.filter((c) => c.id !== playerCarDef.id).map((def) => ({ def, color: def.color }));
  rivalDefs.push({ def: CARS[0], color: RIVAL_COLORS[0] });
  const names = ['MARA', 'JUNO', 'KITO'];
  rivalDefs.slice(0, 3).forEach((r, i) => {
    const rival = createCar(r.def, r.color, names[i], false);
    rival.skillJitter = (rng() - 0.5) * 2 * 0.04;
    rival.laneOffset = (rng() * 2 - 1) * 3;
    rival.laneTimer = rng() * 3;
    cars.push(rival);
  });
  cars.forEach((car, slot) => placeOnGrid(car, track, slot));
  return {
    track,
    trackDef,
    cars,
    player,
    rng,
    seed,
    phase: 'countdown',
    countdownT: COUNTDOWN_TOTAL,
    time: 0,
    lap: 1,
    results: [],
    finishedCount: 0,
    finishBannerT: 0,
    message: '',
    messageT: 0,
    particles: [],
    skids: [],
    scripted: false, // true while a screenshot scene drives the player
    frozen: false,
  };
}

export function racePositions(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return carProgress(b, race.track) - carProgress(a, race.track);
  });
  return order;
}

export function positionOf(race, car) {
  return racePositions(race).indexOf(car) + 1;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export { formatTime };

function showMessage(race, text, seconds) {
  race.message = text;
  race.messageT = seconds;
}

// One fixed step of the race. Player input comes from the caller; rivals
// drive themselves. Split out so screenshot staging can run the same steps.
export function stepRace(race, playerInput, dt) {
  if (race.phase === 'countdown') {
    race.countdownT -= dt;
    if (race.countdownT <= 0) {
      race.phase = 'racing';
      race.time = 0;
      for (const car of race.cars) {
        car.lapStart = 0;
        car.checkpoints = [false, false, false];
      }
      showMessage(race, 'GO!', 1.0);
    }
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finished') return;
  race.time += dt;
  if (race.messageT > 0) race.messageT -= dt;

  for (const car of race.cars) {
    if (car.finished) continue;
    if (car.isPlayer) car.input = playerInput;
    else driveRival(car, race.track, race.player, dt, race.rng);
    updateCarPhysics(car, race.track, dt);
    // Checkpoints at 25/50/75% stop lap-cutting through the infield.
    const frac = car.distAlong / race.track.length;
    if (frac > 0.22 && frac < 0.35) car.checkpoints[0] = true;
    if (frac > 0.47 && frac < 0.6) car.checkpoints[1] = true;
    if (frac > 0.72 && frac < 0.85) car.checkpoints[2] = true;
    // Crossed the line: the lap counts only with all checkpoints visited.
    if (car.prevFrac !== undefined && car.prevFrac > 0.9 && frac < 0.1) {
      if (car.checkpoints.every(Boolean)) {
        const lapTime = race.time - car.lapStart;
        car.lastLap = lapTime;
        if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = race.time;
        car.lap += 1;
        car.checkpoints = [false, false, false];
        if (car.isPlayer) {
          if (car.lap > LAPS) {
            finishCar(race, car);
          } else if (car.lap === LAPS) {
            showMessage(race, 'FINAL LAP', 2.0);
          } else {
            showMessage(race, `LAP ${car.lap}/${LAPS}`, 1.4);
          }
        } else if (car.lap > LAPS) {
          finishCar(race, car);
        }
      }
    }
    car.prevFrac = frac;
  }
  separateCars(race.cars);

  // After the player finishes, rivals keep racing until they cross too
  // (or 25 s pass), so the results board carries real times, not guesses.
  if (race.phase === 'finished') {
    race.finishBannerT += dt;
    const racersLeft = race.cars.filter((c) => !c.finished);
    if (racersLeft.length === 0 || race.finishBannerT > 25) {
      for (const car of racersLeft) {
        car.finished = true;
        car.finishTime = race.time + (carProgress(race.player, race.track) - carProgress(car, race.track)) / 40;
      }
      race.results = buildResults(race);
      race.phase = 'results';
    }
  }
}

function finishCar(race, car) {
  car.finished = true;
  car.finishTime = race.time;
  race.finishedCount += 1;
  if (car.isPlayer) {
    race.phase = 'finished';
    race.finishBannerT = 0;
    showMessage(race, 'FINISH!', 3.0);
  }
}

function buildResults(race) {
  return racePositions(race).map((car, i) => ({
    pos: i + 1,
    name: car.isPlayer ? 'YOU' : car.name,
    color: car.color,
    total: car.finishTime,
    best: car.bestLap,
    isPlayer: car.isPlayer,
  }));
}

export function updateRace(race, playerInput, dt) {
  stepRace(race, playerInput, dt);
  updateParticles(race, dt);
}

export function updateParticles(race, dt) {
  const parts = race.particles;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += p.grow * dt;
    if (p.life <= 0) parts.splice(i, 1);
  }
  if (parts.length > 220) parts.splice(0, parts.length - 220);
  for (let i = race.skids.length - 1; i >= 0; i--) {
    race.skids[i].life -= dt;
    if (race.skids[i].life <= 0) race.skids.splice(i, 1);
  }
  if (race.skids.length > 240) race.skids.splice(0, race.skids.length - 240);
  // Spawn from this step's car events.
  for (const car of race.cars) {
    for (const e of car.events) {
      if (e.type === 'drift') {
        // A fading tyre mark where the drift happened.
        race.skids.push({ x: e.x, y: e.y, angle: e.angle, life: 1.8 });
      }
      if (e.type === 'drift' || e.type === 'offtrack') {
        for (let k = 0; k < 2; k++) {
          parts.push({
            kind: 'smoke',
            x: e.x - Math.cos(e.angle) * 2 + (race.rng() - 0.5) * 2,
            y: e.y - Math.sin(e.angle) * 2 + (race.rng() - 0.5) * 2,
            vx: (race.rng() - 0.5) * 3,
            vy: (race.rng() - 0.5) * 3,
            life: 0.7 + race.rng() * 0.4,
            size: 2 + race.rng() * 2,
            grow: 7,
          });
        }
      } else if (e.type === 'scrape') {
        for (let k = 0; k < 5; k++) {
          parts.push({
            kind: 'spark',
            x: e.x,
            y: e.y,
            vx: (race.rng() - 0.5) * 26,
            vy: (race.rng() - 0.5) * 26,
            life: 0.25 + race.rng() * 0.2,
            size: 1.4,
            grow: 0,
          });
        }
      }
    }
  }
}
