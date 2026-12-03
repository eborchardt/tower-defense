// Menu screens: main menu, Tower guide, map select (best stars), settings, end of run.
import type { MapData, Run } from '../sim';
import type { Point, Scene } from './scenes';
import type { BestStars, Settings } from './save';
import { column, clickButtons, drawBackdrop, drawButtons, drawTitle, SCREEN, starText } from './ui';
import type { Button } from './ui';
import { createGuide } from './guide';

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

export function mainMenu(nav: { play: () => void; guide: () => void; settings: () => void }): Scene {
  const buttons = column(
    [
      { label: 'Play', onClick: nav.play },
      { label: 'Tower guide', onClick: nav.guide },
      { label: 'Settings', onClick: nav.settings },
    ],
    330,
  );
  return menuScene((ctx) => drawTitle(ctx, 'Tower Defense', 220, 64, '#a78bfa'), () => buttons);
}

/** The Tower guide as its own screen (from the main menu); H, Esc and Back return. */
export function guideScreen(back: () => void): Scene {
  const guide = createGuide(back);
  return { render: (ctx) => guide.render(ctx), click: (p) => guide.click(p), move: (p) => guide.move(p), key: (e) => guide.key(e) };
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

export function settingsScreen(settings: Settings, change: (s: Settings) => void, saved: () => boolean, back: () => void): Scene {
  type Volume = 'sfxVolume' | 'musicVolume';
  type Toggle = 'screenShake' | 'reducedMotion';
  const step = (k: Volume, d: number) => () =>
    change({ ...settings, [k]: Math.round(Math.min(1, Math.max(0, settings[k] + d)) * 10) / 10 });
  const rows: Array<[string, Volume]> = [
    ['SFX volume', 'sfxVolume'],
    ['Music volume', 'musicVolume'],
  ];
  const toggles: Array<[string, Toggle]> = [
    ['Screen shake', 'screenShake'],
    ['Reduced motion', 'reducedMotion'],
  ];
  const cx = SCREEN.width / 2;
  const buttons = () => [
    ...toggles.map(([, k], i) => ({
      label: settings[k] ? 'On' : 'Off',
      x: cx + 60, y: 250 + (rows.length + i) * 70, w: 192, h: 52,
      onClick: () => change({ ...settings, [k]: !settings[k] }),
    })),
    ...rows.flatMap(([, k], i) => [
      { label: '−', x: cx + 60, y: 250 + i * 70, w: 52, h: 52, onClick: step(k, -0.1) },
      { label: '+', x: cx + 200, y: 250 + i * 70, w: 52, h: 52, onClick: step(k, 0.1) },
    ]),
    ...column([{ label: 'Back', onClick: back }], 540),
  ];
  return menuScene(
    (ctx) => {
      drawTitle(ctx, 'Settings', 150);
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      rows.forEach(([label, k], i) => {
        const y = 276 + i * 70;
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'right';
        ctx.fillText(label, cx + 20, y);
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(settings[k] * 100)}%`, cx + 156, y);
      });
      ctx.textAlign = 'right';
      toggles.forEach(([label], i) => ctx.fillText(label, cx + 20, 276 + (rows.length + i) * 70));
      ctx.textBaseline = 'alphabetic';
      if (!saved()) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '400 16px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Settings could not be saved; they will reset when you reload.', cx, 640);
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
