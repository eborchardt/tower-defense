// Visual polish driven by Simulation events: floating numbers, particle bursts, screen shake and glow.
// fxFor is pure (tested in node); FxLayer owns render-only state and never feeds back into the Simulation.
import type { AbilityKind, SimEvent } from '../sim';
import { DISRUPTION_COLOR } from './render';

export interface FxOptions {
  screenShake: boolean;
  reducedMotion: boolean;
}

export type FxSpawn =
  | { kind: 'number'; x: number; y: number; text: string; color: string }
  | { kind: 'burst'; x: number; y: number; count: number; color: string }
  | { kind: 'shake'; amount: number }
  /** A ring growing to `radius` over `seconds` (an ability's warning). */
  | { kind: 'warning'; x: number; y: number; radius: number; seconds: number }
  /** A fading wave when an ability hits: a pulse wave or a stomp shockwave. */
  | { kind: 'wave'; x: number; y: number; radius: number; ability: AbilityKind };

const DAMAGE_COLOR = '#f8fafc';
const CREDIT_COLOR = '#fbbf24';
const HIT_COLOR = '#fde68a';
const DEFEAT_COLOR = '#fb7185';

interface AbilityVisual {
  color: string;
  /** Screen shake when it hits; 0 for none. */
  shake: number;
  /** Render frames the hit's wave lasts. */
  frames: number;
  /** Wave radius as a fraction of the ability radius at progress k (0..1), unless reduced motion holds it at 1. */
  grow: (k: number) => number;
  /** Wave stroke width at progress k. */
  width: (k: number) => number;
}

/** How each ability's hit looks: the pulse holds at the radius, the stomp's shockwave rushes out thick. */
const ABILITY_VISUALS: Record<AbilityKind, AbilityVisual> = {
  pulse: { color: DISRUPTION_COLOR, shake: 0, frames: 24, grow: (k) => 0.85 + 0.15 * k, width: () => 4 },
  stomp: { color: '#fda4af', shake: 6, frames: 32, grow: (k) => 0.3 + 0.7 * k, width: (k) => 8 * (1 - k) + 2 },
};

/** Effects to spawn for one step's events. */
export function fxFor(events: readonly SimEvent[], o: FxOptions): FxSpawn[] {
  const out: FxSpawn[] = [];
  const burst = (n: number) => (o.reducedMotion ? Math.ceil(n / 4) : n);
  const shake = (amount: number) => {
    if (o.screenShake) out.push({ kind: 'shake', amount: o.reducedMotion ? amount / 2 : amount });
  };
  for (const e of events) {
    switch (e.type) {
      case 'shot':
        out.push({ kind: 'number', x: e.to.x, y: e.to.y, text: String(e.damage), color: DAMAGE_COLOR });
        out.push({ kind: 'burst', x: e.to.x, y: e.to.y, count: burst(4), color: HIT_COLOR });
        break;
      case 'defeat':
        out.push({ kind: 'number', x: e.x, y: e.y, text: `+${e.credits}`, color: CREDIT_COLOR });
        out.push({ kind: 'burst', x: e.x, y: e.y, count: burst(14), color: DEFEAT_COLOR });
        break;
      case 'leak':
        shake(8);
        break;
      case 'disruptWarning':
        out.push({ kind: 'warning', x: e.x, y: e.y, radius: e.radius, seconds: e.seconds });
        break;
      case 'disrupt':
        out.push({ kind: 'wave', x: e.x, y: e.y, radius: e.radius, ability: e.ability });
        if (ABILITY_VISUALS[e.ability].shake) shake(ABILITY_VISUALS[e.ability].shake);
        break;
      case 'blast':
        if (e.tower === 'mortar') shake(2);
        break;
    }
  }
  return out;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string }
interface Ring { x: number; y: number; radius: number; frames: number; life: number; kind: 'warning' | AbilityKind }
const WARNING_COLOR = '#f0abfc';
const MAX_RINGS = 60;

interface Floater { x: number; y: number; text: string; color: string; life: number }

const MAX_PARTICLES = 600;
const MAX_FLOATERS = 120;
const FLOAT_FRAMES = 45;

/** Render-side effect state. Ages per render frame; Math.random is fine here (not the Simulation). */
export class FxLayer {
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private shake = 0;
  private rings: Ring[] = [];
  constructor(private options: () => FxOptions) {}

  push(events: readonly SimEvent[]): void {
    const o = this.options();
    for (const f of fxFor(events, o)) {
      if (f.kind === 'number') {
        if (this.floaters.length < MAX_FLOATERS) this.floaters.push({ ...f, life: FLOAT_FRAMES });
      } else if (f.kind === 'burst') {
        for (let i = 0; i < f.count && this.particles.length < MAX_PARTICLES; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = (o.reducedMotion ? 0.6 : 1.5) * (0.5 + Math.random());
          const max = 20 + Math.random() * 15;
          this.particles.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, color: f.color });
        }
      } else if (f.kind === 'warning' || f.kind === 'wave') {
        if (this.rings.length >= MAX_RINGS) continue;
        // ~60 render frames per second
        const frames = f.kind === 'warning' ? Math.max(1, Math.round(f.seconds * 60)) : ABILITY_VISUALS[f.ability].frames;
        this.rings.push({ x: f.x, y: f.y, radius: f.radius, frames, life: frames, kind: f.kind === 'warning' ? 'warning' : f.ability });
      } else this.shake = Math.min(14, Math.max(this.shake, f.amount));
    }
  }

  /** Apply the current shake offset; call before drawing the world (inside ctx.save/restore). */
  applyShake(ctx: CanvasRenderingContext2D): void {
    if (!this.options().screenShake) this.shake = 0;
    if (this.shake < 0.2) return;
    ctx.translate((Math.random() * 2 - 1) * this.shake, (Math.random() * 2 - 1) * this.shake);
    this.shake *= 0.85;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const reduced = this.options().reducedMotion;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life--;
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const r of this.rings) {
      const k = 1 - r.life / r.frames;
      if (r.kind === 'warning') {
        ctx.strokeStyle = WARNING_COLOR;
        // grows to the full radius as the warning runs out
        ctx.globalAlpha = 0.35 + 0.5 * k;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.radius * k, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const v = ABILITY_VISUALS[r.kind];
        ctx.strokeStyle = v.color;
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.lineWidth = v.width(k);
        ctx.beginPath(); ctx.arc(r.x, r.y, r.radius * (reduced ? 1 : v.grow(k)), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.15;
        ctx.fillStyle = v.color;
        ctx.fill();
      }
      r.life--;
    }
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const k = 1 - f.life / FLOAT_FRAMES;
      ctx.globalAlpha = Math.min(1, (f.life / FLOAT_FRAMES) * 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - 10 - (reduced ? 6 : 24) * k);
      f.life--;
    }
    ctx.restore();
    this.particles = this.particles.filter((p) => p.life > 0);
    this.floaters = this.floaters.filter((f) => f.life > 0);
    this.rings = this.rings.filter((r) => r.life > 0);
  }
}

/** Soft additive glow around a point (towers, enemies, beams). Cheap: one radial gradient fill. */
export function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 0.35): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
