import { maps } from './maps';
import type { MapData } from './sim';
import { startLoop } from './game/loop';
import { createGuide } from './game/guide';
import { createPlayScene } from './game/play';
import { SceneManager } from './game/scenes';
import { endScreen, mainMenu, mapSelect, settingsScreen } from './game/screens';
import { type Settings, loadBestStars, loadSettings, recordStars, saveBestStars, saveSettings } from './game/save';
import { SCREEN } from './game/ui';
import { audio } from './game/audio';
import { toggleMute } from './game/volume';
import { fitScreen, isPortrait, pressEnd, pressState, type PressPoint } from './game/touch';
import { drawRotatePrompt } from './game/screens';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ctx = canvas.getContext('2d')!;

/** Safe-area insets (notch, home indicator), read from CSS env() through a hidden probe element. */
const insetProbe = document.querySelector<HTMLElement>('#safe-area')!;
function safeInsets() {
  const cs = getComputedStyle(insetProbe);
  const px = (v: string) => parseFloat(v) || 0;
  return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
}
const isTouchDevice = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
let portrait = false;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const win = { width: window.innerWidth, height: window.innerHeight };
  const wasPortrait = portrait;
  portrait = isTouchDevice && isPortrait(win);
  if (portrait && !wasPortrait) scenes?.current.pause?.();
  // In portrait the canvas fills the window to show the rotate prompt; otherwise it is the fitted game screen.
  const f = portrait ? { scale: Math.min(win.width / SCREEN.width, win.height / SCREEN.height), x: 0, y: 0, width: win.width, height: win.height } : fitScreen(win, safeInsets());
  canvas.style.left = `${f.x}px`;
  canvas.style.top = `${f.y}px`;
  canvas.style.width = `${f.width}px`;
  canvas.style.height = `${f.height}px`;
  canvas.width = Math.round(f.width * dpr);
  canvas.height = Math.round(f.height * dpr);
  ctx.setTransform(f.scale * dpr, 0, 0, f.scale * dpr, 0, 0);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

let bestStars = loadBestStars();
let settings = loadSettings();
let settingsSaved = true;
audio.setVolumes(settings);
const unlockAudio = () => audio.unlock();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('pointerup', unlockAudio); // iOS Safari only starts audio at the end of a touch
window.addEventListener('keydown', unlockAudio);

/** The one way settings change: saves them, applies them to audio; open screens read them live. */
function changeSettings(s: Settings) {
  settings = s;
  audio.setVolumes(s);
  settingsSaved = saveSettings(s);
}
const toggleMuted = () => changeSettings(toggleMute(settings));
const settingsScene = (back: () => void) => settingsScreen(() => settings, changeSettings, () => settingsSaved, back);
const menu = () => mainMenu({ play: toMapSelect, guide: toGuide, settings: toSettings, muted: () => settings.muted, toggleMute: toggleMuted });
const toMainMenu = () => scenes.go(menu());
const toGuide = () => scenes.go(createGuide(toMainMenu));
const toMapSelect = () => scenes.go(mapSelect(maps, () => bestStars, { start: play, back: toMainMenu }));
const toSettings = () => scenes.go(settingsScene(toMainMenu));
function play(map: MapData) {
  scenes.go(
    createPlayScene(map, {
      fx: () => settings,
      muted: () => settings.muted,
      toggleMute: toggleMuted,
      settings: settingsScene,
      onEnd: (run) => {
        const s = run.snapshot();
        if (s.status === 'won') {
          bestStars = recordStars(bestStars, map.id, s.stars);
          saveBestStars(bestStars);
        }
        scenes.go(endScreen(run, bestStars[map.id] ?? 0, { retry: () => play(map), mapSelect: toMapSelect }));
      },
      onRetry: () => play(map),
      onQuit: toMapSelect,
      touch: isTouchDevice,
      fullscreen: isTouchDevice && document.fullscreenEnabled ? () => void document.documentElement.requestFullscreen().then(resize, () => {}) : undefined,
    }),
  );
}

const scenes: SceneManager = new SceneManager(menu());
resize();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) scenes.current.pause?.();
});

function toScreen(e: { clientX: number; clientY: number }) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * SCREEN.width,
    y: ((e.clientY - rect.top) / rect.height) * SCREEN.height,
  };
}
// Mouse keeps its click/mousemove path. Touch goes through pointer events, turned into taps and Long presses;
// the browser's synthesized mouse events and click after a touch are ignored so one tap acts once.
let lastTouchAt = -Infinity;
const afterTouch = () => performance.now() - lastTouchAt < 800;
canvas.addEventListener('click', (e) => {
  if ((e as PointerEvent).pointerType === 'touch' || afterTouch()) return;
  scenes.current.click?.(toScreen(e));
});
canvas.addEventListener('mousemove', (e) => {
  if (!afterTouch()) scenes.current.move?.(toScreen(e));
});
canvas.addEventListener('mouseleave', () => {
  if (!afterTouch()) scenes.current.move?.(null);
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!afterTouch()) scenes.current.contextMenu?.();
});

let press: { id: number; down: PressPoint; css: PressPoint; timer: number; done: boolean } | null = null;
const cssAt = (e: PointerEvent): PressPoint => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || press || portrait) return;
  e.preventDefault();
  lastTouchAt = performance.now();
  const css = cssAt(e);
  const p = toScreen(e);
  const timer = window.setTimeout(() => {
    if (press && !press.done) scenes.current.longPress?.(p);
  }, 500);
  press = { id: e.pointerId, down: css, css, timer, done: false };
  scenes.current.move?.(p, true); // a finger held down counts as hover, so the option lights up
});
canvas.addEventListener('pointermove', (e) => {
  if (!press || e.pointerId !== press.id) return;
  lastTouchAt = performance.now();
  if (pressState(press.down, cssAt(e)) === 'drag') {
    press.done = true;
    clearTimeout(press.timer);
  }
  scenes.current.move?.(toScreen(e), true);
});
const endPress = (e: PointerEvent, cancelled: boolean) => {
  if (!press || e.pointerId !== press.id) return;
  lastTouchAt = performance.now();
  clearTimeout(press.timer);
  const kind = press.done || cancelled ? 'none' : pressEnd(press.down, cssAt(e));
  const p = toScreen(e);
  press = null;
  scenes.current.move?.(null, true);
  if (kind === 'tap') scenes.current.click?.(p, true);
};
canvas.addEventListener('pointerup', (e) => endPress(e, false));
canvas.addEventListener('pointercancel', (e) => endPress(e, true));
window.addEventListener('keydown', (e) => scenes.current.key?.(e));

startLoop({
  step: () => scenes.current.step?.(),
  render: () => (portrait ? drawRotatePrompt(ctx) : scenes.current.render(ctx)),
  speed: () => (portrait ? 0 : scenes.current.speed?.() ?? 0),
});
