// Mobile view: the Side rail (or the taller Top bar) drawn in UI units, and its hit-testing.
// Where everything goes comes from viewLayout; this draws it and says which button a point is on.
import { SPECIALIZATIONS, type Run, type Snapshot, type TowerSnapshot } from '../sim';
import { drawIconButton, TOWER_COLORS } from './render';
import { inRect, type Rect } from './rect';
import { BODY_TEXT, type MobileUi, type RailButtonId, type ReadoutId } from './mobileView';
import type { TopBarIcon } from './topBar';
import { FONT, MUTED, TEXT } from './textStyle';
import { drawButtonTooltip, TOOLTIP_TEXT } from './tooltip';
import { TARGETING_LABEL, towerTitle } from './selection';
import { setUiTransform } from './screenFit';
import type { Point } from './scenes';

/** What the Mobile view needs from main.ts: the layout, the window in UI units and the device pixel ratio. */
export interface MobileState {
  map: { scale: number; x: number; y: number; width: number; height: number };
  ui: MobileUi;
  win: { width: number; height: number };
  dpr: number;
}

/** One rail or bar button: its tooltip title, what it shows (an icon or a text label) and what a tap does. */
export interface RailButton {
  title: string;
  icon?: TopBarIcon;
  label?: string;
  action: () => void;
}

/** Font sizes in CSS px. */
export const READOUT_TEXT = 15;
const PANEL_TITLE_TEXT = 16;
const PANEL_TEXT = BODY_TEXT;
const BUTTON_TEXT = 16;
/** Average glyph width as a share of the font size; generous for the UI font, so estimates err on the wide side. */
const GLYPH_WIDTH = 0.6;

/** Whether `text` at `font` CSS px fits across `r`, less `padding` CSS px in all. */
export const fitsText = (text: string, font: number, r: Rect, padding = 4): boolean => text.length * font * GLYPH_WIDTH <= r.w - padding;

const ORDER: RailButtonId[] = ['pause', 'mute', 'settings', 'speed', 'wave'];

/** The rail or bar button at UI point p; the wave button only counts while a wave can start. */
export function railButtonAt(ui: MobileUi, p: Point, canStartWave: boolean): RailButtonId | null {
  return ORDER.find((id) => (id !== 'wave' || canStartWave) && inRect(ui.buttons[id], p)) ?? null;
}

export function readoutTexts(s: Snapshot): Record<ReadoutId, string> {
  return {
    lives: `Lives ${s.lives}`,
    credits: `Credits ${s.credits}`,
    wave: `Wave ${s.wave}/${s.waveCount}`,
    score: s.status === 'lost' ? 'Run lost' : s.status === 'won' ? `Run won ${'*'.repeat(s.stars)}` : `Score ${s.score}`,
  };
}

export interface PanelText {
  rows: Array<{ text: string; font: number; bold: boolean }>;
  /** Height the rows need, in CSS px. */
  height: number;
}

const PANEL_FIRST_ROW = 6, PANEL_ROW_STEP = 20, RAIL_PANEL_BODY_TOP = 30, BAR_PANEL_ROW = 20;

/**
 * The tower panel's text, in the desktop panel's terms. In the rail: the title, then a line each for the
 * specialization, targeting mode, upgrade and sell. In the taller Top bar (`oneLine`): all of it on one line.
 */
export function towerPanelText(t: TowerSnapshot, oneLine: boolean): PanelText {
  const spec = SPECIALIZATIONS[t.type].find((s) => s.id === t.specialization);
  const upgrade = t.upgradeCost === null ? 'Max tier' : `Upgrade ${t.upgradeCost}`;
  const sell = `Sell ${t.sellValue}`;
  const targeting = TARGETING_LABEL[t.targeting];
  if (oneLine) {
    const text = [towerTitle(t), spec?.name, `Targeting: ${targeting}`, upgrade, sell].filter(Boolean).join('   ');
    return { rows: [{ text, font: PANEL_TEXT, bold: true }], height: BAR_PANEL_ROW };
  }
  const lines = [spec ? spec.name : 'Unspecialized', 'Targeting:', `  ${targeting}`, upgrade, sell];
  return {
    rows: [{ text: towerTitle(t), font: PANEL_TITLE_TEXT, bold: true }, ...lines.map((text) => ({ text, font: PANEL_TEXT, bold: false }))],
    height: RAIL_PANEL_BODY_TOP + lines.length * PANEL_ROW_STEP,
  };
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
  ctx.font = `600 ${BUTTON_TEXT}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2, b.w - 8);
}

export interface SideRailState {
  run: Run;
  buttons: Record<RailButtonId, RailButton>;
  /** The button a finger is held on, for its highlight. */
  hot: RailButtonId | null;
  selected: TowerSnapshot | undefined;
  /** The held button became a Long press: show its tooltip. */
  tip: boolean;
}

/** Button tooltips: tooltip text drawn at body text size. */
const BUTTON_TOOLTIP_ZOOM = BODY_TEXT / TOOLTIP_TEXT;

/** Draws the Side rail or taller Top bar; sets the UI transform itself and restores the caller's afterwards. */
export function drawSideRail(ctx: CanvasRenderingContext2D, m: MobileState, state: SideRailState): void {
  const { ui } = m;
  const snap = state.run.snapshot();
  ctx.save();
  setUiTransform(ctx, m.dpr);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(ui.area.x, ui.area.y, ui.area.w, ui.area.h);
  for (const id of ORDER) {
    const b = state.buttons[id];
    if (id === 'wave' && !snap.canStartWave) continue;
    if (b.icon) drawIconButton(ctx, ui.buttons[id], b.icon, state.hot === id);
    else textButton(ctx, ui.buttons[id], b.label ?? '', state.hot === id);
  }
  ctx.fillStyle = TEXT;
  ctx.font = `600 ${READOUT_TEXT}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const texts = readoutTexts(snap);
  for (const id of Object.keys(texts) as ReadoutId[]) {
    const r = ui.readouts[id];
    ctx.fillText(texts[id], r.x + 2, r.y + r.h / 2, r.w - 4);
  }
  if (state.selected) drawPanel(ctx, ui.panel, state.selected, ui.place === 'top');
  if (state.tip && state.hot) {
    const safe = { left: 0, top: 0, right: m.win.width, bottom: m.win.height };
    drawButtonTooltip(ctx, ui.buttons[state.hot], state.buttons[state.hot].title, { zoom: BUTTON_TOOLTIP_ZOOM, safe });
  }
  ctx.restore();
}

/** The tower panel at a readable size, clipped to its rect. */
function drawPanel(ctx: CanvasRenderingContext2D, b: Rect, t: TowerSnapshot, oneLine: boolean): void {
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
  ctx.textBaseline = oneLine ? 'middle' : 'top';
  const { rows } = towerPanelText(t, oneLine);
  rows.forEach((row, i) => {
    ctx.font = `${row.bold ? 700 : 400} ${row.font}px ${FONT}`;
    ctx.fillStyle = i === 0 ? TEXT : MUTED;
    const y = oneLine ? b.y + b.h / 2 : b.y + (i === 0 ? PANEL_FIRST_ROW : RAIL_PANEL_BODY_TOP + (i - 1) * PANEL_ROW_STEP);
    ctx.fillText(row.text, b.x + 6, y, b.w - 12);
  });
  ctx.restore();
}
