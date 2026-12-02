// Track geometry for Sunset Ridge GP.
// A circuit is a closed Catmull-Rom spline through its control points,
// sampled into a polyline with cumulative lengths. Everything else — the
// cars, the AI, the lap logic — works in "distance along the track" plus a
// signed lateral offset, which keeps the racing line, the HUD and the
// screenshots honest about where every car really is.

import { clamp } from './config.js';

const SAMPLES_PER_SEGMENT = 18;

// One Catmull-Rom point between p1 and p2, with p0/p3 as neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = samples.length;
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];
  // Bounding box, for the full-track camera.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of samples) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return {
    def,
    name: def.name,
    width: def.width,
    samples,
    cum,
    length,
    count,
    bounds: { minX, minY, maxX, maxY },
  };
}

// Point + tangent at a distance along the track (wraps around the loop).
export function sampleTrack(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid + 1] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = clamp(lo, 0, track.count - 1);
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.count];
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const f = clamp((d - track.cum[i]) / segLen, 0, 1);
  const x = a[0] + (b[0] - a[0]) * f;
  const y = a[1] + (b[1] - a[1]) * f;
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x, y, angle, index: i };
}

// World point at a distance along the track plus a lateral offset
// (positive = left of the driving direction).
export function trackPointAt(track, distance, lateral) {
  const s = sampleTrack(track, distance);
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return { x: s.x + nx * lateral, y: s.y + ny * lateral, angle: s.angle, index: s.index };
}

// Curvature (1/m, signed) a short way ahead, for braking decisions.
export function curvatureAhead(track, distance, ahead) {
  const a = sampleTrack(track, distance + ahead);
  const b = sampleTrack(track, distance + ahead + 12);
  let d = b.angle - a.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d / 12;
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), cx, cy, t };
}

// Nearest point on the centreline. hintIndex is the car's last known sample;
// the search covers a window around it (cars move continuously), with a full
// scan only when the hint is missing or stale.
export function nearestOnTrack(track, x, y, hintIndex) {
  const { samples, cum, count } = track;
  let best = { dist: Infinity, index: 0, distAlong: 0, lateral: 0 };
  const consider = (i) => {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const r = pointSegmentDistance(x, y, a[0], a[1], b[0], b[1]);
    if (r.dist < best.dist) {
      const segLen = cum[i + 1] - cum[i] || 1;
      const distAlong = cum[i] + segLen * r.t;
      // Signed lateral: left of driving direction is positive.
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const cross = tx * (y - a[1]) - ty * (x - a[0]);
      const side = cross >= 0 ? 1 : -1;
      best = { dist: r.dist, index: i, distAlong, lateral: side * r.dist };
    }
  };
  if (Number.isFinite(hintIndex)) {
    const WINDOW = 28;
    for (let k = -WINDOW; k <= WINDOW; k++) {
      consider(((hintIndex + k) % count + count) % count);
    }
    // If the window found nothing close, the hint went stale: scan all.
    if (best.dist > track.width) {
      for (let i = 0; i < count; i++) consider(i);
    }
  } else {
    for (let i = 0; i < count; i++) consider(i);
  }
  return best;
}
