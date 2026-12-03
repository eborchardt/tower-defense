// Top bar layout: where each text item and the pause, mute and settings buttons sit.
// Pure (no canvas), so it is tested for overlaps. Text areas are generous boxes for the widest expected text.
import { SCREEN } from './ui';

export const TOP_BAR_HEIGHT = 40;
export const TOP_BAR_BUTTON_SIZE = 32;
const GAP = 6;
const MARGIN = 8;

import type { Rect } from './rect';

export type TopBarButtonId = 'pause' | 'mute' | 'settings';
export type TopBarIcon = 'pause' | 'mute' | 'muted' | 'settings';
export interface TopBarButton extends Rect { id: TopBarButtonId }

/** A top-bar button's tooltip title and icon; the mute button shows its current state. */
export function topBarButtonLook(id: TopBarButtonId, muted: boolean): { title: string; icon: TopBarIcon } {
  if (id === 'pause') return { title: 'Pause (P)', icon: 'pause' };
  if (id === 'settings') return { title: 'Settings', icon: 'settings' };
  return muted ? { title: 'Unmute (M)', icon: 'muted' } : { title: 'Mute (M)', icon: 'mute' };
}

const IDS: TopBarButtonId[] = ['pause', 'mute', 'settings'];

/** Pause, mute and settings, left to right at the right end of the top bar. */
export function topBarButtons(): TopBarButton[] {
  const s = TOP_BAR_BUTTON_SIZE;
  const left = SCREEN.width - MARGIN - IDS.length * s - (IDS.length - 1) * GAP;
  return IDS.map((id, i) => ({ id, x: left + i * (s + GAP), y: (TOP_BAR_HEIGHT - s) / 2, w: s, h: s }));
}

const BUTTONS_LEFT = topBarButtons()[0].x;
const row = (x: number, w: number): Rect => ({ x, y: 8, w, h: 24 });

/** Text areas: left-aligned text starts at x, right-aligned text ends at x + w, centred text is centred. */
export const TOP_BAR_TEXT = {
  lives: row(16, 110),
  credits: row(140, 150),
  wave: row(SCREEN.width / 2 - 60, 120),
  speed: row(SCREEN.width / 2 + 100, 80),
  score: row(BUTTONS_LEFT - 16 - 300, 130),
  result: row(BUTTONS_LEFT - 16 - 160, 160),
} satisfies Record<string, Rect>;
