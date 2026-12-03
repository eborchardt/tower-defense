import { createRun } from './sim';
import { map1 } from './maps';
import { startLoop } from './game/loop';
import { drawEnemies, drawMap, drawTopBar } from './game/render';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ctx = canvas.getContext('2d')!;
const run = createRun(map1, Date.now() >>> 0);

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(window.innerWidth / run.map.width, window.innerHeight / run.map.height);
  canvas.style.width = `${run.map.width * scale}px`;
  canvas.style.height = `${run.map.height * scale}px`;
  canvas.width = Math.round(run.map.width * scale * dpr);
  canvas.height = Math.round(run.map.height * scale * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    run.startWave();
  }
});

startLoop({
  step: () => run.step(),
  render: () => {
    drawMap(ctx, run);
    drawEnemies(ctx, run);
    drawTopBar(ctx, run);
  },
  speed: () => 1,
});
