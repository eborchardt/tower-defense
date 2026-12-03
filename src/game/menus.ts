// Build menu: opens on an empty pad, one option per tower type with its cost; unaffordable options are greyed.
// Tower menu (bottom of file): opens on a built tower. Both are placed by layoutMenu so they always fit on screen.
import { MAX_TIER, SPECIALIZATIONS, TOWER_STATS, TOWER_TYPES, type Point, type Specialization, type TowerSnapshot, type TowerType } from '../sim';
import { layoutMenu, OPTION_RADIUS, type MenuLayout } from './menuLayout';
import { TOWER_COLORS, towerShape } from './render';
import { nearestWithin } from './touch';

/** Translucent band behind the options (a full disc for the full ring), plus a marker on the menu's pad. */
function drawBackdrop(ctx: CanvasRenderingContext2D, pad: Point, layout: MenuLayout): void {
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
function over(o: Point, p: Point | null): boolean {
  return !!p && Math.hypot(o.x - p.x, o.y - p.y) <= OPTION_RADIUS;
}

export interface BuildMenu {
  padIndex: number;
  x: number;
  y: number;
}

/** A menu's layout (computed once) and its options placed on it. */
export interface PlacedMenu<T> { layout: MenuLayout; options: T[] }

export type BuildOption = { type: TowerType; x: number; y: number };

/** Option centres, starting at the top and going clockwise (matches keys 1-5). */
export function buildOptions(m: BuildMenu): PlacedMenu<BuildOption> {
  const layout = layoutMenu(m, TOWER_TYPES.length);
  return { layout, options: TOWER_TYPES.map((type, i) => ({ type, ...layout.options[i] })) };
}

export function buildOptionAt(menu: PlacedMenu<BuildOption>, p: Point, margin = 0): TowerType | null {
  return nearestWithin(menu.options, p, OPTION_RADIUS + margin)?.type ?? null;
}

export function drawBuildMenu(
  ctx: CanvasRenderingContext2D, m: BuildMenu, menu: PlacedMenu<BuildOption>, credits: number, picked: TowerType, hover: Point | null,
): void {
  ctx.save();
  drawBackdrop(ctx, m, menu.layout);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  menu.options.forEach((o, i) => {
    const cost = TOWER_STATS[o.type].cost;
    const affordable = credits >= cost;
    const hot = over(o, hover);
    ctx.globalAlpha = affordable ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(o.x, o.y, OPTION_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = hot && affordable ? 'rgba(148,163,184,0.35)' : 'rgba(30,41,59,0.9)';
    ctx.fill();
    ctx.strokeStyle = o.type === picked ? '#e2e8f0' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = o.type === picked ? 2.5 : 1.5;
    ctx.stroke();
    towerShape(ctx, o.type, o.x, o.y - 4, 9);
    ctx.fillStyle = affordable ? TOWER_COLORS[o.type] : '#64748b';
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`${cost}`, o.x, o.y + 12);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${i + 1}`, o.x + OPTION_RADIUS - 4, o.y - OPTION_RADIUS + 4);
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

export function towerOptions(m: TowerMenu, t: TowerSnapshot, credits: number): PlacedMenu<TowerOption> {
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
  const layout = layoutMenu(m, items.length);
  return { layout, options: items.map((it, i) => ({ ...it, ...layout.options[i] })) };
}

export function towerOptionAt(menu: PlacedMenu<TowerOption>, p: Point, margin = 0): TowerOption | null {
  return nearestWithin(menu.options, p, OPTION_RADIUS + margin);
}

export function drawTowerMenu(ctx: CanvasRenderingContext2D, m: TowerMenu, menu: PlacedMenu<TowerOption>, hover: Point | null): void {
  ctx.save();
  drawBackdrop(ctx, m, menu.layout);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const o of menu.options) {
    const hot = over(o, hover);
    ctx.globalAlpha = o.enabled ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(o.x, o.y, OPTION_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = hot && o.enabled ? 'rgba(148,163,184,0.35)' : 'rgba(30,41,59,0.9)';
    ctx.fill();
    ctx.strokeStyle = o.action.kind === 'specialize' ? '#facc15' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText(o.label, o.x, o.y - 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(o.detail, o.x, o.y + 8);
  }
  ctx.restore();
}
