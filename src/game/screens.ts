// Menu screens: main menu, map select (best stars), settings, end of run.
import type { MapData, Run } from '../sim';
import type { Point, Scene } from './scenes';
import type { BestStars, Settings } from './save';
import { column, clickButtons, drawBackdrop, drawButtons, drawTitle, isKey, SCREEN, starText } from './ui';
import { drawIconButton } from './render';
import { drawButtonTooltip } from './tooltip';
import { topBarButtonLook, topBarButtons } from './topBar';
import { inRect } from './rect';
import type { MuteControl } from './volume';
import type { Button } from './ui';
import { bounds, type ScreenSpec } from './screenFit';
import type { Rect } from './rect';

const cx = SCREEN.width / 2;
const mainButtons = <T extends Omit<Button, 'x' | 'y' | 'w' | 'h'>>(items: T[]) => column(items, 330);
const mapButtons = <T extends Omit<Button, 'x' | 'y' | 'w' | 'h'>>(items: T[]) => column(items, 220, 420);
const endButtons = <T extends Omit<Button, 'x' | 'y' | 'w' | 'h'>>(items: T[]) => column(items, 420);
const SETTINGS_TOP = 220;
const stub = (n: number) => Array.from({ length: n }, () => ({ label: '', onClick: () => {} }));

/** Mobile view fit of the main menu: its title and buttons (the mute button goes in the window corner). */
export const mainMenuSpec = (): ScreenSpec => ({
  content: bounds([...mainButtons(stub(3)), { x: cx - 230, y: 160, w: 460, h: 70 }], 10), smallestText: 20, smallestButton: 52,
});
export const mapSelectSpec = (maps: number): ScreenSpec => ({
  content: bounds([...mapButtons(stub(maps + 1)), { x: cx - 160, y: 105, w: 320, h: 55 }], 10), smallestText: 20, smallestButton: 52,
});
export const settingsSpec = (saved: boolean): ScreenSpec => ({
  content: { x: saved ? cx - 190 : cx - 270, y: 95, w: saved ? 470 : 550, h: (saved ? 622 : 672) - 95 }, smallestText: saved ? 20 : 16, smallestButton: 52,
});
export const endScreenSpec = (): ScreenSpec => ({
  content: bounds([...endButtons(stub(2)), { x: cx - 230, y: 100, w: 460, h: 270 }], 10), smallestText: 20, smallestButton: 52,
});

/** A static screen: a backdrop, some text, and buttons; Esc triggers onBack if given. */
function menuScene(draw: (ctx: CanvasRenderingContext2D) => void, buttons: () => Button[], onBack?: () => void, screen?: () => ScreenSpec): Scene {
  let hover: Point | null = null;
  return {
    screen,
    render(ctx) {
      drawBackdrop(ctx);
      draw(ctx);
      drawButtons(ctx, buttons(), hover);
    },
    click: (p) => void clickButtons(buttons(), p),
    move: (p) => (hover = p),
    key: (e) => {
      if (e.key === 'Escape' && onBack) onBack();
    },
  };
}

export function mainMenu(nav: { play: () => void; guide: () => void; settings: () => void; mute: MuteControl }): Scene {
  const buttons = mainButtons([
    { label: 'Play', onClick: nav.play },
    { label: 'Tower guide', onClick: nav.guide },
    { label: 'Settings', onClick: nav.settings },
  ]);
  // Mute in the top-right corner, where the top bar's mute button sits in a run.
  const mute = topBarButtons().find((b) => b.id === 'mute')!;
  const desktopCorner: Rect = { ...mute, x: SCREEN.width - 8 - mute.w, y: 8 };
  let corner = desktopCorner;
  const inner = menuScene((ctx) => drawTitle(ctx, 'Tower Defense', 220, 64, '#a78bfa'), () => buttons);
  let hover: Point | null = null;
  const over = () => !!hover && inRect(corner, hover);
  return {
    screen: mainMenuSpec,
    setView(visible, scale) {
      // Mobile view: a 44 CSS px mute button 8 CSS px in from the window's top-right corner.
      if (!visible) corner = desktopCorner;
      else {
        const size = 44 / scale, m = 8 / scale;
        corner = { x: visible.x + visible.w - m - size, y: visible.y + m, w: size, h: size };
      }
    },
    render(ctx) {
      inner.render(ctx);
      const look = topBarButtonLook('mute', nav.mute.muted());
      drawIconButton(ctx, corner, look.icon, over());
      if (over()) drawButtonTooltip(ctx, corner, look.title);
    },
    click: (p) => {
      if (!clickButtons([{ ...corner, label: '', onClick: nav.mute.toggle }], p)) inner.click?.(p);
    },
    move: (p) => {
      hover = p;
      inner.move?.(p);
    },
    key: (e) => {
      if (isKey(e, 'm')) nav.mute.toggle();
    },
  };
}

export function mapSelect(maps: MapData[], best: () => BestStars, nav: { start: (m: MapData) => void; back: () => void }): Scene {
  const buttons = () =>
    mapButtons([
      ...maps.map((m) => ({ label: `${m.name}   ${starText(best()[m.id] ?? 0)}`, onClick: () => nav.start(m) })),
      { label: 'Back', onClick: nav.back },
    ]);
  return menuScene((ctx) => drawTitle(ctx, 'Select a map', 150), buttons, nav.back, () => mapSelectSpec(maps.length));
}

/** The settings screen; reads the live settings each frame so every place that changes them agrees. */
export function settingsScreen(get: () => Settings, change: (s: Settings) => void, saved: () => boolean, back: () => void): Scene {
  type Volume = 'sfxVolume' | 'musicVolume';
  type Toggle = 'muted' | 'screenShake' | 'reducedMotion';
  const step = (k: Volume, d: number) => () => {
    const settings = get();
    change({ ...settings, [k]: Math.round(Math.min(1, Math.max(0, settings[k] + d)) * 10) / 10 });
  };
  const rows: Array<[string, Volume]> = [
    ['SFX volume', 'sfxVolume'],
    ['Music volume', 'musicVolume'],
  ];
  const toggles: Array<[string, Toggle]> = [
    ['Mute', 'muted'],
    ['Screen shake', 'screenShake'],
    ['Reduced motion', 'reducedMotion'],
  ];
  const TOP = SETTINGS_TOP;
  const buttons = () => [
    ...toggles.map(([, k], i) => ({
      label: get()[k] ? 'On' : 'Off',
      x: cx + 60, y: TOP + (rows.length + i) * 66, w: 192, h: 52,
      onClick: () => change({ ...get(), [k]: !get()[k] }),
    })),
    ...rows.flatMap(([, k], i) => [
      { label: '−', x: cx + 60, y: TOP + i * 66, w: 52, h: 52, onClick: step(k, -0.1) },
      { label: '+', x: cx + 200, y: TOP + i * 66, w: 52, h: 52, onClick: step(k, 0.1) },
    ]),
    ...column([{ label: 'Back', onClick: back }], 570),
  ];
  return menuScene(
    (ctx) => {
      const settings = get();
      drawTitle(ctx, 'Settings', 150);
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      rows.forEach(([label, k], i) => {
        const y = TOP + 26 + i * 66;
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'right';
        ctx.fillText(label, cx + 20, y);
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(settings[k] * 100)}%`, cx + 156, y);
      });
      ctx.textAlign = 'right';
      toggles.forEach(([label], i) => ctx.fillText(label, cx + 20, TOP + 26 + (rows.length + i) * 66));
      ctx.textBaseline = 'alphabetic';
      if (!saved()) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '400 16px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Settings could not be saved; they will reset when you reload.', cx, 660);
      }
    },
    buttons,
    back,
    () => settingsSpec(saved()),
  );
}

export function endScreen(run: Run, best: number, nav: { retry: () => void; mapSelect: () => void }): Scene {
  const s = run.snapshot();
  const won = s.status === 'won';
  const buttons = endButtons([
    { label: 'Retry', onClick: nav.retry },
    { label: 'Map select', onClick: nav.mapSelect },
  ]);
  return menuScene(
    (ctx) => {
      drawTitle(ctx, won ? 'Victory' : 'Defeat', 170, 64, won ? '#4ade80' : '#f87171');
      drawTitle(ctx, `${run.map.name}  —  Score ${s.score}`, 240, 28);
      drawTitle(ctx, starText(won ? s.stars : 0), 310, 48, '#fbbf24');
      drawTitle(ctx, `Best: ${starText(best)}`, 360, 20, '#94a3b8');
    },
    () => buttons,
    nav.mapSelect,
    endScreenSpec,
  );
}
