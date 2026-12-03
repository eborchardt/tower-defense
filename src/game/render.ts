import type { Run } from '../sim';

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
export function drawTopBar(ctx: CanvasRenderingContext2D, run: Run): void {
  const s = run.snapshot();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.fillRect(0, 0, run.map.width, 40);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`Lives ${s.lives}`, 16, 20);
  ctx.textAlign = 'center';
  ctx.fillText(`Wave ${s.wave}/${s.waveCount}`, run.map.width / 2, 20);
  if (s.status === 'lost') {
    ctx.textAlign = 'right';
    ctx.fillText('Run lost', run.map.width - 16, 20);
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
