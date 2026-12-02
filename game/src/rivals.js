// Rival AI for Sunset Ridge GP.
// Each rival steers at a point ahead on the centreline, brakes for the
// curvature it can see coming (corners reward braking early), and rubber-
// bands gently to the player so the field stays close for a whole race.
// The same driver steers the scripted player in screenshot staging.

import { TUNING, clamp, wrapAngle } from './config.js';
import { curvatureAhead, sampleTrack } from './track.js';

// Aim the car at a point ahead and return -1..1 steering.
function steerToward(car, tx, ty) {
  const want = Math.atan2(ty - car.y, tx - car.x);
  return clamp(wrapAngle(want - car.angle) * 2.2, -1, 1);
}

export function driveRival(car, track, player, dt, rng) {
  const def = car.def;
  const t = TUNING;

  // Racing line: centreline plus a slowly wandering lane offset, nudged
  // away from a car directly ahead so rivals overtake instead of queueing.
  const look = t.aiLookahead + Math.abs(car.speed) * 0.55;
  let target = sampleTrack(track, car.distAlong + look);
  // If the lookahead point sits far off the car's nose (a tight corner
  // ahead), aiming at it would cut across the infield and grind the wall:
  // aim at a near point instead and let the corner come to the car.
  let aimAngle = Math.abs(wrapAngle(Math.atan2(target.y - car.y, target.x - car.x) - car.angle));
  if (aimAngle > 1.0) {
    target = sampleTrack(track, car.distAlong + 10);
    aimAngle = Math.abs(wrapAngle(Math.atan2(target.y - car.y, target.x - car.x) - car.angle));
  }
  let lane = car.laneOffset;
  car.laneTimer = (car.laneTimer ?? 0) - dt;
  if (car.laneTimer <= 0) {
    car.laneTimer = 2.5 + rng() * 3;
    car.laneOffset = (rng() * 2 - 1) * (track.width / 2 - 3.5);
  }
  lane = car.laneOffset;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;

  // Corner speed: the tighter the bend ahead, the earlier the braking.
  // The far lookahead only caps speed gently, so the car brakes late.
  const curveNear = Math.abs(curvatureAhead(track, car.distAlong, 18));
  const curveFar = Math.abs(curvatureAhead(track, car.distAlong, 55));
  const curve = Math.max(curveNear, curveFar * 0.6);
  const cornerSpeed = curve > 0.0005 ? Math.sqrt(9.5 / curve) : def.topSpeed;
  let targetSpeed = Math.min(def.topSpeed * 0.985, cornerSpeed);
  // Small per-car skill jitter, so the field spreads and re-forms.
  targetSpeed *= 1 + (car.skillJitter ?? 0);

  // Rubber-band to the player: a rival far ahead eases off, one far behind
  // finds a little extra, so the race never strings out.
  if (player && player !== car && !player.finished) {
    const gap = playerProgress(player, track) - carProgress(car, track);
    if (gap > 100) targetSpeed *= 1.08;
    else if (gap < -100) targetSpeed *= 0.92;
  }

  car.input.steer = steerToward(car, tx, ty);
  car.input.drift = false;
  if (car.speed < targetSpeed) {
    car.input.throttle = 1;
    car.input.brake = 0;
  } else if (car.speed > targetSpeed * 1.06) {
    car.input.throttle = 0;
    car.input.brake = 0.85;
  } else {
    car.input.throttle = 0.35;
    car.input.brake = 0;
  }
}

// Unwrapped race distance (laps count), for gaps and positions.
export function carProgress(car, track) {
  return (car.lap - 1) * track.length + car.distAlong;
}

export function playerProgress(player, track) {
  return carProgress(player, track);
}
