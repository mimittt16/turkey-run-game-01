// Synthesised sound effects for Gobble Run: every sound is a few WebAudio oscillator
// notes, so the game ships no audio files. The context is created on the first user
// gesture (autoplay rules) and every effect is a no-op while muted or before then.

let context = null;
let muted = false;

export function unlockSound() {
  if (context !== null) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return;
    context = new Ctor();
  } catch {
    context = null;
  }
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone(freq, at, dur, type, vol, slideTo) {
  if (context === null || muted) return;
  try {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const t0 = context.currentTime + at;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // Sound must never break the game.
  }
}

/** Two-note cluck, for the title screen and the escape. */
export function playGobble() {
  tone(620, 0, 0.09, 'square', 0.12);
  tone(520, 0.1, 0.12, 'square', 0.12);
  tone(700, 0.22, 0.1, 'square', 0.1);
}

/** A springy boing for a jump; a shorter chirp for the mid-air flap. */
export function playJump(flap) {
  if (flap) tone(500, 0, 0.12, 'sine', 0.14, 900);
  else tone(280, 0, 0.18, 'sine', 0.16, 640);
}

/** A bright pop for corn, a two-note pop for pie. */
export function playPickup(pie) {
  tone(880, 0, 0.08, 'sine', 0.14);
  if (pie) tone(1320, 0.07, 0.1, 'sine', 0.14);
}

/** A low thud plus a rustle for taking a hit. */
export function playHit() {
  tone(140, 0, 0.22, 'sawtooth', 0.2, 60);
  tone(320, 0.02, 0.14, 'triangle', 0.1, 180);
}

/** The farmer's "hey!" blip when he surges forward. */
export function playSurge() {
  tone(340, 0, 0.1, 'square', 0.1, 520);
}

/** A short hiss when the oven door belches flame. */
export function playHiss() {
  if (context === null || muted) return;
  try {
    const dur = 0.5;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * dur), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.25;
    const src = context.createBufferSource();
    src.buffer = buffer;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.12, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + dur);
    src.connect(gain);
    gain.connect(context.destination);
    src.start();
  } catch {
    // Sound must never break the game.
  }
}

/** A rising arpeggio for escaping. */
export function playFanfare() {
  const notes = [523, 659, 784, 1047];
  for (let i = 0; i < notes.length; i += 1) tone(notes[i], i * 0.12, 0.18, 'triangle', 0.16);
}
