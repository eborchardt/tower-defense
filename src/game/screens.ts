// Menu screens: main menu, map select (best stars), settings, end of run.
import type { MapData, Run } from '../sim';
import type { Point, Scene } from './scenes';
import type { BestStars, Settings } from './save';
import { column, clickButtons, drawBackdrop, drawButtons, drawTitle, hit, isKey, SCREEN, starText } from './ui';
import { drawIconButton } from './render';
import { drawButtonTooltip } from './tooltip';
import { topBarButtons } from './topBar';
import type { Button } from './ui';

/** A static screen: a backdrop, some text, and buttons; Esc triggers onBack if given. */
function menuScene(draw: (ctx: CanvasRenderingContext2D) => void, buttons: () => Button[], onBack?: () => void): Scene {
  let hover: Point | null = null;
  return {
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

export function mainMenu(nav: { play: () => void; guide: () => void; settings: () => void; muted: () => boolean; toggleMute: () => void }): Scene {
  const buttons = column(
    [
      { label: 'Play', onClick: nav.play },
      { label: 'Tower guide', onClick: nav.guide },
      { label: 'Settings', onClick: nav.settings },
    ],
    330,
  );
  // Mute in the top-right corner, where the top bar's mute button sits in a run.
  const mute = topBarButtons().find((b) => b.id === 'mute')!;
  const corner = { ...mute, x: SCREEN.width - 8 - mute.w, y: 8 };
  const inner = menuScene((ctx) => drawTitle(ctx, 'Tower Defense', 220, 64, '#a78bfa'), () => buttons);
  let hover: Point | null = null;
  const over = () => !!hover && hit({ ...corner, label: '', onClick: nav.toggleMute }, hover);
  return {
    render(ctx) {
      inner.render(ctx);
      drawIconButton(ctx, corner, nav.muted() ? 'muted' : 'mute', over());
      if (over()) drawButtonTooltip(ctx, corner, nav.muted() ? 'Unmute (M)' : 'Mute (M)');
    },
    click: (p) => {
      if (!clickButtons([{ ...corner, label: '', onClick: nav.toggleMute }], p)) inner.click?.(p);
    },
    move: (p) => {
      hover = p;
      inner.move?.(p);
    },
    key: (e) => {
      if (isKey(e, 'm')) nav.toggleMute();
    },
  };
}

export function mapSelect(maps: MapData[], best: () => BestStars, nav: { start: (m: MapData) => void; back: () => void }): Scene {
  const buttons = () =>
    column(
      [
        ...maps.map((m) => ({ label: `${m.name}   ${starText(best()[m.id] ?? 0)}`, onClick: () => nav.start(m) })),
        { label: 'Back', onClick: nav.back },
      ],
      220,
      420,
    );
  return menuScene((ctx) => drawTitle(ctx, 'Select a map', 150), buttons, nav.back);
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
  const cx = SCREEN.width / 2;
  const TOP = 220;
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
  );
}

export function endScreen(run: Run, best: number, nav: { retry: () => void; mapSelect: () => void }): Scene {
  const s = run.snapshot();
  const won = s.status === 'won';
  const buttons = column(
    [
      { label: 'Retry', onClick: nav.retry },
      { label: 'Map select', onClick: nav.mapSelect },
    ],
    420,
  );
  return menuScene(
    (ctx) => {
      drawTitle(ctx, won ? 'Victory' : 'Defeat', 170, 64, won ? '#4ade80' : '#f87171');
      drawTitle(ctx, `${run.map.name}  —  Score ${s.score}`, 240, 28);
      drawTitle(ctx, starText(won ? s.stars : 0), 310, 48, '#fbbf24');
      drawTitle(ctx, `Best: ${starText(best)}`, 360, 20, '#94a3b8');
    },
    () => buttons,
    nav.mapSelect,
  );
}

/** Shown instead of the scene while a touch device is in portrait; the run is paused meanwhile. */
export function drawRotatePrompt(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);
  const size = Math.max(16, Math.round(width / 14));
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Rotate your device', width / 2, height / 2);
  ctx.font = `400 ${Math.round(size * 0.55)}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('The game plays in landscape', width / 2, height / 2 + size * 1.2);
  ctx.restore();
}
