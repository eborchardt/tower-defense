import type { Run, SimEvent, TowerType } from '../sim';

export const TOWER_COLORS = {
  pulse: '#a78bfa', arc: '#fde047', frost: '#67e8f9', mortar: '#fb923c', lance: '#f472b6',
} as const;

/** Distinct silhouette per tower type, centred on (x, y). */
export function towerShape(ctx: CanvasRenderingContext2D, type: TowerType, x: number, y: number, r: number): void {
  ctx.beginPath();
  switch (type) {
    case 'arc': // star
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r * 0.5 : r;
        ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
      }
      ctx.closePath(); break;
    case 'frost': // hexagon
      for (let i = 0; i < 6; i++) ctx.lineTo(x + r * Math.cos((Math.PI / 3) * i), y + r * Math.sin((Math.PI / 3) * i));
      ctx.closePath(); break;
    case 'mortar': // squat square
      ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); break;
    case 'lance': // tall diamond
      ctx.moveTo(x, y - r * 1.2); ctx.lineTo(x + r * 0.6, y); ctx.lineTo(x, y + r * 1.2); ctx.lineTo(x - r * 0.6, y); ctx.closePath(); break;
    default:
      ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

export function drawTowers(ctx: CanvasRenderingContext2D, run: Run): void {
  for (const t of run.snapshot().towers) {
    towerShape(ctx, t.type, t.x, t.y, PAD_RADIUS - 6);
    ctx.fillStyle = TOWER_COLORS[t.type];
    ctx.shadowColor = TOWER_COLORS[t.type];
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

const BEAM_FRAMES = 6;
const BLAST_FRAMES = 14;
type Pt = { x: number; y: number };

/** Short-lived shot effects (beams, lightning, shell blasts, frost rings); feed it every step's events. */
export class ShotFx {
  private beams: Array<{ tower: TowerType; from: Pt; to: Pt; life: number; max: number }> = [];
  private blasts: Array<{ tower: TowerType; x: number; y: number; radius: number; life: number }> = [];
  push(events: SimEvent[]): void {
    for (const e of events) {
      // Mortar and Frost hits are shown by their blast, not a beam per enemy.
      if (e.type === 'shot' && e.tower !== 'mortar' && e.tower !== 'frost') {
        const max = e.tower === 'lance' ? 12 : BEAM_FRAMES;
        this.beams.push({ tower: e.tower, from: e.from, to: e.to, life: max, max });
      }
      if (e.type === 'blast') this.blasts.push({ tower: e.tower, x: e.x, y: e.y, radius: e.radius, life: BLAST_FRAMES });
    }
  }
  draw(ctx: CanvasRenderingContext2D): void {
    for (const b of this.beams) {
      ctx.globalAlpha = b.life / b.max;
      ctx.strokeStyle = TOWER_COLORS[b.tower];
      ctx.lineWidth = b.tower === 'lance' ? 5 : b.tower === 'arc' ? 2 : 3;
      ctx.beginPath();
      ctx.moveTo(b.from.x, b.from.y);
      if (b.tower === 'arc') {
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
      ctx.arc(b.x, b.y, b.radius * (b.tower === 'frost' ? k : 0.4 + 0.6 * k), 0, Math.PI * 2);
      if (b.tower === 'frost') {
        ctx.strokeStyle = TOWER_COLORS.frost; ctx.lineWidth = 3; ctx.stroke();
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
};

export const PAD_RADIUS = 22;
export const ENEMY_COLORS = {
  grunt: '#f97316', runner: '#facc15', tank: '#64748b', swarm: '#a3e635', flyer: '#38bdf8', boss: '#e11d48',
} as const;
export const ENEMY_RADIUS = 10;
const ENEMY_SIZE = { grunt: 10, runner: 8, tank: 13, swarm: 5, flyer: 9, boss: 20 } as const;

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
export function drawTopBar(ctx: CanvasRenderingContext2D, run: Run, speed = 1): void {
  const s = run.snapshot();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.fillRect(0, 0, run.map.width, 40);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`Lives ${s.lives}`, 16, 20);
  ctx.fillText(`Credits ${s.credits}`, 140, 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Score ${s.score}`, run.map.width - 140, 20);
  ctx.textAlign = 'center';
  ctx.fillText(`Wave ${s.wave}/${s.waveCount}`, run.map.width / 2, 20);
  ctx.fillText(`${speed}x (F)`, run.map.width / 2 + 140, 20);
  if (s.status === 'lost') {
    ctx.textAlign = 'right';
    ctx.fillText('Run lost', run.map.width - 16, 20);
  } else if (s.status === 'won') {
    ctx.textAlign = 'right';
    ctx.fillText(`Run won ${'*'.repeat(s.stars)}`, run.map.width - 16, 20);
  }
}

export function drawMap(ctx: CanvasRenderingContext2D, run: Run): void {
  const { width, height } = run.map;
  const bg = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.7);
  bg.addColorStop(0, COLORS.backgroundGlow);
  bg.addColorStop(1, COLORS.background);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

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
  ctx.lineWidth = 34;
  ctx.stroke();
  ctx.restore();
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
