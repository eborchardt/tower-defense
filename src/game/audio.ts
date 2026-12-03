// WebAudio sound: synthesized effects for cues and one ambient music loop. All sound is generated, no assets.
// The AudioContext is created lazily on the first user gesture (browsers block audio before that).
// Verified by hand, not by tests. Never imported by the Simulation.
import type { Cue } from './cues';
import type { Settings } from './save';
import { effectiveVolumes } from './volume';

type Voice = { wave: OscillatorType; from: number; to: number; dur: number; gain: number; noise?: boolean };

const FIRE: Record<string, Voice> = {
  pulse: { wave: 'square', from: 880, to: 440, dur: 0.06, gain: 0.12 },
  lance: { wave: 'sawtooth', from: 1400, to: 300, dur: 0.12, gain: 0.12 },
  mortar: { wave: 'sine', from: 160, to: 60, dur: 0.25, gain: 0.35 },
  frost: { wave: 'triangle', from: 1200, to: 1500, dur: 0.1, gain: 0.12 },
  arc: { wave: 'sawtooth', from: 600, to: 2000, dur: 0.08, gain: 0.1, noise: true },
};
const FIRE_DEFAULT: Voice = FIRE.pulse;

const VOICES: Record<Exclude<Cue, `fire:${string}`>, Voice[]> = {
  hit: [{ wave: 'triangle', from: 300, to: 200, dur: 0.04, gain: 0.08, noise: true }],
  defeat: [{ wave: 'square', from: 520, to: 90, dur: 0.18, gain: 0.15, noise: true }],
  leak: [{ wave: 'sawtooth', from: 220, to: 110, dur: 0.35, gain: 0.25 }],
  waveCleared: [
    { wave: 'triangle', from: 660, to: 660, dur: 0.12, gain: 0.2 },
    { wave: 'triangle', from: 880, to: 880, dur: 0.2, gain: 0.2 },
  ],
  runWon: [
    { wave: 'triangle', from: 523, to: 523, dur: 0.15, gain: 0.25 },
    { wave: 'triangle', from: 659, to: 659, dur: 0.15, gain: 0.25 },
    { wave: 'triangle', from: 784, to: 784, dur: 0.4, gain: 0.25 },
  ],
  runLost: [
    { wave: 'sawtooth', from: 330, to: 300, dur: 0.3, gain: 0.2 },
    { wave: 'sawtooth', from: 260, to: 120, dur: 0.6, gain: 0.2 },
  ],
  click: [{ wave: 'square', from: 1000, to: 1000, dur: 0.03, gain: 0.08 }],
  build: [{ wave: 'triangle', from: 300, to: 700, dur: 0.12, gain: 0.2 }],
  sell: [{ wave: 'triangle', from: 700, to: 300, dur: 0.12, gain: 0.2 }],
  error: [{ wave: 'square', from: 140, to: 140, dur: 0.12, gain: 0.12 }],
  waveStart: [{ wave: 'sawtooth', from: 200, to: 400, dur: 0.3, gain: 0.15 }],
};

// Ambient loop: four chords, each LOOP_CHORD s, as summed sines with a periodic envelope so the loop seam is silent-free and click-free.
const LOOP_CHORD = 4;
const CHORDS = [
  [110, 164.81, 220, 261.63],
  [87.31, 130.81, 174.61, 220],
  [98, 146.83, 196, 246.94],
  [82.41, 123.47, 164.81, 207.65],
];

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private volumes: Pick<Settings, 'sfxVolume' | 'musicVolume'> = { sfxVolume: 0.8, musicVolume: 0.5 };
  private noise!: AudioBuffer;

  /** Call from a user gesture; creates the context and starts the music loop once. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = (this.ctx = new Ctor());
    this.sfx = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx.connect(ctx.destination);
    this.music.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    const src = ctx.createBufferSource();
    src.buffer = this.musicBuffer(ctx);
    src.loop = true; // buffer length is an exact loop period: seamless
    src.connect(this.music);
    src.start();
  }

  /** Applies the settings' effective volumes (zero while muted). */
  setVolumes(s: Settings) {
    this.volumes = effectiveVolumes(s);
    this.applyVolumes();
  }

  play(cue: Cue) {
    const ctx = this.ctx;
    if (!ctx || this.volumes.sfxVolume <= 0) return;
    const voices = cue.startsWith('fire:') ? [FIRE[cue.slice(5)] ?? FIRE_DEFAULT] : VOICES[cue as keyof typeof VOICES];
    let t = ctx.currentTime;
    for (const v of voices) {
      this.voice(ctx, v, t);
      t += v.dur * 0.8;
    }
  }

  playAll(cues: readonly Cue[]) {
    for (const c of cues) this.play(c);
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.volumes.sfxVolume, now, 0.02);
    // Squared for a more natural-feeling slider; music sits under effects.
    this.music.gain.setTargetAtTime(this.volumes.musicVolume ** 2 * 0.6, now, 0.05);
  }

  private voice(ctx: AudioContext, v: Voice, t: number) {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(v.gain, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);
    env.connect(this.sfx);
    const osc = ctx.createOscillator();
    osc.type = v.wave;
    osc.frequency.setValueAtTime(v.from, t);
    osc.frequency.exponentialRampToValueAtTime(v.to, t + v.dur);
    osc.connect(env);
    osc.start(t);
    osc.stop(t + v.dur + 0.02);
    if (v.noise) {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const ng = ctx.createGain();
      ng.gain.value = 0.5;
      n.connect(ng).connect(env);
      n.start(t);
      n.stop(t + v.dur + 0.02);
    }
  }

  private musicBuffer(ctx: AudioContext): AudioBuffer {
    const rate = ctx.sampleRate;
    const chordSamples = Math.round(LOOP_CHORD * rate);
    const buf = ctx.createBuffer(1, chordSamples * CHORDS.length, rate);
    const out = buf.getChannelData(0);
    for (let c = 0; c < CHORDS.length; c++) {
      // Each chord rings over two slots (wrapping), crossfading with the next, so the buffer end flows into its start.
      for (let i = 0; i < chordSamples * 2; i++) {
        const tt = i / rate;
        const env = Math.sin((Math.PI * i) / (chordSamples * 2)) ** 2;
        let s = 0;
        for (const f of CHORDS[c]) s += Math.sin(2 * Math.PI * f * tt) + 0.3 * Math.sin(4 * Math.PI * f * tt + 1);
        out[(c * chordSamples + i) % out.length] += (s / CHORDS[c].length) * env * 0.25;
      }
    }
    return buf;
  }
}

/** The one audio engine for the page. */
export const audio = new AudioEngine();
