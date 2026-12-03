import { createRun, nextSpeed, type Speed } from './sim';
import { map1 } from './maps';
import { startLoop } from './game/loop';
import { drawEnemies, drawMap, drawTopBar, drawTowers, PAD_RADIUS, ShotFx } from './game/render';
import type { TowerType } from './sim';
import { drawRange, drawTowerPanel } from './game/selection';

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

let selectedId: number | null = null;
let hover: { x: number; y: number } | null = null;
let paused = false;
let speed: Speed = 1;

function toMap(e: MouseEvent) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * run.map.width,
    y: ((e.clientY - rect.top) / rect.height) * run.map.height,
  };
}
const padAt = (p: { x: number; y: number }) =>
  run.snapshot().pads.find((pad) => Math.hypot(pad.x - p.x, pad.y - p.y) <= PAD_RADIUS);
const selected = () => run.snapshot().towers.find((t) => t.id === selectedId);

canvas.addEventListener('click', (e) => {
  const pad = padAt(toMap(e));
  if (!pad) selectedId = null;
  else if (pad.towerId !== null) selectedId = pad.towerId;
  else if (run.build(pad.index, picked).ok) selectedId = null;
});
canvas.addEventListener('mousemove', (e) => (hover = toMap(e)));
canvas.addEventListener('mouseleave', () => (hover = null));
// Right-click closes menus (none open yet beyond the selection panel).
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  selectedId = null;
});

window.addEventListener('keydown', (e) => {
  if (e.key === '1') picked = 'pulse';
  if (e.key === 'Tab') {
    e.preventDefault();
    const towers = run.snapshot().towers;
    if (towers.length) {
      const i = towers.findIndex((t) => t.id === selectedId);
      selectedId = towers[(i + (e.shiftKey ? towers.length - 1 : 1)) % towers.length].id;
    }
  }
  if (e.key === 't' || e.key === 'T') if (selectedId !== null) run.cycleTargeting(selectedId);
  if (e.key === 's' || e.key === 'S') if (selectedId !== null && run.sell(selectedId).ok) selectedId = null;
  if (e.key === 'Escape') {
    if (selectedId !== null) selectedId = null;
    else paused = !paused;
  }
  if (e.key === 'f' || e.key === 'F') speed = nextSpeed(speed);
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
    const sel = selected();
    if (selectedId !== null && !sel) selectedId = null;
    const hoverPad = hover && padAt(hover);
    const hovered = hoverPad && run.snapshot().towers.find((t) => t.id === hoverPad.towerId);
    if (hovered && hovered.id !== sel?.id) drawRange(ctx, hovered);
    if (sel) {
      drawRange(ctx, sel);
      drawTowerPanel(ctx, run, sel);
    }
    drawTopBar(ctx, run, speed);
    if (paused) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused (Esc)', run.map.width / 2, run.map.height / 2);
    }
  },
  speed: () => (paused ? 0 : speed),
});
