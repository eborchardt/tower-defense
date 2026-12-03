// The Mobile view layout, pure so it is tested without a phone: whether it applies, where the map goes and
// where the Side rail (or, without room for one, the taller Top bar above the map) puts every readout and button.
// The map keeps the scale fitScreen gives it; the UI is laid out in UI units, which are CSS px.
import type { Rect } from './rect';
import { fitScreen, type Fit, type Insets, type Size } from './touch';
import { SCREEN } from './ui';

/** Below this map scale a touch screen gets the Mobile view. */
export const MOBILE_SCALE = 0.8;
/** Every button and menu option is at least this big (CSS px). */
export const TARGET_SIZE = 44;
/** Body text is at least this big (CSS px). */
export const BODY_TEXT = 14;
/** The Side rail is used when the spare width beside the map is at least this (CSS px). */
export const MIN_RAIL_WIDTH = 150;
/** Padding inside the rail or bar, and the gap between its items (CSS px). */
const PAD = 5;
const GAP = 4;
/** Height of one readout row in the Side rail (CSS px). */
const READOUT_ROW = 20;
/** Taller Top bar: widths of the speed and wave buttons, and the widest a readout column grows (CSS px). */
const SPEED_BUTTON_WIDTH = 64;
const WAVE_BUTTON_WIDTH = 130;
const MAX_READOUT_COLUMN = 140;
/** Taller Top bar: height of its second row, which holds the tower panel as one line of text (CSS px). */
const PANEL_ROW = 24;
/** Height of the taller Top bar: a row of buttons and readouts, then the tower panel row. */
export const TALL_TOP_BAR_HEIGHT = PAD + TARGET_SIZE + GAP + PANEL_ROW + PAD;

export type ReadoutId = 'lives' | 'credits' | 'wave' | 'score';
export type RailButtonId = 'pause' | 'mute' | 'settings' | 'speed' | 'wave';

export interface MobileUi {
  /** 'left' / 'right': a Side rail on that side of the map; 'top': the taller Top bar above it. */
  place: 'left' | 'right' | 'top';
  /** The rail or bar itself. */
  area: Rect;
  buttons: Record<RailButtonId, Rect>;
  readouts: Record<ReadoutId, Rect>;
  /** The tower panel: in the rail, or the taller Top bar's second row; drawn only. */
  panel: Rect;
}

export type ViewLayout =
  | { mobile: false; map: Fit }
  | { mobile: true; map: Fit; ui: MobileUi };

export function viewLayout(win: Size, insets: Insets, touch: boolean): ViewLayout {
  const fit = fitScreen(win, insets);
  if (!touch || fit.scale >= MOBILE_SCALE) return { mobile: false, map: fit };
  const safe: Rect = {
    x: insets.left,
    y: insets.top,
    w: Math.max(0, win.width - insets.left - insets.right),
    h: Math.max(0, win.height - insets.top - insets.bottom),
  };
  const spare = safe.w - fit.width;
  if (spare >= MIN_RAIL_WIDTH) {
    // Rail on the side away from the notch (the side with the smaller inset); the map against the other side.
    const place = insets.left < insets.right ? 'left' : 'right';
    const mapX = place === 'right' ? safe.x : safe.x + safe.w - fit.width;
    const map = { ...fit, x: mapX };
    const area: Rect = { x: place === 'right' ? safe.x + fit.width : safe.x, y: safe.y, w: spare, h: safe.h };
    return { mobile: true, map, ui: railUi(place, area) };
  }
  const bar: Rect = { x: safe.x, y: safe.y, w: safe.w, h: TALL_TOP_BAR_HEIGHT };
  const below = fitScreen(win, { ...insets, top: insets.top + TALL_TOP_BAR_HEIGHT });
  return { mobile: true, map: below, ui: tallTopBarUi(bar) };
}

function railUi(place: 'left' | 'right', area: Rect): MobileUi {
  const x = area.x + PAD, w = area.w - 2 * PAD;
  let y = area.y + PAD;
  const size = TARGET_SIZE;
  const iconWidth = (w - 2 * GAP) / 3;
  const icon = (i: number): Rect => ({ x: x + i * (iconWidth + GAP), y, w: iconWidth, h: size });
  const pause = icon(0), mute = icon(1), settings = icon(2);
  y += size + GAP;
  const readout = (): Rect => {
    const r = { x, y, w, h: READOUT_ROW };
    y += READOUT_ROW + GAP;
    return r;
  };
  const readouts = { lives: readout(), credits: readout(), wave: readout(), score: readout() };
  const speed = { x, y, w, h: size };
  y += size + GAP;
  const wave = { x, y, w, h: size };
  y += size + GAP;
  const panel = { x, y, w, h: Math.max(0, area.y + area.h - PAD - y) };
  return { place, area, buttons: { pause, mute, settings, speed, wave }, readouts, panel };
}

/** First row: readouts in two columns of two from the left, then wave, speed, pause, mute and settings. Second row: the tower panel. */
function tallTopBarUi(area: Rect): MobileUi {
  const size = TARGET_SIZE;
  const y = area.y + PAD;
  const left = area.x + PAD, right = area.x + area.w - PAD;
  const icon = (i: number): Rect => ({ x: right - (3 - i) * size - (2 - i) * GAP, y, w: size, h: size });
  const pause = icon(0), mute = icon(1), settings = icon(2);
  const speed = { x: pause.x - GAP - SPEED_BUTTON_WIDTH, y, w: SPEED_BUTTON_WIDTH, h: size };
  const wave = { x: speed.x - GAP - WAVE_BUTTON_WIDTH, y, w: WAVE_BUTTON_WIDTH, h: size };
  const rowHeight = (size - GAP) / 2;
  const columnWidth = Math.max(0, Math.min(MAX_READOUT_COLUMN, (wave.x - 2 * GAP - left) / 2));
  const cell = (column: number, row: number): Rect =>
    ({ x: left + column * (columnWidth + GAP), y: y + row * (rowHeight + GAP), w: columnWidth, h: rowHeight });
  const readouts = { lives: cell(0, 0), credits: cell(0, 1), wave: cell(1, 0), score: cell(1, 1) };
  const panel = { x: left, y: y + size + GAP, w: right - left, h: PANEL_ROW };
  return { place: 'top', area, buttons: { pause, mute, settings, speed, wave }, readouts, panel };
}

/** Map units of a point given in CSS px. */
export const toMap = (css: { x: number; y: number }, map: Fit) => ({
  x: ((css.x - map.x) / map.width) * SCREEN.width,
  y: ((css.y - map.y) / map.height) * SCREEN.height,
});
