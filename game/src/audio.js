// Synthesised sound for Sunset Ridge GP — no audio files, no network.
// A WebAudio engine hum that follows speed, filtered noise for tyre skid,
// beeps for the countdown lights and a short arpeggio at the finish.
// Everything starts on the first user gesture; M mutes.

let ctx = null;
let engineOsc = null;
let engineOsc2 = null;
let engineGain = null;
let skidGain = null;
let muted = false;

function ensureAudio() {
  if (ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Skid noise: looped white noise through a bandpass.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(skidGain);
    skidGain.connect(ctx.destination);
    noise.start();
    return true;
  } catch {
    return false;
  }
}

export function unlockAudio() {
  if (ensureAudio() && ctx.state === 'suspended') ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  if (engineGain) engineGain.gain.value = 0;
  if (skidGain) skidGain.gain.value = 0;
  return muted;
}

export function isMuted() {
  return muted;
}

// Called every frame with the player's speed and drift state.
export function updateEngineSound(speed, drifting, racing) {
  if (!ctx || muted) return;
  const target = racing ? 0.045 + Math.min(0.05, Math.abs(speed) * 0.0011) : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  const freq = 55 + Math.abs(speed) * 2.1;
  engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
  engineOsc2.frequency.setTargetAtTime(freq * 1.494, ctx.currentTime, 0.06);
  skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, ctx.currentTime, 0.05);
}

export function beep(freq = 440, seconds = 0.12) {
  if (!ensureAudio() || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

export function playFanfare() {
  if (!ensureAudio() || muted) return;
  [523, 659, 784, 1047].forEach((freq, i) => {
    setTimeout(() => beep(freq, 0.22), i * 130);
  });
}
