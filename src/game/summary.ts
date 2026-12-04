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

/** Summary rows: the first row's centre below the panel top, spacing, and padding below the last row's centre. */
const ROWS = { top: 62, step: 25, bottom: 34 } as const;
const ROW_COUNT = summaryRows({ enemies: 0, defeats: 0, leaks: 0, livesLost: 0, damage: 0, bounty: 0, score: 0, credits: 0, towerSecondsDisrupted: 0 }).length;
const PANEL = { w: 380, h: ROWS.top + (ROW_COUNT - 1) * ROWS.step + ROWS.bottom, y: 64 } as const;

/** Mobile view: the panel drawn in UI units at this scale, its top-left at (x, y), centred near the map's top. */
export interface SummaryFit { scale: number; x: number; y: number }

/** Smallest text in the panel is 17 design units: drawn at least 14 CSS px. */
export function summaryFit(map: { x: number; y: number; width: number }): SummaryFit {
  const scale = Math.min(1, map.width / (PANEL.w + 16));
  const s = Math.max(14 / 17, scale);
  return { scale: s, x: map.x + (map.width - PANEL.w * s) / 2, y: map.y + 8 };
}

/** The summary's design coordinates of UI point p under fit f. */
export const intoSummary = (f: SummaryFit, p: Point): Point => ({ x: panelX() + (p.x - f.x) / f.scale, y: PANEL.y + (p.y - f.y) / f.scale });

/** Draws the summary in UI units under fit f (the caller has set the UI transform). */
export function drawSummaryAt(ctx: CanvasRenderingContext2D, s: WaveSummary, now: number, f: SummaryFit): void {
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.scale, f.scale);
  ctx.translate(-panelX(), -PANEL.y);
  drawSummary(ctx, s, now);
  ctx.restore();
}
const panelX = () => (SCREEN.width - PANEL.w) / 2;

export function summaryExpired(s: WaveSummary, now: number): boolean {
  return now - s.shownAt > SUMMARY_SECONDS * 1000;
}

export function overSummary(p: Point): boolean {
  const x = panelX();
  return p.x >= x && p.x <= x + PANEL.w && p.y >= PANEL.y && p.y <= PANEL.y + PANEL.h;
}

/** The label/value rows of a wave summary, in display order. */
export function summaryRows(st: WaveStats): Array<[string, string]> {
  return [
    ['Defeated', `${st.defeats} / ${st.enemies}`],
    ['Leaked', st.leaks ? `${st.leaks} (−${st.livesLost} lives)` : '0'],
    ['Damage dealt', `${st.damage}`],
    ['Tower-seconds disrupted', `${Math.round(st.towerSecondsDisrupted * 10) / 10}`],
    ['Credits earned', `+${st.credits}`],
    ['Score', `+${st.score}`],
  ];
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
  const rows = summaryRows(st);
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const y = PANEL.y + ROWS.top + i * ROWS.step;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(label, x + 28, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = label === 'Leaked' && st.leaks ? '#f87171' : '#e2e8f0';
    ctx.fillText(value, x + PANEL.w - 28, y);
  });
  ctx.restore();
}
