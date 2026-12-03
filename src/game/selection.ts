// Tower selection panel and range rings (DOM-side; reads the Simulation only via snapshots).
import { SPECIALIZATIONS, type Run, type TowerSnapshot } from '../sim';
import { TOWER_COLORS } from './render';

export const TARGETING_LABEL = { first: 'First', last: 'Last', strongest: 'Strongest', closest: 'Closest' } as const;

/** The tower panel's title: its type and tier, e.g. "Mortar  T3". */
export const towerTitle = (t: TowerSnapshot): string => `${t.type[0].toUpperCase()}${t.type.slice(1)}  T${t.tier}`;

export function drawRange(ctx: CanvasRenderingContext2D, t: TowerSnapshot): void {
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.range, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(167, 139, 250, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Bottom-right glass panel for the selected tower. */
export function drawTowerPanel(ctx: CanvasRenderingContext2D, run: Run, t: TowerSnapshot): void {
  const w = 260, h = 154;
  const x = run.map.width - w - 16, y = run.map.height - h - 16;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = TOWER_COLORS[t.type];
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(towerTitle(t), x + 12, y + 10);
  ctx.font = '14px system-ui, sans-serif';
  const spec = SPECIALIZATIONS[t.type].find((s) => s.id === t.specialization);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(spec ? `${spec.name}: ${spec.description}` : 'No specialization', x + 12, y + 40);
  ctx.fillText(`Targeting: ${TARGETING_LABEL[t.targeting]}  [T]`, x + 12, y + 62);
  ctx.fillText(
    t.upgradeCost === null ? 'Max tier' : `Upgrade for ${t.upgradeCost}  [U]${t.tier === 2 ? ' - pick spec' : ''}`,
    x + 12, y + 84,
  );
  ctx.fillText(`Sell for ${t.sellValue}  [S]`, x + 12, y + 106);
  ctx.fillText('Esc to deselect', x + 12, y + 128);
}
