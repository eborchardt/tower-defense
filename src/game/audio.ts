// WebAudio sound: synthesized effects for cues and one generated chillhop song (notes from ./music). All sound is generated, no assets.
// The AudioContext is created lazily on the first user gesture (browsers block audio before that).
// Verified by hand, not by tests. Never imported by the Simulation.
import type { Cue } from './cues';
import type { Settings } from './save';
import { effectiveVolumes } from './volume';
import { BAR_SECONDS, BEATS_PER_BAR, BPM, SONG_SEED, composeBar, dueBars, type Intensity, type Note } from './music';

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
  pulse: [{ wave: 'sine', from: 1800, to: 400, dur: 0.22, gain: 0.14, noise: true }],
  stomp: [{ wave: 'sine', from: 90, to: 35, dur: 0.45, gain: 0.4, noise: true }],
  click: [{ wave: 'square', from: 1000, to: 1000, dur: 0.03, gain: 0.08 }],
  build: [{ wave: 'triangle', from: 300, to: 700, dur: 0.12, gain: 0.2 }],
  sell: [{ wave: 'triangle', from: 700, to: 300, dur: 0.12, gain: 0.2 }],
  error: [{ wave: 'square', from: 140, to: 140, dur: 0.12, gain: 0.12 }],
  waveStart: [{ wave: 'sawtooth', from: 200, to: 400, dur: 0.3, gain: 0.15 }],
};

const BEAT = 60 / BPM;
/** How far ahead notes are scheduled, and how often the scheduler runs. */
const LOOKAHEAD = 0.4;
const TICK_MS = 100;
const CUTOFF = 2200;
const CUTOFF_MUFFLED = 600;
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private volumes: Pick<Settings, 'sfxVolume' | 'musicVolume'> = { sfxVolume: 0.8, musicVolume: 0.5 };
  private noise!: AudioBuffer;
  private lowpass!: BiquadFilterNode;
  private intensity: Intensity = 'calm';
  private muffled = false;
  private clock = { bar: 0, nextBarAt: 0 };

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
    // A gentle limiter on the master bus, so music at full volume plus effects can't clip.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    limiter.connect(ctx.destination);
    this.sfx.connect(limiter);
    this.music.connect(limiter);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = CUTOFF;
    this.lowpass.Q.value = 0.5;
    this.lowpass.connect(this.music);
    this.clock.nextBarAt = ctx.currentTime + 0.1;
    setInterval(() => this.schedule(), TICK_MS);
    // Hidden tab: suspend, and on return restart scheduling from now rather than catching up.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend();
      else void ctx.resume().then(() => (this.clock.nextBarAt = Math.max(this.clock.nextBarAt, ctx.currentTime + 0.05)));
    });
  }

  /** Drums play in 'wave'; takes effect from the next bar. */
  setIntensity(i: Intensity) {
    this.intensity = i;
  }

  /** Muffles the music (lower cutoff) while the run is paused or an overlay is over it. */
  setMuffled(m: boolean) {
    if (m === this.muffled) return;
    this.muffled = m;
    if (this.ctx) this.lowpass.frequency.setTargetAtTime(m ? CUTOFF_MUFFLED : CUTOFF, this.ctx.currentTime, 0.4);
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

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    // Each bar is composed only once it's due, so it reads the intensity as late as possible.
    const { bars, next } = dueBars(this.clock, ctx.currentTime, LOOKAHEAD);
    for (const { bar, at } of bars) {
      for (const n of composeBar(bar, SONG_SEED, this.intensity)) this.note(ctx, n, at + n.start * BEAT);
      this.crackle(ctx, at);
    }
    this.clock = next;
  }

  private envelope(ctx: AudioContext, t: number, peak: number, attack: number, hold: number, release: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, hold));
    g.gain.setTargetAtTime(0, t + Math.max(attack, hold), release / 3);
    g.connect(this.lowpass);
    return g;
  }

  private osc(ctx: AudioContext, type: OscillatorType, hz: number, out: AudioNode, t: number, end: number, detune = 0) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.detune.value = detune;
    o.connect(out);
    o.start(t);
    o.stop(end);
    return o;
  }

  private noiseBurst(ctx: AudioContext, t: number, dur: number, filter: BiquadFilterType, hz: number, gain: number) {
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.lowpass);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.02);
  }

  private note(ctx: AudioContext, n: Note, t: number) {
    const len = n.length * BEAT;
    const v = n.velocity;
    switch (n.instrument) {
      case 'kick': {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.3 * v, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        g.connect(this.lowpass);
        const o = this.osc(ctx, 'sine', 110, g, t, t + 0.4);
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        break;
      }
      case 'snare':
        this.noiseBurst(ctx, t, 0.18, 'bandpass', 1800, 0.15 * v);
        break;
      case 'hat':
        this.noiseBurst(ctx, t, 0.05, 'highpass', 7000, 0.1 * v);
        break;
      case 'bass': {
        const g = this.envelope(ctx, t, 0.2 * v, 0.03, len * 0.8, 0.15);
        this.osc(ctx, 'sine', midiHz(n.pitch!), g, t, t + len + 0.3);
        break;
      }
      case 'keys': {
        // Soft electric piano: detuned triangle pair plus a quiet sine octave, slow attack and long release.
        const g = this.envelope(ctx, t, 0.03 * v, 0.08, len * 0.7, 0.6);
        const end = t + len + 0.8;
        this.osc(ctx, 'triangle', midiHz(n.pitch!), g, t, end, -6);
        this.osc(ctx, 'triangle', midiHz(n.pitch!), g, t, end, 6);
        this.osc(ctx, 'sine', midiHz(n.pitch! + 12), g, t, end);
        break;
      }
      case 'melody': {
        const g = this.envelope(ctx, t, 0.07 * v, 0.03, len * 0.5, 0.3);
        this.osc(ctx, 'sine', midiHz(n.pitch!), g, t, t + len + 0.4);
        break;
      }
    }
  }

  /** Faint vinyl crackle: a few sparse, soft clicks across the bar. */
  private crackle(ctx: AudioContext, t: number) {
    const clicks = 4 + Math.floor(Math.random() * 6);
    for (let i = 0; i < clicks; i++) this.noiseBurst(ctx, t + Math.random() * BAR_SECONDS, 0.004, 'highpass', 3000, 0.02 + Math.random() * 0.03);
  }
}

/** The one audio engine for the page. */
export const audio = new AudioEngine();
