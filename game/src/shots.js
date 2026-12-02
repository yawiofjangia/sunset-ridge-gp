// Deterministic screenshot scenes for Sunset Ridge GP.
// Each ?shot= scene plays the real race forward from a fresh world with a
// seeded RNG and a fixed timestep, then freezes: the screenshots are real
// renders of the game's own code and rules, staged, never edited. The
// scripted player uses the same rival driver, so the car on screen drove
// there under the same physics as a human would.

import { TRACKS, CARS } from './config.js';
import { createRace, stepRace } from './race.js';
import { driveRival } from './rivals.js';

const STEP = 1 / 120;

// Run the race forward for `seconds` of game time. The player is driven by
// the rival driver (scripted), rivals by theirs.
function playForward(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (race.phase === 'results') break;
    const input = { throttle: 0, brake: 0, steer: 0, drift: false };
    if (race.phase === 'racing' || race.phase === 'finished') {
      driveRival(race.player, race.track, race.player, STEP, race.rng);
      input.throttle = race.player.input.throttle;
      input.brake = race.player.input.brake;
      input.steer = race.player.input.steer;
      input.drift = race.player.input.drift;
    }
    stepRace(race, input, STEP);
  }
}

export function stageShot(name, seed) {
  const trackDef = TRACKS[0]; // Ridge Loop: the memorable shape
  const race = createRace(trackDef, CARS[0], seed);
  race.scripted = true;
  if (name === 'start') {
    // Two lights lit, cars on the grid, the "2" about to fall.
    race.countdownT = 1.2;
    race.phase = 'countdown';
  } else if (name === 'race') {
    // Mid-race, lap 2: the field spread through the east sweeper and the
    // S-curves at speed, the player fighting for the lead.
    playForward(race, 48);
  } else if (name === 'battle') {
    // Late race, two cars side by side through the S-curves.
    playForward(race, 58);
  } else if (name === 'finish') {
    // Player crosses the line and the results board comes up.
    playForward(race, 200);
    if (race.phase !== 'results') {
      // Fallback: if the scripted driver never finished (it should),
      // run the race to its end in bigger strides.
      playForward(race, 120);
    }
  } else {
    playForward(race, 20);
  }
  race.frozen = true;
  return race;
}

export const SHOT_NAMES = ['start', 'race', 'battle', 'finish'];
