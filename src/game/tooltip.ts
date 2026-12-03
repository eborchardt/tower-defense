// Hover tooltips for build menu and tower menu options. Placed beside the menu, on the side facing the
// screen centre, kept inside the menu safe area, and drawn above everything else.
import { type Point, type TowerSnapshot, type TowerType } from '../sim';
import { specializationSummary, targetingText, tierChange, towerSummary, type TextLine } from './guideText';
import { MENU_SAFE_AREA, OPTION_RADIUS, type MenuLayout } from './menuLayout';
import type { TowerOption } from './menus';
import { SCREEN } from './ui';

export interface Tooltip {
  title: string;
  description?: string;
  lines: TextLine[];
  /** Credits still missing, shown as a red line. */
  need?: number;
}

const shortfall = (cost: number, credits: number) => (credits >= cost ? undefined : cost - credits);

export function buildTooltip(type: TowerType, credits: number): Tooltip {
  const t = towerSummary(type, 1);
  return { title: t.name, description: t.description, lines: [{ label: 'Cost', value: `${t.cost}` }, ...t.lines], need: shortfall(t.cost, credits) };
}

export function towerTooltip(o: TowerOption, t: TowerSnapshot, credits: number): Tooltip {
  const a = o.action;
  if (a.kind === 'specialize') {
    const s = specializationSummary(t.type, a.specialization);
    return { title: `${s.name} (tier 3)`, description: s.description, lines: [{ label: 'Cost', value: `${s.cost}` }, ...s.changes], need: shortfall(s.cost, credits) };
  }
  if (a.kind === 'upgrade') {
    const c = tierChange(t.type, t.tier);
    if (!c) return { title: 'Max tier', lines: [{ label: 'Tier', value: `${t.tier}` }] };
    return { title: `Upgrade to tier ${c.to}`, lines: [{ label: 'Cost', value: `${c.cost}` }, ...c.lines], need: shortfall(c.cost, credits) };
  }
  if (a.kind === 'targeting') {
    const m = targetingText(t.targeting);
    return { title: 'Targeting (T)', lines: [m.current, m.next] };
  }
  return { title: 'Sell (S)', lines: [{ label: 'Refund', value: `${t.sellValue} credits` }] };
}

const W = 300;
const PAD = 12;
const TITLE_H = 22;
const DESC_H = 20;
const LINE_H = 19;
const LABEL_W = 86;
const FONT = 'system-ui, sans-serif';

/** Wraps text into lines that fit `width`. */
function wrap(ctx: CanvasRenderingContext2D, s: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export function drawTooltip(ctx: CanvasRenderingContext2D, pad: Point, layout: MenuLayout, tip: Tooltip): void {
  ctx.save();
  ctx.font = `400 13px ${FONT}`;
  const desc = tip.description ? wrap(ctx, tip.description, W - 2 * PAD) : [];
  const valueLines = tip.lines.map((l) => wrap(ctx, l.value, W - 2 * PAD - LABEL_W));
  const rows = valueLines.reduce((n, v) => n + v.length, 0) + (tip.need ? 1 : 0);
  const h = PAD * 2 + TITLE_H + desc.length * DESC_H + rows * LINE_H;

  // Beside the menu, towards the screen centre; clamped into the safe area.
  const reach = layout.radius + OPTION_RADIUS + 10;
  const s = MENU_SAFE_AREA;
  let x = pad.x < SCREEN.width / 2 ? pad.x + reach : pad.x - reach - W;
  let y = pad.y - h / 2;
  x = Math.min(Math.max(x, s.left), s.right - W);
  y = Math.min(Math.max(y, s.top), s.bottom - h);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, W, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let cy = y + PAD;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(tip.title, x + PAD, cy);
  cy += TITLE_H;
  ctx.font = `400 13px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  for (const d of desc) {
    ctx.fillText(d, x + PAD, cy);
    cy += DESC_H;
  }
  tip.lines.forEach((l, i) => {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(l.label, x + PAD, cy);
    ctx.fillStyle = l.warning ? '#f87171' : '#e2e8f0';
    for (const v of valueLines[i]) {
      ctx.fillText(v, x + PAD + LABEL_W, cy);
      cy += LINE_H;
    }
  });
  if (tip.need) {
    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = '#f87171';
    ctx.fillText(`Need ${tip.need} more credits`, x + PAD, cy);
  }
  ctx.restore();
}
