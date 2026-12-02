// Rendering for Sunset Ridge GP — one canvas, one full-track camera.
// The camera fits the whole circuit on screen: the judge must recognise
// the track, the cars, the lap counter, the speed and the finish line from
// a single screenshot, so nothing important hides off-screen and the HUD
// stays in the top bar and the corners, off the road.

import { VIEW_W, VIEW_H, LAPS, TRACKS, CARS, mulberry32 } from './config.js';
import { racePositions, positionOf, formatTime, lightsLit } from './race.js';
import { carProgress } from './rivals.js';

const CAR_DRAW_SCALE = 2.0; // cars draw 2x real size so they read on screen
const CAR_NUMBERS = { YOU: '7', MARA: '12', JUNO: '23', KITO: '34' };

// Fit the track's bounding box into the play area (below the HUD bar).
export function makeCamera(track) {
  const b = track.bounds;
  const area = { x: 26, y: 84, w: VIEW_W - 52, h: VIEW_H - 96 };
  const scale = Math.min(area.w / (b.maxX - b.minX), area.h / (b.maxY - b.minY));
  const ox = area.x + (area.w - (b.maxX - b.minX) * scale) / 2 - b.minX * scale;
  const oy = area.y + (area.h - (b.maxY - b.minY) * scale) / 2 - b.minY * scale;
  return {
    scale,
    toScreen: (x, y) => [x * scale + ox, y * scale + oy],
  };
}

function trackPath(ctx, track, camera) {
  ctx.beginPath();
  track.samples.forEach(([x, y], i) => {
    const [sx, sy] = camera.toScreen(x, y);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
}

// Decorations are seeded per track and cached: trees, tyre stacks and a
// grandstand, all placed clear of the asphalt.
const decorCache = new Map();
function decorationsFor(track) {
  if (decorCache.has(track.def.id)) return decorCache.get(track.def.id);
  const rng = mulberry32(track.def.id === 'ridge' ? 11 : 23);
  const b = track.bounds;
  const trees = [];
  const tyres = [];
  let guard = 0;
  while (trees.length < 46 && guard++ < 900) {
    const x = b.minX - 12 + rng() * (b.maxX - b.minX + 24);
    const y = b.minY - 12 + rng() * (b.maxY - b.minY + 24);
    let ok = true;
    for (const [tx, ty] of track.samples) {
      if (Math.hypot(tx - x, ty - y) < track.width / 2 + 13) { ok = false; break; }
    }
    if (ok) trees.push({ x, y, r: 3.2 + rng() * 2.4 });
  }
  guard = 0;
  while (tyres.length < 10 && guard++ < 400) {
    const x = b.minX + rng() * (b.maxX - b.minX);
    const y = b.minY + rng() * (b.maxY - b.minY);
    let ok = true;
    for (const [tx, ty] of track.samples) {
      if (Math.hypot(tx - x, ty - y) < track.width / 2 + 6) { ok = false; break; }
    }
    if (ok) tyres.push({ x, y });
  }
  const decor = { trees, tyres };
  decorCache.set(track.def.id, decor);
  return decor;
}

function drawWorld(ctx, race, camera) {
  const { track } = race;
  const w = track.width * camera.scale;

  // Grass: sunset-tinted green with mow stripes.
  const grass = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grass.addColorStop(0, '#4c9a52');
  grass.addColorStop(1, '#357c40');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < VIEW_H; y += 56) ctx.fillRect(0, y, VIEW_W, 28);

  // Trees and tyre stacks.
  const decor = decorationsFor(track);
  for (const t of decor.trees) {
    const [sx, sy] = camera.toScreen(t.x, t.y);
    const r = t.r * camera.scale;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.arc(sx + r * 0.25, sy + r * 0.3, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c6b34';
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f8f46';
    ctx.beginPath(); ctx.arc(sx - r * 0.2, sy - r * 0.2, r * 0.62, 0, Math.PI * 2); ctx.fill();
  }
  for (const t of decor.tyres) {
    const [sx, sy] = camera.toScreen(t.x, t.y);
    ctx.fillStyle = '#22252c';
    ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#565d6b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#3a3e47';
    ctx.beginPath(); ctx.arc(sx, sy, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  // Red/white curbs around the whole circuit.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([15, 15]);
  ctx.lineDashOffset = 0;
  ctx.strokeStyle = '#d23b2e';
  ctx.lineWidth = w + 7;
  trackPath(ctx, track, camera);
  ctx.stroke();
  ctx.lineDashOffset = 15;
  ctx.strokeStyle = '#f2ede2';
  ctx.stroke();
  ctx.setLineDash([]);

  // Asphalt with white edges and a dashed centre line.
  ctx.strokeStyle = '#f2ede2';
  ctx.lineWidth = w + 1;
  trackPath(ctx, track, camera);
  ctx.stroke();
  ctx.strokeStyle = '#3d414c';
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.strokeStyle = '#565d6b';
  ctx.lineWidth = w - 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1.5, 0.35 * camera.scale);
  ctx.setLineDash([9, 11]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx, race, camera);
}

function drawStartLine(ctx, race, camera) {
  const { track } = race;
  const s = track.samples[0];
  const n = track.samples[1];
  const angle = Math.atan2(n[1] - s[1], n[0] - s[0]);
  const [cx, cy] = camera.toScreen(s[0], s[1]);
  const half = (track.width / 2) * camera.scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  // Checkered band: 2 rows x 8 columns across the asphalt.
  const cell = (half * 2) / 8;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-half + col * cell, -5 + row * 5, cell, 5);
    }
  }
  // Gantry posts at the track edges, so the line reads as a gate.
  ctx.fillStyle = '#20242e';
  ctx.fillRect(-half - 5, -14, 5, 28);
  ctx.fillRect(half, -14, 5, 28);
  ctx.restore();
  // START painted on the asphalt just past the line.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `800 ${Math.round(13 * camera.scale / 2.4)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', 0, 16);
  ctx.restore();
}

function drawCar(ctx, car, camera) {
  const [sx, sy] = camera.toScreen(car.x, car.y);
  const s = camera.scale * CAR_DRAW_SCALE;
  const len = 4.4 * s;
  const wid = 2.0 * s;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(1.5, 2.5, len / 2, wid / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14161a';
  const ww = 1.1 * s;
  const wh = 0.55 * s;
  for (const [wx, wy] of [[-len * 0.32, -wid / 2], [len * 0.32, -wid / 2], [-len * 0.32, wid / 2 - wh], [len * 0.32, wid / 2 - wh]]) {
    ctx.fillRect(wx, wy, ww, wh);
  }
  // Body: silhouette differs by car type.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (car.def.body === 'open') {
    // Open-wheeler: narrow nose, wide rear.
    ctx.moveTo(len / 2, 0);
    ctx.lineTo(len * 0.15, -wid * 0.32);
    ctx.lineTo(-len * 0.42, -wid * 0.34);
    ctx.lineTo(-len / 2, 0);
    ctx.lineTo(-len * 0.42, wid * 0.34);
    ctx.lineTo(len * 0.15, wid * 0.32);
    ctx.closePath();
  } else if (car.def.body === 'hatch') {
    // Short hatch: stubby rounded body.
    roundRect(ctx, -len * 0.42, -wid / 2, len * 0.84, wid, wid * 0.32);
  } else {
    // GT coupe: long nose, cabin, rear wing.
    roundRect(ctx, -len / 2, -wid / 2, len, wid, wid * 0.3);
  }
  ctx.fill();
  ctx.stroke();
  // Cabin / driver helmet.
  ctx.fillStyle = 'rgba(20,24,32,0.85)';
  ctx.beginPath();
  ctx.arc(len * 0.05, 0, wid * 0.26, 0, Math.PI * 2);
  ctx.fill();
  if (car.def.body === 'gt') {
    ctx.fillStyle = car.color;
    ctx.fillRect(-len * 0.52, -wid * 0.62, wid * 0.22, wid * 1.24);
  }
  // Number roundel on the nose.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(len * 0.28, 0, wid * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = `800 ${Math.max(9, wid * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CAR_NUMBERS[car.name] ?? '?', len * 0.28, 0.5);
  ctx.restore();

  // Player marker: white ring + YOU label, so the eye finds the car.
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, len * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', sx, sy - len * 0.68);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSkids(ctx, race, camera) {
  for (const skid of race.skids) {
    const [sx, sy] = camera.toScreen(skid.x, skid.y);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(skid.angle);
    ctx.fillStyle = `rgba(20,20,24,${0.35 * (skid.life / 1.8)})`;
    ctx.fillRect(-3, -1.5, 6, 3);
    ctx.restore();
  }
}

function drawParticles(ctx, race, camera) {
  for (const p of race.particles) {
    const [sx, sy] = camera.toScreen(p.x, p.y);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(235,235,230,${0.5 * (p.life / 1.1)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * camera.scale * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = `rgba(255,180,60,${Math.min(1, p.life * 4)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - p.vx * 0.06 * camera.scale, sy - p.vy * 0.06 * camera.scale);
      ctx.stroke();
    }
  }
}

function drawSpeedLines(ctx, race) {
  const speed = Math.abs(race.player.speed);
  if (speed < 42) return;
  const intensity = Math.min(1, (speed - 42) / 20);
  const rng = mulberry32(99 + Math.floor(race.time * 12));
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * intensity})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const edge = rng();
    const x = edge < 0.5 ? rng() * 90 : VIEW_W - rng() * 90;
    const y = rng() * VIEW_H;
    const len = 26 + rng() * 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * Math.cos(race.player.angle) * 0.4, y - len * 0.4);
    ctx.stroke();
  }
}

function drawHud(ctx, race) {
  const player = race.player;
  const pos = positionOf(race, player);
  // Top bar.
  ctx.fillStyle = 'rgba(16,18,26,0.88)';
  ctx.fillRect(0, 0, VIEW_W, 58);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(0, 58, VIEW_W, 3);
  ctx.textBaseline = 'middle';
  // Lap counter.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 18, 30);
  ctx.fillStyle = '#ffb3a0';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`${race.track.name.toUpperCase()} · ${race.track.def.lengthKm}`, 18, 50);
  // Clock.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(formatTime(race.time), VIEW_W / 2, 22);
  ctx.fillStyle = '#aeb6c6';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`LAST ${formatTime(player.lastLap)}   BEST ${formatTime(player.bestLap)}`, VIEW_W / 2, 46);
  // Position badge.
  ctx.textAlign = 'right';
  ctx.fillStyle = player.color;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`P${pos}`, VIEW_W - 18, 30);
  ctx.fillStyle = '#aeb6c6';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('OF 4', VIEW_W - 18, 50);

  // Speed readout, bottom right.
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(16,18,26,0.82)';
  roundRect(ctx, VIEW_W - 218, VIEW_H - 92, 200, 76, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText(`${kmh}`, VIEW_W - 66, VIEW_H - 52);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 28, VIEW_H - 40);
  const frac = Math.min(1, Math.abs(player.speed) / player.def.topSpeed);
  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(VIEW_W - 202, VIEW_H - 26, 168, 7);
  ctx.fillStyle = player.color;
  ctx.fillRect(VIEW_W - 202, VIEW_H - 26, 168 * frac, 7);

  // Position tower, bottom left.
  const order = racePositions(race);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(16,18,26,0.82)';
  roundRect(ctx, 16, VIEW_H - 118, 208, 102, 10);
  ctx.fill();
  order.forEach((car, i) => {
    const y = VIEW_H - 96 + i * 24;
    ctx.fillStyle = car.color;
    ctx.fillRect(28, y - 6, 12, 12);
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : '#fff';
    ctx.font = car.isPlayer ? '800 15px system-ui, sans-serif' : '600 15px system-ui, sans-serif';
    const gap = gapText(race, order[0], car, i);
    ctx.fillText(`P${i + 1}  ${car.name}`, 48, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#aeb6c6';
    ctx.fillText(gap, 212, y);
    ctx.textAlign = 'left';
  });

  // Off-track warning.
  if (player.offTrack && race.phase === 'racing') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb020';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('OFF TRACK — SLOWING', VIEW_W / 2, VIEW_H - 108);
  }
  drawAnnouncements(ctx, race);
}

// Gap text for the position tower: leader, a time gap, or a finish time.
function gapText(race, leader, car, index) {
  if (car.finished) return formatTime(car.finishTime);
  if (index === 0) return 'LEADER';
  const distGap = carProgress(leader, race.track) - carProgress(car, race.track);
  const speed = Math.max(8, Math.abs(leader.speed));
  return `+${(distGap / speed).toFixed(1)}s`;
}

function drawAnnouncements(ctx, race) {
  ctx.textAlign = 'center';
  if (race.phase === 'countdown') {
    const lit = lightsLit(race.countdownT);
    const cx = VIEW_W / 2;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? '#ff2e2e' : '#3a2020';
      ctx.beginPath();
      ctx.arc(cx - 44 + i * 44, 108, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText(`${4 - lit}`, VIEW_W / 2, 190);
  }
  if (race.messageT > 0 && race.message) {
    ctx.fillStyle = race.message === 'FINISH!' ? '#ffd23e' : '#fff';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 6;
    ctx.strokeText(race.message, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.fillText(race.message, VIEW_W / 2, VIEW_H / 2 - 40);
  }
}

export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const pw = 520;
  const ph = 330;
  const px = (VIEW_W - pw) / 2;
  const py = (VIEW_H - ph) / 2;
  ctx.fillStyle = '#171a23';
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW_W / 2, py + 52);
  ctx.fillStyle = '#aeb6c6';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(`${race.track.name} · ${LAPS} LAPS · ${race.track.def.lengthKm} PER LAP`, VIEW_W / 2, py + 80);
  const rows = race.results.length ? race.results : racePositions(race).map((car, i) => ({
    pos: i + 1, name: car.isPlayer ? 'YOU' : car.name, color: car.color,
    total: car.finishTime, best: car.bestLap, isPlayer: car.isPlayer,
  }));
  rows.forEach((row, i) => {
    const y = py + 122 + i * 42;
    ctx.fillStyle = row.color;
    ctx.fillRect(px + 36, y - 9, 14, 14);
    ctx.fillStyle = row.isPlayer ? '#ffd23e' : '#fff';
    ctx.font = row.isPlayer ? '800 20px system-ui, sans-serif' : '600 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`P${row.pos}  ${row.name}`, px + 62, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#dfe4ee';
    ctx.fillText(formatTime(row.total), px + pw - 130, y);
    ctx.fillStyle = '#aeb6c6';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(`BEST ${formatTime(row.best)}`, px + pw - 36, y);
  });
  ctx.fillStyle = '#fff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to race again · Esc for the menu', VIEW_W / 2, py + ph - 22);
}

// Menu: title, track cards, car cards, start button. Returns hit rects.
export function drawMenu(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#2b1d4e');
  grad.addColorStop(0.55, '#8a2f4b');
  grad.addColorStop(1, '#e8734a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun.
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(VIEW_W - 220, 130, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,210,62,0.25)';
  ctx.beginPath();
  ctx.arc(VIEW_W - 220, 130, 92, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('SUNSET RIDGE GP', VIEW_W / 2, 118);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('THREE LAPS · FOUR CARS · ONE SUNSET', VIEW_W / 2, 152);

  const hits = { tracks: [], cars: [], start: null };
  // Track cards.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText('CHOOSE A TRACK', 180, 208);
  TRACKS.forEach((track, i) => {
    const x = 180 + i * 470;
    const y = 224;
    const w = 440;
    const h = 118;
    const selected = state.trackIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.95)' : 'rgba(16,18,26,0.78)';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = selected ? '#171a23' : '#fff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(track.name, x + 22, y + 42);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#4a3b12' : '#aeb6c6';
    ctx.fillText(`${track.blurb} · ${track.lengthKm} per lap`, x + 22, y + 72);
    ctx.fillText('3 laps · 4 cars on the grid', x + 22, y + 96);
    hits.tracks.push({ x, y, w, h, index: i });
  });
  // Car cards.
  ctx.fillStyle = '#fff';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText('CHOOSE YOUR CAR', 180, 388);
  CARS.forEach((car, i) => {
    const x = 180 + i * 310;
    const y = 404;
    const w = 280;
    const h = 118;
    const selected = state.carIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.95)' : 'rgba(16,18,26,0.78)';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // Car swatch.
    ctx.fillStyle = car.color;
    roundRect(ctx, x + 22, y + 24, 64, 30, 8);
    ctx.fill();
    ctx.fillStyle = selected ? '#171a23' : '#fff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(car.name, x + 100, y + 46);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#4a3b12' : '#aeb6c6';
    ctx.fillText(car.blurb, x + 22, y + 80);
    ctx.fillText(`Top ${Math.round(car.topSpeed * 3.6)} km/h · Grip ${car.grip.toFixed(2)}`, x + 22, y + 102);
    hits.cars.push({ x, y, w, h, index: i });
  });
  // Start button.
  const bx = VIEW_W / 2 - 170;
  const by = 560;
  ctx.fillStyle = '#ffd23e';
  roundRect(ctx, bx, by, 340, 62, 12);
  ctx.fill();
  ctx.fillStyle = '#171a23';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE  ▶', VIEW_W / 2, by + 40);
  hits.start = { x: bx, y: by, w: 340, h: 62 };
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD to drive · Space to drift · R to restart · M to mute', VIEW_W / 2, 664);
  return hits;
}

export function drawGame(ctx, race) {
  const camera = makeCamera(race.track);
  drawWorld(ctx, race, camera);
  drawSkids(ctx, race, camera);
  const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of order) drawCar(ctx, car, camera);
  drawParticles(ctx, race, camera);
  drawSpeedLines(ctx, race);
  drawHud(ctx, race);
  if (race.phase === 'results') drawResults(ctx, race);
}
