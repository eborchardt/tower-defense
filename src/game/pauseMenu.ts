// The pause menu's buttons, and its Mobile view fit (title and buttons).
import { column, SCREEN, type Button } from './ui';
import { bounds, type ScreenSpec } from './screenFit';

type Item = Omit<Button, 'x' | 'y' | 'w' | 'h'>;

/** Resume, Tower guide, Settings, Fullscreen (where the browser allows it), Retry, Map select. */
export function pauseButtons(a: { resume: () => void; guide: () => void; settings: () => void; fullscreen?: () => void; retry: () => void; quit: () => void }): Button[] {
  const items: Item[] = [
    { label: 'Resume', onClick: a.resume },
    { label: 'Tower guide', onClick: a.guide },
    { label: 'Settings', onClick: a.settings },
    ...(a.fullscreen ? [{ label: 'Fullscreen', onClick: a.fullscreen }] : []),
    { label: 'Retry', onClick: a.retry },
    { label: 'Map select', onClick: a.quit },
  ];
  return column(items, a.fullscreen ? 270 : 300);
}

export const PAUSE_TITLE_Y = 240;

export function pauseMenuSpec(fullscreen: boolean): ScreenSpec {
  const f = () => {};
  const buttons = pauseButtons({ resume: f, guide: f, settings: f, fullscreen: fullscreen ? f : undefined, retry: f, quit: f });
  return { content: bounds([...buttons, { x: SCREEN.width / 2 - 100, y: PAUSE_TITLE_Y - 45, w: 200, h: 55 }], 10), smallestText: 20, smallestButton: 52 };
}
