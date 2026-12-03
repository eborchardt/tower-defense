// Radial menus. Build menu: opens on an empty pad, one slot per tower type with its cost; unaffordable slots are greyed.
// Tower menu (bottom of file): opens on a built tower.
import { MAX_TIER, SPECIALIZATIONS, TOWER_STATS, TOWER_TYPES, type Specialization, type TowerSnapshot, type TowerType } from '../sim';
import { TOWER_COLORS, towerShape } from './render';

export const RADIAL_RADIUS = 62;
const SLOT_RADIUS = 22;

export interface RadialMenu {
  padIndex: number;
  x: number;
  y: number;
}

/** Slot centres, starting at the top and going clockwise (matches keys 1-5). */
export function radialSlots(m: RadialMenu): Array<{ type: TowerType; x: number; y: number }> {
  return TOWER_TYPES.map((type, i) => {
    const a = -Math.PI / 2 + (i / TOWER_TYPES.length) * Math.PI * 2;
    return { type, x: m.x + RADIAL_RADIUS * Math.cos(a), y: m.y + RADIAL_RADIUS * Math.sin(a) };
  });
}

export function radialSlotAt(m: RadialMenu, p: { x: number; y: number }): TowerType | null {
  return radialSlots(m).find((s) => Math.hypot(s.x - p.x, s.y - p.y) <= SLOT_RADIUS)?.type ?? null;
}

export function drawRadial(
  ctx: CanvasRenderingContext2D, m: RadialMenu, credits: number, picked: TowerType, hover: { x: number; y: number } | null,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(m.x, m.y, RADIAL_RADIUS + SLOT_RADIUS + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  radialSlots(m).forEach((s, i) => {
    const cost = TOWER_STATS[s.type].cost;
    const affordable = credits >= cost;
    const hot = hover && Math.hypot(s.x - hover.x, s.y - hover.y) <= SLOT_RADIUS;
    ctx.globalAlpha = affordable ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SLOT_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = hot && affordable ? 'rgba(148,163,184,0.35)' : 'rgba(30,41,59,0.9)';
    ctx.fill();
    ctx.strokeStyle = s.type === picked ? '#e2e8f0' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = s.type === picked ? 2.5 : 1.5;
    ctx.stroke();
    towerShape(ctx, s.type, s.x, s.y - 4, 9);
    ctx.fillStyle = affordable ? TOWER_COLORS[s.type] : '#64748b';
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`${cost}`, s.x, s.y + 12);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${i + 1}`, s.x + SLOT_RADIUS - 4, s.y - SLOT_RADIUS + 4);
  });
  ctx.restore();
}

// Tower radial menu: upgrade (or, going to tier 3, one slot per specialization), targeting, sell.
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

export interface TowerSlot {
  action: TowerAction;
  label: string;
  detail: string;
  enabled: boolean;
  x: number;
  y: number;
}

const TARGETING_SHORT = { first: 'First', last: 'Last', strongest: 'Strong', closest: 'Close' } as const;

export function towerSlots(m: TowerMenu, t: TowerSnapshot, credits: number): TowerSlot[] {
  const cost = t.upgradeCost;
  const items: Array<Omit<TowerSlot, 'x' | 'y'>> = [];
  if (cost === null) items.push({ action: { kind: 'upgrade' }, label: 'Max', detail: `T${t.tier}`, enabled: false });
  else if (t.tier + 1 === MAX_TIER) {
    for (const s of SPECIALIZATIONS[t.type]) {
      items.push({ action: { kind: 'specialize', specialization: s.id }, label: s.name, detail: `${cost}`, enabled: credits >= cost });
    }
  } else items.push({ action: { kind: 'upgrade' }, label: `T${t.tier + 1}`, detail: `${cost}`, enabled: credits >= cost });
  items.push({ action: { kind: 'targeting' }, label: TARGETING_SHORT[t.targeting], detail: 'T', enabled: true });
  items.push({ action: { kind: 'sell' }, label: 'Sell', detail: `+${t.sellValue}`, enabled: true });
  return items.map((it, i) => {
    const a = -Math.PI / 2 + (i / items.length) * Math.PI * 2;
    return { ...it, x: m.x + RADIAL_RADIUS * Math.cos(a), y: m.y + RADIAL_RADIUS * Math.sin(a) };
  });
}

export function towerSlotAt(slots: TowerSlot[], p: { x: number; y: number }): TowerSlot | null {
  return slots.find((s) => Math.hypot(s.x - p.x, s.y - p.y) <= SLOT_RADIUS) ?? null;
}

export function drawTowerMenu(ctx: CanvasRenderingContext2D, m: TowerMenu, slots: TowerSlot[], hover: { x: number; y: number } | null): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(m.x, m.y, RADIAL_RADIUS + SLOT_RADIUS + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const s of slots) {
    const hot = hover && Math.hypot(s.x - hover.x, s.y - hover.y) <= SLOT_RADIUS;
    ctx.globalAlpha = s.enabled ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(s.x, s.y, SLOT_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = hot && s.enabled ? 'rgba(148,163,184,0.35)' : 'rgba(30,41,59,0.9)';
    ctx.fill();
    ctx.strokeStyle = s.action.kind === 'specialize' ? '#facc15' : 'rgba(148,163,184,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText(s.label, s.x, s.y - 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(s.detail, s.x, s.y + 8);
  }
  ctx.restore();
}
