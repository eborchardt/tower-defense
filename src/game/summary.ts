// The wave summary panel: shows a cleared wave's stats for a few seconds (render-only).
import type { Point, WaveStats } from '../sim';
import { SCREEN } from './ui';

/** How long a summary stays up, in real seconds. */
export const SUMMARY_SECONDS = 6;

export interface WaveSummary {
  wave: number;
  stats: WaveStats;
  /** performance.now() when it appeared. */
  shownAt: number;
}

const PANEL = { w: 360, h: 196, y: 64 } as const;
const panelX = () => (SCREEN.width - PANEL.w) / 2;

export function summaryExpired(s: WaveSummary, now: number): boolean {
  return now - s.shownAt > SUMMARY_SECONDS * 1000;
}

export function overSummary(p: Point): boolean {
  const x = panelX();
  return p.x >= x && p.x <= x + PANEL.w && p.y >= PANEL.y && p.y <= PANEL.y + PANEL.h;
}

export function drawSummary(ctx: CanvasRenderingContext2D, s: WaveSummary, now: number): void {
  const x = panelX();
  const left = Math.max(0, 1 - (now - s.shownAt) / (SUMMARY_SECONDS * 1000));
  ctx.save();
  ctx.globalAlpha = Math.min(1, left * 4); // fade out over the last quarter
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, PANEL.y, PANEL.w, PANEL.h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a78bfa';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText(`Wave ${s.wave} cleared`, x + PANEL.w / 2, PANEL.y + 28);

  const st = s.stats;
  const rows: Array<[string, string]> = [
    ['Defeated', `${st.defeats} / ${st.enemies}`],
    ['Leaked', st.leaks ? `${st.leaks} (−${st.livesLost} lives)` : '0'],
    ['Damage dealt', `${st.damage}`],
    ['Credits earned', `+${st.credits}`],
    ['Score', `+${st.score}`],
  ];
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const y = PANEL.y + 62 + i * 25;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(label, x + 28, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = label === 'Leaked' && st.leaks ? '#f87171' : '#e2e8f0';
    ctx.fillText(value, x + PANEL.w - 28, y);
  });
  ctx.restore();
}
