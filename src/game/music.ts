// Composer for the generated chillhop track: a pure function from (bar, seed, intensity) to that bar's notes.
// Game layer only: it uses its own seeded generator, never the Simulation's. Tested in tests/music.test.ts.

export type Instrument = 'kick' | 'snare' | 'hat' | 'bass' | 'keys' | 'melody';
export type Intensity = 'calm' | 'wave';
/** One note: start and length in beats within its bar, pitch as a MIDI number (0 for drums), velocity 0..1. */
export type Note = { instrument: Instrument; start: number; length: number; pitch: number; velocity: number };

export const BPM = 80;
export const BEATS_PER_BAR = 4;
/** Where the off-beat eighth falls within the beat: 0.5 is straight, 0.6 is the lazy chillhop swing. */
export const SWING = 0.6;
/** F major. */
export const KEY_PITCH_CLASSES: readonly number[] = [5, 7, 9, 10, 0, 2, 4];
/** The seed the game's one track uses. */
export const TRACK_SEED = 0x5eed;

export const isDrum = (i: Instrument) => i === 'kick' || i === 'snare' || i === 'hat';

// Eight bars, in F major: ii9 V13 Imaj9 vi9 IVmaj9 iii7 ii11 V9sus. Bass root, then keys voicing (low to high).
const PROGRESSION: { root: number; keys: number[] }[] = [
  { root: 43, keys: [58, 62, 65, 69] }, // Gm9
  { root: 36, keys: [58, 64, 69, 74] }, // C13
  { root: 41, keys: [57, 60, 64, 67] }, // Fmaj9
  { root: 38, keys: [53, 57, 60, 64] }, // Dm9
  { root: 46, keys: [57, 62, 65, 72] }, // Bbmaj9
  { root: 45, keys: [55, 60, 64, 67] }, // Am7
  { root: 43, keys: [53, 58, 60, 65] }, // Gm11
  { root: 36, keys: [58, 62, 65, 67] }, // C9sus
];
/** F major pentatonic, the melody's notes, around the octave above middle C. */
const MELODY = [72, 74, 77, 79, 81, 84];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const swung = (beat: number) => beat + SWING;

/** The notes of `bar` (0-based) of the track with `seed`; drums only in wave intensity. */
export function composeBar(bar: number, seed: number, intensity: Intensity): Note[] {
  const r = rng(Math.imul(seed, 2654435761) ^ Math.imul(bar + 1, 40503));
  const pos = ((bar % PROGRESSION.length) + PROGRESSION.length) % PROGRESSION.length;
  const chord = PROGRESSION[pos];
  const notes: Note[] = [];

  // Keys: a voicing that lifts its lowest note an octave now and then, struck once or with a lazy re-strike.
  const voicing = r() < 0.35 ? [...chord.keys.slice(1), chord.keys[0] + 12] : chord.keys;
  const restrike = r() < 0.4;
  for (const p of voicing) {
    if (restrike) {
      notes.push({ instrument: 'keys', start: 0, length: 2.4, pitch: p, velocity: 0.5 });
      notes.push({ instrument: 'keys', start: swung(2), length: BEATS_PER_BAR - swung(2), pitch: p, velocity: 0.35 });
    } else notes.push({ instrument: 'keys', start: 0, length: 3.9, pitch: p, velocity: 0.5 });
  }

  // Bass: the root, a pushed root or fifth, sometimes a passing scale note into the next bar.
  notes.push({ instrument: 'bass', start: 0, length: 1.8, pitch: chord.root, velocity: 0.8 });
  notes.push({ instrument: 'bass', start: swung(2), length: 0.9, pitch: r() < 0.5 ? chord.root : chord.root + 7, velocity: 0.6 });
  if (r() < 0.3) notes.push({ instrument: 'bass', start: swung(3), length: 0.35, pitch: chord.root + 12, velocity: 0.45 });

  // Melody: a short pentatonic phrase on the second half of some bars.
  if (pos % 2 === 1 && r() < 0.45) {
    let i = Math.floor(r() * MELODY.length);
    for (const start of [2, swung(2), 3]) {
      i = Math.max(0, Math.min(MELODY.length - 1, i + Math.floor(r() * 3) - 1));
      notes.push({ instrument: 'melody', start, length: start === 3 ? 0.9 : 0.5, pitch: MELODY[i], velocity: 0.3 });
    }
  }

  if (intensity === 'wave') {
    notes.push({ instrument: 'kick', start: 0, length: 0.5, pitch: 0, velocity: 0.9 });
    notes.push({ instrument: 'kick', start: swung(2), length: 0.5, pitch: 0, velocity: 0.7 });
    if (r() < 0.4) notes.push({ instrument: 'kick', start: swung(1), length: 0.4, pitch: 0, velocity: 0.5 });
    notes.push({ instrument: 'snare', start: 1, length: 0.5, pitch: 0, velocity: 0.7 });
    notes.push({ instrument: 'snare', start: 3, length: 0.5, pitch: 0, velocity: 0.7 });
    const fill = pos === PROGRESSION.length - 1 || (pos === 3 && r() < 0.5);
    if (fill) {
      notes.push({ instrument: 'snare', start: swung(2), length: 0.3, pitch: 0, velocity: 0.3 });
      notes.push({ instrument: 'snare', start: swung(3), length: 0.3, pitch: 0, velocity: 0.45 });
    }
    for (let b = 0; b < BEATS_PER_BAR; b++) {
      notes.push({ instrument: 'hat', start: b, length: 0.1, pitch: 0, velocity: 0.35 });
      if (!(fill && b === 3) && r() < 0.85) notes.push({ instrument: 'hat', start: swung(b), length: 0.1, pitch: 0, velocity: 0.2 });
    }
  }
  return notes;
}
