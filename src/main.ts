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
import { toggleMute, type MuteControl } from './game/volume';
import { isPortrait, portraitFit } from './game/touch';
import { toMap, viewLayout } from './game/mobileView';
import type { MobileState } from './game/sideRail';
import { drawRotatePrompt } from './game/rotatePrompt';
import { createPointerInput, type PointerSample } from './game/pointerInput';
import { fromFit, ScrolledFit, setUiTransform, visibleRect, type ScreenFit } from './game/screenFit';
import type { Scene } from './game/scenes';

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
/** While in portrait: whether the Mobile view would apply once turned to landscape (sizes the rotate prompt). */
let portraitMobile = false;
/** The Mobile view while it applies; then the canvas covers the whole window and the map sits inside it. */
let mobile: MobileState | null = null;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  const win = { width: window.innerWidth, height: window.innerHeight };
  // In portrait the run just stops stepping behind the rotate prompt, and carries on as it was once turned back.
  portrait = isTouchDevice && isPortrait(win);
  const view = portrait ? null : viewLayout(win, safeInsets(), isTouchDevice);
  portraitMobile = portrait && viewLayout({ width: win.height, height: win.width }, safeInsets(), isTouchDevice).mobile;
  // UI units are CSS px, so the window in UI units is the window itself.
  mobile = view?.mobile ? { map: view.map, ui: view.ui, dpr, win } : null;
  const f = portrait ? portraitFit(win) : mobile ? { scale: 1, x: 0, y: 0, width: win.width, height: win.height } : view!.map;
  canvas.style.left = `${f.x}px`;
  canvas.style.top = `${f.y}px`;
  canvas.style.width = `${f.width}px`;
  canvas.style.height = `${f.height}px`;
  canvas.width = Math.round(f.width * dpr);
  canvas.height = Math.round(f.height * dpr);
  if (mobile) setMapTransform(mobile);
  else ctx.setTransform(f.scale * dpr, 0, 0, f.scale * dpr, 0, 0);
}
/** Mobile view: map units onto the map's rectangle inside the full-window canvas. */
function setMapTransform(view: MobileState) {
  const { scale, x, y } = view.map;
  ctx.setTransform(scale * view.dpr, 0, 0, scale * view.dpr, x * view.dpr, y * view.dpr);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
window.visualViewport?.addEventListener('resize', resize);
document.addEventListener('fullscreenchange', resize);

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
const mute: MuteControl = { muted: () => settings.muted, toggle: () => changeSettings(toggleMute(settings)) };
const settingsScene = (back: () => void) => settingsScreen(() => settings, changeSettings, () => settingsSaved, back);
const menu = () => mainMenu({ play: toMapSelect, guide: toGuide, settings: toSettings, mute });
const toMainMenu = () => scenes.go(menu());
const toGuide = () => scenes.go(createGuide(toMainMenu));
const toMapSelect = () => scenes.go(mapSelect(maps, () => bestStars, { start: play, back: toMainMenu }));
const toSettings = () => scenes.go(settingsScene(toMainMenu));
function play(map: MapData) {
  scenes.go(
    createPlayScene(map, {
      fx: () => settings,
      mute,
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
      view: () => mobile,
      fullscreen: isTouchDevice && document.fullscreenEnabled ? () => void document.documentElement.requestFullscreen().catch(() => {}) : undefined,
    }),
  );
}

const scenes: SceneManager = new SceneManager(menu());
resize();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) scenes.current.pause?.();
});

/** Mobile view: a screen scene (menus, map select, settings, guide, end screen) fitted in UI units and drag-scrolled. */
const screenScroll = new ScrolledFit();
function screenFitFor(): ScreenFit | null {
  const scene: Scene = scenes.current;
  return screenScroll.fit(scene, mobile?.win ?? { width: 0, height: 0 }, mobile && scene.screen ? scene.screen(mobile.win) : null);
}
const cssPoint = (e: { clientX: number; clientY: number }) => ({ x: e.clientX, y: e.clientY });
function toScreen(e: { clientX: number; clientY: number }) {
  const screenFit = screenFitFor();
  if (mobile && screenFit) return fromFit(screenFit, cssPoint(e));
  if (mobile) return toMap(cssPoint(e), mobile.map);
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * SCREEN.width,
    y: ((e.clientY - rect.top) / rect.height) * SCREEN.height,
  };
}
// One input path: mouse and touch both arrive as pointer events, converted to game units here.
const input = createPointerInput(() => scenes.current);
const sample = (e: PointerEvent): PointerSample => ({
  id: e.pointerId,
  pointerType: e.pointerType,
  button: e.button,
  css: { x: e.clientX, y: e.clientY, t: e.timeStamp },
  game: toScreen(e),
  ui: mobile ? cssPoint(e) : undefined,
});
canvas.addEventListener('pointerdown', (e) => {
  if (portrait) return;
  if (e.pointerType === 'touch') e.preventDefault();
  input.down(sample(e));
});
canvas.addEventListener('pointermove', (e) => {
  if (portrait) return;
  const screenFit = screenFitFor();
  // A drag that scrolls the screen doesn't reach the scene, so its button highlight stays where it was.
  if (mobile && screenFit && e.pointerType === 'touch' && e.buttons && screenScroll.drag(cssPoint(e))) return input.scrolled(sample(e));
  input.move(sample(e));
});
canvas.addEventListener('pointerup', () => screenScroll.drag(null));
canvas.addEventListener('pointerup', (e) => input.up(sample(e)));
canvas.addEventListener('pointercancel', (e) => input.cancel(sample(e)));
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'touch') input.leave(e.timeStamp);
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  input.contextMenu(e.timeStamp);
});
window.addEventListener('keydown', (e) => scenes.current.key?.(e));

startLoop({
  step: () => scenes.current.step?.(),
  render: () => {
    if (portrait) return drawRotatePrompt(ctx, portraitMobile);
    const scene = scenes.current;
    const screenFit = screenFitFor();
    if (!screenFit) scene.setView?.(null, 1);
    if (!mobile) return scene.render(ctx);
    // Mobile view: clear the whole window, then draw the scene on the map; the play scene adds its rail or bar.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (screenFit) {
      // A screen: drawn in UI units at its fitted scale over the whole window.
      setUiTransform(ctx, mobile.dpr, screenFit);
      scene.setView?.(visibleRect(screenFit, mobile.win), screenFit.scale);
    } else setMapTransform(mobile);
    scene.render(ctx);
  },
  speed: () => (portrait ? 0 : scenes.current.speed?.() ?? 0),
  frame: () => {
    const m = scenes.current.music?.() ?? { intensity: 'calm', muffled: false };
    audio.setIntensity(m.intensity);
    audio.setMuffled(m.muffled);
  },
});
