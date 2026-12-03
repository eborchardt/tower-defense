// The Mobile view layout, pure so it is tested without a phone: whether it applies, where the map goes and
// where the Side rail (or, without room for one, a taller top bar above the map) puts every readout and button.
// The map keeps the scale fitScreen gives it; the UI is laid out in UI units at its own UI scale.
import type { Rect } from './rect';
import { fitScreen, type Fit, type Insets, type Size } from './touch';
import { SCREEN } from './ui';

/** Below this map scale a touch screen gets the Mobile view. */
export const MOBILE_SCALE = 0.8;
/** CSS px per UI unit: UI sizes below are in CSS px. */
export const UI_SCALE = 1;
/** Every button and menu option is at least this big (CSS px). */
export const TARGET_SIZE = 44;
/** Body text is at least this big (CSS px). */
export const BODY_TEXT = 14;
/** The Side rail is used when the spare width beside the map is at least this (CSS px). */
export const MIN_RAIL_WIDTH = 150;
const PAD = 5;
const GAP = 4;
const ROW = 20;
/** Height of the taller top bar used when there is no room for a Side rail. */
export const MOBILE_BAR_HEIGHT = TARGET_SIZE + 2 * PAD;

export type ReadoutId = 'lives' | 'credits' | 'wave' | 'score';
export type MobileButtonId = 'pause' | 'mute' | 'settings' | 'speed' | 'wave';

export interface MobileUi {
  /** 'left' / 'right': a Side rail on that side of the map; 'top': the taller top bar above it. */
  place: 'left' | 'right' | 'top';
  /** The rail or bar itself. */
  area: Rect;
  buttons: Record<MobileButtonId, Rect>;
  readouts: Record<ReadoutId, Rect>;
  /** The tower panel: in the rail, or in the taller top bar between the readouts and the wave button; drawn only. */
  panel: Rect;
}

export type ViewLayout =
  | { mobile: false; map: Fit }
  | { mobile: true; map: Fit; uiScale: number; ui: MobileUi };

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
    return { mobile: true, map, uiScale: UI_SCALE, ui: railUi(place, area) };
  }
  const bar: Rect = { x: safe.x, y: safe.y, w: safe.w, h: MOBILE_BAR_HEIGHT };
  const below = fitScreen({ width: win.width, height: win.height }, { ...insets, top: insets.top + MOBILE_BAR_HEIGHT });
  return { mobile: true, map: below, uiScale: UI_SCALE, ui: barUi(bar) };
}

function railUi(place: 'left' | 'right', area: Rect): MobileUi {
  const x = area.x + PAD, w = area.w - 2 * PAD;
  let y = area.y + PAD;
  const s = TARGET_SIZE;
  const small = (w - 2 * GAP) / 3;
  const icon = (i: number): Rect => ({ x: x + i * (small + GAP), y, w: small, h: s });
  const pause = icon(0), mute = icon(1), settings = icon(2);
  y += s + GAP;
  const readout = (): Rect => {
    const r = { x, y, w, h: ROW };
    y += ROW + GAP;
    return r;
  };
  const readouts = { lives: readout(), credits: readout(), wave: readout(), score: readout() };
  const speed = { x, y, w, h: s };
  y += s + GAP;
  const wave = { x, y, w, h: s };
  y += s + GAP;
  const panel = { x, y, w, h: Math.max(0, area.y + area.h - PAD - y) };
  return { place, area, buttons: { pause, mute, settings, speed, wave }, readouts, panel };
}

function barUi(area: Rect): MobileUi {
  const s = TARGET_SIZE;
  const y = area.y + PAD;
  const right = area.x + area.w - PAD;
  const icon = (i: number): Rect => ({ x: right - (3 - i) * s - (2 - i) * GAP, y, w: s, h: s });
  const pause = icon(0), mute = icon(1), settings = icon(2);
  const speed = { x: pause.x - GAP - 64, y, w: 64, h: s };
  const wave = { x: speed.x - GAP - 130, y, w: 130, h: s };
  // Readouts in two columns of two rows each, from the left.
  const half = (s - GAP) / 2;
  // The readouts take the left of the space before the wave button, the tower panel the rest (in the bar, off the map).
  const free = Math.max(0, wave.x - GAP - area.x - PAD);
  const readW = Math.min(240, free * 0.45);
  const colW = Math.max(0, (readW - GAP) / 2);
  const cell = (c: number, r: number): Rect => ({ x: area.x + PAD + c * (colW + GAP), y: y + r * (half + GAP), w: colW, h: half });
  const readouts = { lives: cell(0, 0), credits: cell(0, 1), wave: cell(1, 0), score: cell(1, 1) };
  const panelX = area.x + PAD + readW + GAP;
  const panel = { x: panelX, y, w: Math.max(0, wave.x - GAP - panelX), h: s };
  return { place: 'top', area, buttons: { pause, mute, settings, speed, wave }, readouts, panel };
}

/** UI units of a point given in CSS px. */
export const toUi = (css: { x: number; y: number }, uiScale: number) => ({ x: css.x / uiScale, y: css.y / uiScale });

/** Map units of a point given in CSS px. */
export const toMap = (css: { x: number; y: number }, map: Fit) => ({
  x: ((css.x - map.x) / map.width) * SCREEN.width,
  y: ((css.y - map.y) / map.height) * SCREEN.height,
});
