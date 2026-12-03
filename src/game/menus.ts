// Build menu: opens on an empty pad, one option per tower type with its cost; unaffordable options are greyed.
// Tower menu (bottom of file): opens on a built tower. Both are placed by layoutMenu so they always fit on screen.
import { MAX_TIER, SPECIALIZATIONS, TOWER_STATS, TOWER_TYPES, type Point, type Specialization, type TowerSnapshot, type TowerType } from '../sim';
import { DESKTOP_MENU, layoutMenu, OPTION_RADIUS, type MenuLayout, type MenuSize } from './menuLayout';
import { TOWER_COLORS, towerShape } from './render';
import { nearestWithin } from './touch';

/** Translucent band behind the options (a full disc for the full ring), plus a marker on the menu's pad. */
function drawBackdrop(ctx: CanvasRenderingContext2D, pad: Point, layout: MenuLayout): void {
  const OPTION_RADIUS = layout.optionRadius;
  const outer = layout.radius + OPTION_RADIUS + 6;
  ctx.beginPath();
  if (layout.full) ctx.arc(pad.x, pad.y, outer, 0, Math.PI * 2);
  else {
    const overhang = (OPTION_RADIUS + 6) / layout.radius; // extend the band past the end options
    ctx.arc(pad.x, pad.y, outer, layout.start - overhang, layout.end + overhang);
    ctx.arc(pad.x, pad.y, Math.max(0, layout.radius - OPTION_RADIUS - 6), layout.end + overhang, layout.start - overhang, true);
    ctx.closePath();
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pad.x, pad.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Is point p over the option centred at o? */
function over(o: Point, p: Point | null, r: number): boolean {
  return !!p && Math.hypot(o.x - p.x, o.y - p.y) <= r;
}

/** How much bigger than the desktop size a layout's options are drawn, and their labels (bigger still on phones). */
function zoom(layout: MenuLayout): { k: number; text: number } {
  const k = layout.optionRadius / OPTION_RADIUS;
  return { k, text: labelZoom(k) };
}

/** Labels grow a little more than the options, so on phones they reach 14 CSS px (desktop: unchanged). */
const labelZoom = (k: number) => (k === 1 ? 1 : k * 1.41);

/** Font sizes (map units) of an option's cost / detail label and its main label, at option zoom k. */
export const menuLabelFonts = (k: number) => ({ cost: 11 * labelZoom(k), label: 10 * labelZoom(k) });

export interface BuildMenu {
  padIndex: number;
  x: number;
  y: number;
}

/** A menu's layout (computed once) and its options placed on it. */
export interface PlacedMenu<T> { layout: MenuLayout; options: T[] }

export type BuildOption = { type: TowerType; x: number; y: number };

/** Option centres, starting at the top and going clockwise (matches keys 1-5). */
export function buildOptions(m: BuildMenu, size: MenuSize = DESKTOP_MENU): PlacedMenu<BuildOption> {
  const layout = layoutMenu(m, TOWER_TYPES.length, size);
  return { layout, options: TOWER_TYPES.map((type, i) => ({ type, ...layout.options[i] })) };
}

export function buildOptionAt(menu: PlacedMenu<BuildOption>, p: Point, margin = 0): TowerType | null {
  return nearestWithin(menu.options, p, menu.layout.optionRadius + margin)?.type ?? null;
}

export function drawBuildMenu(
  ctx: CanvasRenderingContext2D, m: BuildMenu, menu: PlacedMenu<BuildOption>, credits: number, picked: TowerType, hover: Point | null,
): void {
  ctx.save();
  drawBackdrop(ctx, m, menu.layout);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const R = menu.layout.optionRadius, { k, text } = zoom(menu.layout);
  menu.options.forEach((o, i) => {
    const cost = TOWER_STATS[o.type].cost;
    const affordable = credits >= cost;
    const hot = over(o, hover, R);
    ctx.globalAlpha = affordable ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
    ctx.fillStyle = hot && affordable ? 'rgba(148,163,184,0.35)' : 'rgba(30,41,59,0.9)';
    ctx.fill();
    ctx.strokeStyle = o.type === picked ? '#e2e8f0' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = (o.type === picked ? 2.5 : 1.5) * k;
    ctx.stroke();
    towerShape(ctx, o.type, o.x, o.y - 4 * k, 9 * k);
    ctx.fillStyle = affordable ? TOWER_COLORS[o.type] : '#64748b';
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 ${11 * text}px system-ui, sans-serif`;
    ctx.fillText(`${cost}`, o.x, o.y + 12 * k);
    if (k === 1) {
      // Key hints only where there is a keyboard-sized menu.
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${i + 1}`, o.x + OPTION_RADIUS - 4, o.y - OPTION_RADIUS + 4);
    }
  });
  ctx.restore();
}

// Tower menu: upgrade (or, going to tier 3, one option per specialization), targeting, sell.
export type TowerAction =
  | { kind: 'upgrade' }
  | { kind: 'specialize'; specialization: Specialization }
  | { kind: 'targeting' }
  | { kind: 'sell' };

export interface TowerMenu {
  towerId: number;
  x: number;
  y: number;
}

export interface TowerOption {
  action: TowerAction;
  label: string;
  detail: string;
  enabled: boolean;
  x: number;
  y: number;
}

const TARGETING_SHORT = { first: 'First', last: 'Last', strongest: 'Strong', closest: 'Close' } as const;

export function towerOptions(m: TowerMenu, t: TowerSnapshot, credits: number, size: MenuSize = DESKTOP_MENU): PlacedMenu<TowerOption> {
  const cost = t.upgradeCost;
  const items: Array<Omit<TowerOption, 'x' | 'y'>> = [];
  if (cost === null) items.push({ action: { kind: 'upgrade' }, label: 'Max', detail: `T${t.tier}`, enabled: false });
  else if (t.tier + 1 === MAX_TIER) {
    for (const s of SPECIALIZATIONS[t.type]) {
      items.push({ action: { kind: 'specialize', specialization: s.id }, label: s.name, detail: `${cost}`, enabled: credits >= cost });
    }
  } else items.push({ action: { kind: 'upgrade' }, label: `T${t.tier + 1}`, detail: `${cost}`, enabled: credits >= cost });
  items.push({ action: { kind: 'targeting' }, label: TARGETING_SHORT[t.targeting], detail: 'T', enabled: true });
  items.push({ action: { kind: 'sell' }, label: 'Sell', detail: `+${t.sellValue}`, enabled: true });
  const layout = layoutMenu(m, items.length, size);
  return { layout, options: items.map((it, i) => ({ ...it, ...layout.options[i] })) };
}

export function towerOptionAt(menu: PlacedMenu<TowerOption>, p: Point, margin = 0): TowerOption | null {
  return nearestWithin(menu.options, p, menu.layout.optionRadius + margin);
}

export function drawTowerMenu(ctx: CanvasRenderingContext2D, m: TowerMenu, menu: PlacedMenu<TowerOption>, hover: Point | null): void {
  ctx.save();
  drawBackdrop(ctx, m, menu.layout);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const R = menu.layout.optionRadius, { k, text } = zoom(menu.layout);
  for (const o of menu.options) {
    const hot = over(o, hover, R);
    ctx.globalAlpha = o.enabled ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
    ctx.fillStyle = hot && o.enabled ? 'rgba(148,163,184,0.35)' : 'rgba(30,41,59,0.9)';
    ctx.fill();
    ctx.strokeStyle = o.action.kind === 'specialize' ? '#facc15' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 ${10 * text}px system-ui, sans-serif`;
    const label = (s: string, y: number) => (k === 1 ? ctx.fillText(s, o.x, y) : ctx.fillText(s, o.x, y, 2 * R - 4 * k));
    label(o.label, o.y - 5 * text);
    ctx.fillStyle = '#94a3b8';
    label(o.detail, o.y + 8 * text);
  }
  ctx.restore();
}
