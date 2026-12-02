// Sunset Ridge GP — track, car and tuning definitions.
// Everything here is data: the shapes of the two circuits, the three cars,
// and the numbers the physics and the AI drive from.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;

// Seeded RNG (mulberry32) so screenshot staging is deterministic.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// Two circuits that play differently: Ridge Loop is technical (a hairpin
// notch on the east side and S-curves on the south), Harbor Sprint is fast
// (one long straight, big sweepers). Control points are metres, y down.
// The circuits are deliberately compact (~350×210 m) so the full-track
// camera still draws the cars big enough to read in one screenshot.
export const TRACKS = [
  {
    id: 'ridge',
    name: 'Ridge Loop',
    blurb: 'Technical · sweepers + S-curves',
    width: 15,
    lengthKm: '0.95 km',
    points: [
      [68, 54], [171, 36], [279, 41], [356, 63], [392, 108],
      [387, 189], [324, 230], [252, 216], [212, 245], [135, 225],
      [68, 194], [41, 135], [45, 81],
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Sprint',
    blurb: 'Fast · long straight, sweepers',
    width: 16,
    lengthKm: '0.9 km',
    points: [
      [54, 68], [189, 41], [342, 50], [396, 108], [369, 189],
      [270, 230], [144, 225], [50, 180], [32, 117],
    ],
  },
];

// Three cars that play differently: top speed vs acceleration vs grip.
export const CARS = [
  {
    id: 'falcon',
    name: 'Falcon GT',
    blurb: 'Balanced all-rounder',
    body: 'gt',
    color: '#e8452c',
    topSpeed: 62, // m/s ≈ 223 km/h
    accel: 14,
    grip: 1.0,
  },
  {
    id: 'comet',
    name: 'Comet S',
    blurb: 'Fastest top speed, loose tail',
    body: 'open',
    color: '#2c7be8',
    topSpeed: 68, // ≈ 245 km/h
    accel: 12,
    grip: 0.86,
  },
  {
    id: 'badger',
    name: 'Badger R',
    blurb: 'Grippy launcher, lower top end',
    body: 'hatch',
    color: '#f5b301',
    topSpeed: 57, // ≈ 205 km/h
    accel: 16.5,
    grip: 1.12,
  },
];

// Colours the rivals draw from (player keeps their car's own colour).
export const RIVAL_COLORS = ['#37b24d', '#9b59d0', '#e8590c', '#12a5a5'];

export const TUNING = {
  brakeDecel: 34,
  reverseTop: 9,
  // Drag is a small linear term plus a quadratic term, tuned so a car still
  // reaches ~90% of its top speed on a straight.
  dragLinear: 0.005,
  dragQuadratic: 0.00026,
  maxSteer: 0.55, // radians of front-wheel angle at standstill
  steerSpeedFalloff: 0.55, // steering authority lost by top speed
  wheelbase: 2.8,
  driftYawBoost: 1.7,
  driftSpeedBleed: 3.5,
  offTrackDrag: 9, // m/s^2 scrubbed off while on grass
  runOff: 9, // metres of grass before the wall pushes back
  scrapeSlowdown: 0.55,
  carRadius: 2.6, // collision radius in real metres (cars draw 2x size)
  aiLookahead: 26,
  aiSkillJitter: 0.04,
};
