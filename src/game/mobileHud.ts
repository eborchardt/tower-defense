// Mobile view HUD: the Side rail (or taller top bar) drawn in UI units at the UI scale, and its hit-testing.
// Where everything goes comes from viewLayout; this only draws it and says which button a point is on.
import { SPECIALIZATIONS, type Run, type Speed, type TowerSnapshot } from '../sim';
import { drawIconButton, TOWER_COLORS } from './render';
import { inRect, type Rect } from './rect';
import type { MobileButtonId, MobileUi } from './mobileView';
import type { TopBarIcon } from './topBar';
import { FONT, MUTED, TEXT } from './textStyle';
import { drawButtonTooltip } from './tooltip';
import type { Point } from './scenes';

/** What the Mobile view needs from main.ts: the layout and the device pixel ratio for the UI transform. */
export interface MobileState {
  map: { scale: number; x: number; y: number; width: number; height: number };
  uiScale: number;
  ui: MobileUi;
  /** The window in UI units. */
  win: { width: number; height: number };
  dpr: number;
}

const ORDER: MobileButtonId[] = ['pause', 'mute', 'settings', 'speed', 'wave'];

/** The rail or bar button at UI point p; the wave button only counts while a wave can start. */
export function mobileButtonAt(ui: MobileUi, p: Point, canStartWave: boolean): MobileButtonId | null {
  return ORDER.find((id) => (id !== 'wave' || canStartWave) && inRect(ui.buttons[id], p)) ?? null;
}

function textButton(ctx: CanvasRenderingContext2D, b: Rect, label: string, over: boolean): void {
  ctx.fillStyle = over ? '#334155' : '#1e293b';
  ctx.strokeStyle = over ? '#a78bfa' : '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = TEXT;
  ctx.font = `600 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2, b.w - 8);
}

export interface HudState {
  run: Run;
  speed: Speed;
  icons: Record<'pause' | 'mute' | 'settings', TopBarIcon>;
  /** The button a finger is held on, for its highlight. */
  hot: MobileButtonId | null;
  selected: TowerSnapshot | undefined;
  /** The held button became a Long press: show its tooltip. */
  tip: boolean;
  /** Tooltip titles of the pause, mute and settings buttons. */
  titles: Record<'pause' | 'mute' | 'settings', string>;
}

/** Tooltip title for a rail or bar button (no key hints: this is a touch screen). */
export function mobileButtonTitle(id: MobileButtonId, titles: HudState['titles']): string {
  if (id === 'speed') return 'Game speed: tap to change';
  if (id === 'wave') return 'Start the next wave';
  return titles[id].replace(/ \(.\)$/, '');
}

/** Draws the rail or bar; sets the UI transform itself and restores the caller's afterwards. */
export function drawMobileHud(ctx: CanvasRenderingContext2D, m: MobileState, h: HudState): void {
  const { ui } = m;
  const s = h.run.snapshot();
  ctx.save();
  const k = m.uiScale * m.dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(ui.area.x, ui.area.y, ui.area.w, ui.area.h);
  for (const id of ['pause', 'mute', 'settings'] as const) drawIconButton(ctx, ui.buttons[id], h.icons[id], h.hot === id);
  ctx.fillStyle = TEXT;
  ctx.font = `600 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const r = ui.readouts;
  const line = (b: Rect, t: string) => ctx.fillText(t, b.x + 2, b.y + b.h / 2, b.w - 4);
  line(r.lives, `Lives ${s.lives}`);
  line(r.credits, `Credits ${s.credits}`);
  line(r.wave, `Wave ${s.wave}/${s.waveCount}`);
  line(r.score, s.status === 'lost' ? 'Run lost' : s.status === 'won' ? `Run won ${'*'.repeat(s.stars)}` : `Score ${s.score}`);
  textButton(ctx, ui.buttons.speed, `${h.speed}x`, h.hot === 'speed');
  if (s.canStartWave) textButton(ctx, ui.buttons.wave, s.wave === 0 ? 'Start wave' : 'Next wave', h.hot === 'wave');
  if (h.selected) drawPanel(ctx, ui.panel, h.selected);
  if (h.tip && h.hot) {
    // Tooltip text at 13 design units drawn at 14 CSS px, kept inside the window.
    const safe = { left: 0, top: 0, right: m.win.width, bottom: m.win.height };
    drawButtonTooltip(ctx, ui.buttons[h.hot], mobileButtonTitle(h.hot, h.titles), { zoom: 14 / 13, safe });
  }
  ctx.restore();
}

const TARGETING_LABEL = { first: 'First', last: 'Last', strongest: 'Strongest', closest: 'Closest' } as const;

/** The tower panel at a readable size, trimmed to the lines that fit. */
function drawPanel(ctx: CanvasRenderingContext2D, b: Rect, t: TowerSnapshot): void {
  if (b.w < 60) return;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = TOWER_COLORS[t.type];
  ctx.lineWidth = 1.5;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const spec = SPECIALIZATIONS[t.type].find((s) => s.id === t.specialization);
  const lines = [
    spec ? spec.name : 'No specialization',
    `Target: ${TARGETING_LABEL[t.targeting]}`,
    t.upgradeCost === null ? 'Max tier' : `Upgrade ${t.upgradeCost}`,
    `Sell ${t.sellValue}`,
  ];
  ctx.fillStyle = TEXT;
  const name = `${t.type[0].toUpperCase()}${t.type.slice(1)}  T${t.tier}`;
  if (b.h < 60) {
    // The taller top bar: two compact lines.
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(`${name}  ${spec ? spec.name : ''}`, b.x + 6, b.y + 4, b.w - 12);
    ctx.font = `400 14px ${FONT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(`${lines[1]}  ${lines[2]}  ${lines[3]}`, b.x + 6, b.y + b.h / 2 + 2, b.w - 12);
    ctx.restore();
    return;
  }
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText(name, b.x + 6, b.y + 6, b.w - 12);
  ctx.font = `400 14px ${FONT}`;
  ctx.fillStyle = MUTED;
  let y = b.y + 30;
  for (const l of lines) {
    if (y + 18 > b.y + b.h) break;
    ctx.fillText(l, b.x + 6, y, b.w - 12);
    y += 20;
  }
  ctx.restore();
}
