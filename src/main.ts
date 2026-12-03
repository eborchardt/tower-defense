import { createRun } from './sim';
import { map1 } from './maps';
import { startLoop } from './game/loop';
import { drawEnemies, drawMap, drawTopBar, drawTowers, PAD_RADIUS, ShotFx } from './game/render';
import type { TowerType } from './sim';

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

const shots = new ShotFx();
// Tower picked with keys 1-5; clicking an empty pad builds it (Pulse until the radial menu lands).
let picked: TowerType = 'pulse';

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * run.map.width;
  const y = ((e.clientY - rect.top) / rect.height) * run.map.height;
  const pad = run.snapshot().pads.find((p) => Math.hypot(p.x - x, p.y - y) <= PAD_RADIUS);
  if (pad && pad.towerId === null) run.build(pad.index, picked);
});

window.addEventListener('keydown', (e) => {
  if (e.key === '1') picked = 'pulse';
  if (e.code === 'Space') {
    e.preventDefault();
    run.startWave();
  }
});

startLoop({
  step: () => shots.push(run.step()),
  render: () => {
    drawMap(ctx, run);
    drawTowers(ctx, run);
    drawEnemies(ctx, run);
    shots.draw(ctx);
    drawTopBar(ctx, run);
  },
  speed: () => 1,
});
