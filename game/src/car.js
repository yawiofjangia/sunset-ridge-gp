// Car physics for Sunset Ridge GP.
// One arcade model for the player and the AI alike: scalar speed along the
// heading, steering that fades with speed, a handbrake drift, grass drag
// off the asphalt and a wall scrape at the run-off. The function reports
// what happened (drift / off-track / scrape) so the renderer and the sound
// can show it without re-deriving it.

import { TUNING, clamp } from './config.js';
import { nearestOnTrack, trackPointAt } from './track.js';

export function createCar(def, color, name, isPlayer) {
  return {
    def,
    color,
    name,
    isPlayer: !!isPlayer,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    laneOffset: 0,
    input: { throttle: 0, brake: 0, steer: 0, drift: false },
    trackIndex: NaN,
    distAlong: 0,
    lateral: 0,
    lap: 1,
    checkpoints: [false, false, false],
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    drifting: false,
    offTrack: false,
    scraping: false,
    events: [],
  };
}

// Put a car on the grid: row behind the start line, lane left/right.
// Rows are 11 m apart so the (2x-drawn) cars do not overlap on the grid.
export function placeOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const spot = trackPointAt(track, -9 - row * 11, side * 4.2);
  car.x = spot.x;
  car.y = spot.y;
  car.angle = spot.angle;
  car.speed = 0;
  car.trackIndex = spot.index;
  car.distAlong = track.length - 9 - row * 11;
  car.lateral = side * 4.2;
}

export function updateCarPhysics(car, track, dt) {
  const input = car.input;
  const def = car.def;
  const t = TUNING;
  car.events.length = 0;

  // Longitudinal: engine, brakes, drag.
  if (input.throttle > 0) {
    const headroom = clamp(1 - car.speed / def.topSpeed, 0, 1);
    car.speed += def.accel * headroom * input.throttle * dt;
  }
  if (input.brake > 0) {
    car.speed -= (car.speed > 0.5 ? t.brakeDecel : def.accel * 0.55) * input.brake * dt;
    if (car.speed < -t.reverseTop) car.speed = -t.reverseTop;
  }
  const dragDecel = t.dragLinear * Math.abs(car.speed) + t.dragQuadratic * car.speed * car.speed;
  car.speed -= Math.sign(car.speed) * dragDecel * dt;
  if (Math.abs(car.speed) < 0.05 && input.throttle === 0 && input.brake === 0) car.speed = 0;

  // Steering: authority fades as speed rises; the handbrake spins the car
  // around (drift) and bleeds speed.
  const speedFactor = clamp(Math.abs(car.speed) / def.topSpeed, 0, 1);
  const steerAuthority = t.maxSteer * (1 - t.steerSpeedFalloff * speedFactor) * def.grip;
  const steer = clamp(input.steer, -1, 1) * steerAuthority;
  const yawBoost = input.drift && Math.abs(car.speed) > 8 ? t.driftYawBoost : 1;
  car.angle += (steer * car.speed) / t.wheelbase * yawBoost * dt;
  car.drifting = input.drift && Math.abs(car.speed) > 10 && Math.abs(input.steer) > 0.35;
  if (car.drifting) {
    car.speed -= Math.sign(car.speed) * t.driftSpeedBleed * dt;
    car.events.push({ type: 'drift', x: car.x, y: car.y, angle: car.angle });
  }

  // Integrate.
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Where am I relative to the asphalt?
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.distAlong = near.distAlong;
  car.lateral = near.lateral;
  const halfWidth = track.width / 2;
  car.offTrack = Math.abs(near.lateral) > halfWidth;
  if (car.offTrack) {
    // Grass scrubs speed off at a fixed rate (a proportional drag would
    // stop the car almost instantly at race speed).
    car.speed -= Math.sign(car.speed) * t.offTrackDrag * dt;
    car.events.push({ type: 'offtrack', x: car.x, y: car.y, angle: car.angle });
  }
  car.scraping = false;
  if (Math.abs(near.lateral) > halfWidth + t.runOff) {
    // The wall: push back onto the grass edge, scrub speed off, and nudge
    // the nose toward the track direction so the car slides along the
    // wall instead of grinding into it.
    const edge = trackPointAt(track, near.distAlong, Math.sign(near.lateral) * (halfWidth + t.runOff - 0.5));
    car.x = edge.x;
    car.y = edge.y;
    car.speed *= t.scrapeSlowdown;
    const tangent = Math.atan2(
      track.samples[(near.index + 1) % track.count][1] - track.samples[near.index][1],
      track.samples[(near.index + 1) % track.count][0] - track.samples[near.index][0],
    );
    const heading = Math.atan2(Math.sin(car.angle), Math.cos(car.angle));
    let diff = tangent - heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    car.angle += diff * 0.4;
    car.scraping = true;
    car.events.push({ type: 'scrape', x: car.x, y: car.y, angle: car.angle });
    const after = nearestOnTrack(track, car.x, car.y, car.trackIndex);
    car.trackIndex = after.index;
    car.distAlong = after.distAlong;
    car.lateral = after.lateral;
  }
}

// Soft push-apart so cars cannot occupy each other. Position only: the
// speeds are left alone, because averaging them every step acted as a
// brake on any clump and pinned the whole field to a crawl.
export function separateCars(cars) {
  const min = TUNING.carRadius * 2;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
