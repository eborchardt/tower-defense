import { maps } from './maps';
import type { MapData } from './sim';
import { startLoop } from './game/loop';
import { createGuide } from './game/guide';
import { createPlayScene } from './game/play';
import { SceneManager } from './game/scenes';
import { endScreen, mainMenu, mapSelect, settingsScreen } from './game/screens';
import { loadBestStars, loadSettings, recordStars, saveBestStars, saveSettings } from './game/save';
import { SCREEN } from './game/ui';
import { audio } from './game/audio';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ctx = canvas.getContext('2d')!;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(window.innerWidth / SCREEN.width, window.innerHeight / SCREEN.height);
  canvas.style.width = `${SCREEN.width * scale}px`;
  canvas.style.height = `${SCREEN.height * scale}px`;
  canvas.width = Math.round(SCREEN.width * scale * dpr);
  canvas.height = Math.round(SCREEN.height * scale * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let bestStars = loadBestStars();
let settings = loadSettings();
let settingsSaved = true;
audio.setVolumes(settings);
const unlockAudio = () => audio.unlock();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

const toMainMenu = () => scenes.go(mainMenu({ play: toMapSelect, guide: toGuide, settings: toSettings }));
const toGuide = () => scenes.go(createGuide(toMainMenu));
const toMapSelect = () => scenes.go(mapSelect(maps, () => bestStars, { start: play, back: toMainMenu }));
const toSettings = () =>
  scenes.go(
    settingsScreen(
      settings,
      (s) => {
        settings = s;
        audio.setVolumes(s);
        settingsSaved = saveSettings(s);
        toSettings();
      },
      () => settingsSaved,
      toMainMenu,
    ),
  );
function play(map: MapData) {
  scenes.go(
    createPlayScene(map, {
      fx: () => settings,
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
    }),
  );
}

const scenes = new SceneManager(mainMenu({ play: toMapSelect, guide: toGuide, settings: toSettings }));

function toScreen(e: MouseEvent) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * SCREEN.width,
    y: ((e.clientY - rect.top) / rect.height) * SCREEN.height,
  };
}
canvas.addEventListener('click', (e) => scenes.current.click?.(toScreen(e)));
canvas.addEventListener('mousemove', (e) => scenes.current.move?.(toScreen(e)));
canvas.addEventListener('mouseleave', () => scenes.current.move?.(null));
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  scenes.current.contextMenu?.();
});
window.addEventListener('keydown', (e) => scenes.current.key?.(e));

startLoop({
  step: () => scenes.current.step?.(),
  render: () => scenes.current.render(ctx),
  speed: () => scenes.current.speed?.() ?? 0,
});
