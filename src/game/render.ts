import type { Point, Run, SimEvent, TowerType } from '../sim';
import { drawScenery, type SceneryPiece } from './scenery';
import { TOP_BAR_TEXT, type TopBarIcon } from './topBar';
import type { Rect } from './rect';

export const TOWER_COLORS = {
  pulse: '#a78bfa', arc: '#fde047', frost: '#67e8f9', mortar: '#fb923c', lance: '#f472b6',
} as const;

/** Pink of the Jammer and of disruption (its rings and a disrupted tower's countdown). */
export const DISRUPTION_COLOR = '#e879f9';

/** A closed star of points spikes, alternating radius r and r * 0.5, first spike pointing up. */
export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points: number): void {
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI / points) * i - Math.PI / 2, d = i % 2 ? r * 0.5 : r;
    ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
  }
  ctx.closePath();
}

type ShapeFn = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => void;

interface TowerVisual {
  /** Distinct silhouette centred on (x, y); caller has begun the path. */
  shape: ShapeFn;
  /** Beam drawn per shot, or null when hits are shown by the blast instead. */
  beam: { width: number; frames: number; jagged: boolean } | null;
  /** Blast style: an expanding ring or a filled burst. */
  blast: 'ring' | 'burst';
}

/** Per-tower visual constants, alongside TOWER_COLORS. */
export const TOWER_VISUALS: Record<TowerType, TowerVisual> = {
  pulse: {
    shape: (ctx, x, y, r) => ctx.arc(x, y, r, 0, Math.PI * 2),
    beam: { width: 3, frames: 6, jagged: false }, blast: 'burst',
  },
  arc: { // star; lightning beam
    shape: (ctx, x, y, r) => starPath(ctx, x, y, r, 5),
    beam: { width: 2, frames: 6, jagged: true }, blast: 'burst',
  },
  frost: { // hexagon; hits shown by its expanding ring
    shape: (ctx, x, y, r) => {
      for (let i = 0; i < 6; i++) ctx.lineTo(x + r * Math.cos((Math.PI / 3) * i), y + r * Math.sin((Math.PI / 3) * i));
      ctx.closePath();
    },
    beam: null, blast: 'ring',
  },
  mortar: { // squat square; hits shown by the shell burst
    shape: (ctx, x, y, r) => ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7),
    beam: null, blast: 'burst',
  },
  lance: { // tall diamond; thick lingering beam
    shape: (ctx, x, y, r) => {
      ctx.moveTo(x, y - r * 1.2); ctx.lineTo(x + r * 0.6, y); ctx.lineTo(x, y + r * 1.2); ctx.lineTo(x - r * 0.6, y); ctx.closePath();
    },
    beam: { width: 5, frames: 12, jagged: false }, blast: 'burst',
  },
};

/** Distinct silhouette per tower type, centred on (x, y). */
export function towerShape(ctx: CanvasRenderingContext2D, type: TowerType, x: number, y: number, r: number): void {
  ctx.beginPath();
  TOWER_VISUALS[type].shape(ctx, x, y, r);
}

/** Colour of a disrupted tower and its countdown ring. */
export const DISRUPTED_COLOR = '#64748b';

/** Towers; a disrupted one is drawn grey with a ring shrinking as its time runs out, and flickers unless reduced motion is on. */
export function drawTowers(ctx: CanvasRenderingContext2D, run: Run, reducedMotion: boolean, now: number): void {
  for (const t of run.snapshot().towers) {
    const disrupted = t.disruptedSecondsLeft > 0;
    towerShape(ctx, t.type, t.x, t.y, PAD_RADIUS - 6);
    ctx.fillStyle = disrupted ? DISRUPTED_COLOR : TOWER_COLORS[t.type];
    ctx.shadowColor = TOWER_COLORS[t.type];
    ctx.shadowBlur = disrupted ? 0 : 12;
    if (disrupted && !reducedMotion) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(now / 37 + t.id * 1.7));
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (!disrupted) continue;
    const left = t.disruptedSecondsTotal > 0 ? Math.min(1, t.disruptedSecondsLeft / t.disruptedSecondsTotal) : 1;
    ctx.beginPath();
    ctx.arc(t.x, t.y, PAD_RADIUS, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    ctx.strokeStyle = DISRUPTION_COLOR;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (!reducedMotion) {
      // static: a few short random dashes across the tower
      ctx.strokeStyle = 'rgba(226,232,240,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const yy = t.y + (Math.random() * 2 - 1) * (PAD_RADIUS - 8);
        const xx = t.x + (Math.random() * 2 - 1) * (PAD_RADIUS - 12);
        ctx.moveTo(xx - 5, yy); ctx.lineTo(xx + 5, yy);
      }
      ctx.stroke();
    }
  }
}

const BLAST_FRAMES = 14;

/** Short-lived shot effects (beams, lightning, shell blasts, frost rings); feed it every step's events. */
export class ShotFx {
  private beams: Array<{ tower: TowerType; from: Point; to: Point; life: number; max: number }> = [];
  private blasts: Array<{ tower: TowerType; x: number; y: number; radius: number; life: number }> = [];
  push(events: SimEvent[]): void {
    for (const e of events) {
      const beam = e.type === 'shot' && TOWER_VISUALS[e.tower].beam;
      if (e.type === 'shot' && beam) this.beams.push({ tower: e.tower, from: e.from, to: e.to, life: beam.frames, max: beam.frames });
      if (e.type === 'blast') this.blasts.push({ tower: e.tower, x: e.x, y: e.y, radius: e.radius, life: BLAST_FRAMES });
    }
  }
  draw(ctx: CanvasRenderingContext2D): void {
    for (const b of this.beams) {
      ctx.globalAlpha = b.life / b.max;
      ctx.strokeStyle = TOWER_COLORS[b.tower];
      const beam = TOWER_VISUALS[b.tower].beam!;
      ctx.lineWidth = beam.width;
      ctx.beginPath();
      ctx.moveTo(b.from.x, b.from.y);
      if (beam.jagged) {
        // jagged lightning: zigzag perpendicular to the bolt
        const n = 5, dx = b.to.x - b.from.x, dy = b.to.y - b.from.y;
        const len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        for (let i = 1; i < n; i++) {
          const o = i % 2 ? 6 : -6;
          ctx.lineTo(b.from.x + (dx * i) / n + nx * o, b.from.y + (dy * i) / n + ny * o);
        }
      }
      ctx.lineTo(b.to.x, b.to.y);
      ctx.stroke();
      b.life--;
    }
    for (const b of this.blasts) {
      const k = 1 - b.life / BLAST_FRAMES;
      ctx.globalAlpha = (b.life / BLAST_FRAMES) * 0.6;
      ctx.beginPath();
      const ring = TOWER_VISUALS[b.tower].blast === 'ring';
      ctx.arc(b.x, b.y, b.radius * (ring ? k : 0.4 + 0.6 * k), 0, Math.PI * 2);
      if (ring) {
        ctx.strokeStyle = TOWER_COLORS[b.tower]; ctx.lineWidth = 3; ctx.stroke();
      } else {
        ctx.fillStyle = TOWER_COLORS[b.tower]; ctx.fill();
      }
      b.life--;
    }
    ctx.globalAlpha = 1;
    this.beams = this.beams.filter((b) => b.life > 0);
    this.blasts = this.blasts.filter((b) => b.life > 0);
  }
}

export const COLORS = {
  background: '#0f172a',
  backgroundGlow: '#1e293b',
  pathGlow: 'rgba(56, 189, 248, 0.35)',
  pathCore: '#7dd3fc',
  padFill: 'rgba(148, 163, 184, 0.10)',
  padStroke: 'rgba(148, 163, 184, 0.55)',
  pathRim: 'rgba(125, 211, 252, 0.7)',
  pathBed: '#0f1a2e',
};

export const PAD_RADIUS = 22;
/** Width of the path's glow stroke. */
export const PATH_GLOW_WIDTH = 34;
export const ENEMY_COLORS = {
  grunt: '#f97316', runner: '#facc15', tank: '#64748b', swarm: '#a3e635', flyer: '#38bdf8', boss: '#e11d48', jammer: DISRUPTION_COLOR,
} as const;
export const ENEMY_RADIUS = 10;
const ENEMY_SIZE = { grunt: 10, runner: 8, tank: 13, swarm: 5, flyer: 9, boss: 20, jammer: 11 } as const;

function enemyShape(ctx: CanvasRenderingContext2D, type: keyof typeof ENEMY_SIZE, x: number, y: number, r: number): void {
  ctx.beginPath();
  switch (type) {
    case 'runner': // forward-pointing triangle
      ctx.moveTo(x + r, y); ctx.lineTo(x - r, y - r); ctx.lineTo(x - r, y + r); ctx.closePath(); break;
    case 'tank': // armored square
      ctx.rect(x - r, y - r, r * 2, r * 2); break;
    case 'flyer': // diamond, drawn lifted above the path
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); break;
    case 'boss': // hexagon
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        if (i === 0) ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
        else ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
      }
      ctx.closePath(); break;
    case 'jammer': // eight-point spiked star (an emitter)
      starPath(ctx, x, y, r, 8); break;
    default:
      ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

export function drawEnemies(ctx: CanvasRenderingContext2D, run: Run): void {
  for (const e of run.snapshot().enemies) {
    const r = ENEMY_SIZE[e.type];
    const y = e.type === 'flyer' ? e.y - 8 : e.y;
    if (e.type === 'flyer') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 4, r, r / 2, 0, 0, Math.PI * 2); ctx.fill();
    }
    enemyShape(ctx, e.type, e.x, y, r);
    ctx.fillStyle = ENEMY_COLORS[e.type];
    ctx.fill();
    if (e.slowed) {
      ctx.strokeStyle = TOWER_COLORS.frost; ctx.lineWidth = 2; ctx.stroke();
    } else if (e.type === 'jammer') {
      ctx.strokeStyle = '#fdf4ff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(e.x, y, r * 0.25, 0, Math.PI * 2); ctx.fillStyle = '#fdf4ff'; ctx.fill();
    } else if (e.type === 'tank' || e.type === 'boss') {
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Health indicator
    const w = Math.max(16, r * 2);
    const frac = Math.max(0, e.health / e.maxHealth);
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.fillRect(e.x - w / 2, y - r - 7, w, 3);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(e.x - w / 2, y - r - 7, w * frac, 3);
  }
}

/** Glass top bar: lives and wave X/N. */
export function drawTopBar(ctx: CanvasRenderingContext2D, run: Run, speed = 1, keyHint = true): void {
  const s = run.snapshot();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.fillRect(0, 0, run.map.width, 40);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const t = TOP_BAR_TEXT;
  const mid = (r: Rect) => r.y + r.h / 2;
  ctx.textAlign = 'left';
  ctx.fillText(`Lives ${s.lives}`, t.lives.x, mid(t.lives));
  ctx.fillText(`Credits ${s.credits}`, t.credits.x, mid(t.credits));
  ctx.textAlign = 'right';
  ctx.fillText(`Score ${s.score}`, t.score.x + t.score.w, mid(t.score));
  ctx.textAlign = 'center';
  ctx.fillText(`Wave ${s.wave}/${s.waveCount}`, t.wave.x + t.wave.w / 2, mid(t.wave));
  ctx.fillText(keyHint ? `${speed}x (F)` : `${speed}x`, t.speed.x + t.speed.w / 2, mid(t.speed));
  ctx.textAlign = 'right';
  if (s.status === 'lost') ctx.fillText('Run lost', t.result.x + t.result.w, mid(t.result));
  else if (s.status === 'won') ctx.fillText(`Run won ${'*'.repeat(s.stars)}`, t.result.x + t.result.w, mid(t.result));
  ctx.textBaseline = 'alphabetic';
}

/** A square icon button (pause, mute or settings), drawn with Canvas shapes; highlighted on hover. */
export function drawIconButton(ctx: CanvasRenderingContext2D, b: Rect, icon: TopBarIcon, over: boolean): void {
  ctx.save();
  ctx.fillStyle = over ? '#334155' : '#1e293b';
  ctx.strokeStyle = over ? '#a78bfa' : '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 6);
  ctx.fill();
  ctx.stroke();
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, u = b.w / 32;
  ctx.fillStyle = ctx.strokeStyle = '#e2e8f0';
  ctx.lineCap = 'round';
  if (icon === 'pause') {
    ctx.fillRect(cx - 7 * u, cy - 8 * u, 5 * u, 16 * u);
    ctx.fillRect(cx + 2 * u, cy - 8 * u, 5 * u, 16 * u);
  } else if (icon === 'settings') {
    ctx.lineWidth = 3 * u;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 6 * u, cy + Math.sin(a) * 6 * u);
      ctx.lineTo(cx + Math.cos(a) * 10 * u, cy + Math.sin(a) * 10 * u);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 6 * u, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Speaker: box plus cone.
    const sx = cx - 4 * u;
    ctx.beginPath();
    ctx.moveTo(sx - 6 * u, cy - 4 * u);
    ctx.lineTo(sx - 2 * u, cy - 4 * u);
    ctx.lineTo(sx + 4 * u, cy - 9 * u);
    ctx.lineTo(sx + 4 * u, cy + 9 * u);
    ctx.lineTo(sx - 2 * u, cy + 4 * u);
    ctx.lineTo(sx - 6 * u, cy + 4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2 * u;
    if (icon === 'mute') {
      for (const r of [5, 9]) {
        ctx.beginPath();
        ctx.arc(sx + 4 * u, cy, r * u, -Math.PI / 4, Math.PI / 4);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.5 * u;
      ctx.beginPath();
      ctx.moveTo(cx - 11 * u, cy - 11 * u);
      ctx.lineTo(cx + 11 * u, cy + 11 * u);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The static map: background, Scenery, path with its rim, and pads. Drawn once per run into the map layer. */
export function drawMap(ctx: CanvasRenderingContext2D, run: Run, scenery: readonly SceneryPiece[]): void {
  const { width, height } = run.map;
  const bg = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.7);
  bg.addColorStop(0, COLORS.backgroundGlow);
  bg.addColorStop(1, COLORS.background);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  drawScenery(ctx, scenery);

  ctx.beginPath();
  const steps = Math.ceil(run.pathLength / 4);
  for (let i = 0; i <= steps; i++) {
    const p = run.pointAt((i / steps) * run.pathLength);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.shadowColor = COLORS.pathCore;
  ctx.shadowBlur = 24;
  ctx.strokeStyle = COLORS.pathGlow;
  ctx.lineWidth = PATH_GLOW_WIDTH;
  ctx.stroke();
  ctx.restore();
  // Rim: a thin edge line on both sides of the glow (a wide light stroke, hollowed by a slightly narrower dark one).
  ctx.strokeStyle = COLORS.pathRim;
  ctx.lineWidth = PATH_GLOW_WIDTH + 2;
  ctx.stroke();
  ctx.strokeStyle = COLORS.pathBed;
  ctx.lineWidth = PATH_GLOW_WIDTH - 1;
  ctx.stroke();
  ctx.strokeStyle = COLORS.pathGlow;
  ctx.lineWidth = PATH_GLOW_WIDTH - 1;
  ctx.stroke();
  ctx.strokeStyle = COLORS.pathCore;
  ctx.lineWidth = 3;
  ctx.stroke();

  for (const pad of run.snapshot().pads) {
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, PAD_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.padFill;
    ctx.fill();
    ctx.strokeStyle = COLORS.padStroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
