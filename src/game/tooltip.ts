// Hover tooltips for build menu and tower menu options. Placed by placeTooltip beside the menu (never over
// its options where there is room), kept inside the menu safe area, and drawn above everything else.
import { MAX_TIER, type Point, type TowerSnapshot, type TowerType } from '../sim';
import { specializationSummary, targetingText, tierChange, towerSummary, type TextLine } from './guideText';
import { OPTION_RADIUS, type MenuLayout, type SafeArea } from './menuLayout';
import type { Rect } from './rect';
import type { TowerOption } from './menus';
import { FONT, MUTED, TEXT, WARN } from './textStyle';
import { placeTooltip, TOOLTIP_WIDTH } from './tooltipPlacement';
import { BODY_TEXT } from './mobileView';

export interface Tooltip {
  title: string;
  description?: string;
  lines: TextLine[];
  /** Credits still missing, shown as a red line. */
  need?: number;
}

/** A Cost line plus the shortfall, for anything bought with `cost` credits. */
const priced = (cost: number, credits: number, lines: TextLine[]): Pick<Tooltip, 'lines' | 'need'> => ({
  lines: [{ label: 'Cost', value: `${cost}` }, ...lines],
  need: credits >= cost ? undefined : cost - credits,
});

export function buildTooltip(type: TowerType, credits: number): Tooltip {
  const summary = towerSummary(type, 1);
  return { title: summary.name, description: summary.description, ...priced(summary.cost, credits, summary.lines) };
}

export function towerTooltip(option: TowerOption, tower: TowerSnapshot, credits: number): Tooltip {
  const action = option.action;
  if (action.kind === 'specialize') {
    const spec = specializationSummary(tower.type, action.specialization);
    return { title: `${spec.name} (tier ${MAX_TIER})`, description: spec.description, ...priced(spec.cost, credits, spec.changes) };
  }
  if (action.kind === 'upgrade') {
    const change = tierChange(tower.type, tower.tier);
    if (!change) return { title: 'Max tier', lines: [{ label: 'Tier', value: `${tower.tier}` }] };
    return { title: `Upgrade to tier ${change.to}`, ...priced(change.cost, credits, change.lines) };
  }
  if (action.kind === 'targeting') {
    const modes = targetingText(tower.targeting);
    return { title: 'Targeting (T)', lines: [modes.current, modes.next] };
  }
  return { title: 'Sell (S)', lines: [{ label: 'Refund', value: `${tower.sellValue} credits` }] };
}

/** A title-only tooltip for a top-bar or menu-corner button, placed beside it like a one-option menu. */
export function drawButtonTooltip(ctx: CanvasRenderingContext2D, b: Rect, title: string, place?: TooltipPlace): void {
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  drawTooltip(ctx, c, { optionRadius: OPTION_RADIUS, options: [c], radius: 0, full: true, fits: true, start: 0, end: 0 }, { title, lines: [] }, place);
}

const W = TOOLTIP_WIDTH;
/** Tooltip text size, in the units the tooltip is drawn in. */
export const TOOLTIP_TEXT = 13;
/** Mobile view menu tooltips: text drawn this much above body text size, for a little headroom. */
const MENU_TOOLTIP_HEADROOM = 1.02;
/** Zoom for menu tooltips on a map drawn at `mapScale` CSS px per map unit: text at body text size or more. */
export const menuTooltipZoom = (mapScale: number): number => (BODY_TEXT / TOOLTIP_TEXT) * MENU_TOOLTIP_HEADROOM / mapScale;
const PAD = 12;
const TITLE_H = 22;
const DESC_H = 20;
const LINE_H = 19;
const LABEL_W = 86;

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

/** Mobile view: draw the tooltip `zoom` times bigger, kept inside `safe`. */
export interface TooltipPlace { zoom: number; safe: SafeArea }

export function drawTooltip(ctx: CanvasRenderingContext2D, anchor: Point, layout: MenuLayout, tip: Tooltip, place?: TooltipPlace): void {
  ctx.save();
  ctx.font = `400 ${TOOLTIP_TEXT}px ${FONT}`;
  const desc = tip.description ? wrap(ctx, tip.description, W - 2 * PAD) : [];
  const valueLines = tip.lines.map((l) => wrap(ctx, l.value, W - 2 * PAD - LABEL_W));
  const rows = valueLines.reduce((n, v) => n + v.length, 0) + (tip.need ? 1 : 0);
  const h = PAD * 2 + TITLE_H + desc.length * DESC_H + rows * LINE_H;

  const z = place?.zoom ?? 1;
  const at = placeTooltip(anchor, layout, h * z, W * z, place?.safe);
  if (z !== 1) {
    ctx.translate(at.x, at.y);
    ctx.scale(z, z);
  }
  const { x, y } = z === 1 ? at : { x: 0, y: 0 };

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
  ctx.fillStyle = TEXT;
  ctx.fillText(tip.title, x + PAD, cy);
  cy += TITLE_H;
  ctx.font = `400 ${TOOLTIP_TEXT}px ${FONT}`;
  ctx.fillStyle = MUTED;
  for (const d of desc) {
    ctx.fillText(d, x + PAD, cy);
    cy += DESC_H;
  }
  tip.lines.forEach((l, i) => {
    ctx.fillStyle = MUTED;
    ctx.fillText(l.label, x + PAD, cy);
    ctx.fillStyle = l.warning ? WARN : TEXT;
    for (const v of valueLines[i]) {
      ctx.fillText(v, x + PAD + LABEL_W, cy);
      cy += LINE_H;
    }
  });
  if (tip.need) {
    ctx.font = `700 ${TOOLTIP_TEXT}px ${FONT}`;
    ctx.fillStyle = WARN;
    ctx.fillText(`Need ${tip.need} more credits`, x + PAD, cy);
  }
  ctx.restore();
}
