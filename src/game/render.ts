import type { Run, SimEvent } from '../sim';

export const TOWER_COLORS = { pulse: '#a78bfa' } as const;

export function drawTowers(ctx: CanvasRenderingContext2D, run: Run): void {
  for (const t of run.snapshot().towers) {
    ctx.beginPath();
    ctx.arc(t.x, t.y, PAD_RADIUS - 6, 0, Math.PI * 2);
    ctx.fillStyle = TOWER_COLORS[t.type];
    ctx.shadowColor = TOWER_COLORS[t.type];
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

const BEAM_FRAMES = 6;

/** Short-lived beams for recent shots; feed it every step's events. */
export class ShotFx {
  private beams: Array<{ from: { x: number; y: number }; to: { x: number; y: number }; life: number }> = [];
  push(events: SimEvent[]): void {
    for (const e of events) if (e.type === 'shot') this.beams.push({ from: e.from, to: e.to, life: BEAM_FRAMES });
  }
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.strokeStyle = TOWER_COLORS.pulse;
    ctx.lineWidth = 3;
    for (const b of this.beams) {
      ctx.globalAlpha = b.life / BEAM_FRAMES;
      ctx.beginPath();
      ctx.moveTo(b.from.x, b.from.y);
      ctx.lineTo(b.to.x, b.to.y);
      ctx.stroke();
      b.life--;
    }
    ctx.globalAlpha = 1;
    this.beams = this.beams.filter((b) => b.life > 0);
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
export const ENEMY_COLORS = { grunt: '#f97316' } as const;
export const ENEMY_RADIUS = 10;

export function drawEnemies(ctx: CanvasRenderingContext2D, run: Run): void {
  for (const e of run.snapshot().enemies) {
    ctx.beginPath();
    ctx.arc(e.x, e.y, ENEMY_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = ENEMY_COLORS[e.type];
    ctx.fill();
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
