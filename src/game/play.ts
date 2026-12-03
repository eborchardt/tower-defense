// The in-run scene: board input, rendering and the pause overlay. Calls onEnd once the run is won or lost.
import { createRun, nextSpeed, TOWER_TYPES } from '../sim';
import type { MapData, Run, Speed, TowerType } from '../sim';
import { drawEnemies, drawMap, drawTopBar, drawTowers, PAD_RADIUS, ShotFx } from './render';
import { drawRange, drawTowerPanel } from './selection';
import { drawRadial, radialSlotAt, type RadialMenu } from './radial';
import type { Scene } from './scenes';
import { column, clickButtons, drawBackdrop, drawButtons, drawTitle } from './ui';

export interface PlayHandlers {
  onEnd: (run: Run) => void;
  onRetry: () => void;
  onQuit: () => void;
}

export function createPlayScene(map: MapData, h: PlayHandlers): Scene {
  const run = createRun(map, Date.now() >>> 0);
  const shots = new ShotFx();
  // Tower picked with keys 1-5 (highlighted in the radial menu; pressed while it is open, builds it).
  let picked: TowerType = 'pulse';
  let radial: RadialMenu | null = null;
  let selectedId: number | null = null;
  let hover: { x: number; y: number } | null = null;
  let paused = false;
  let speed: Speed = 1;
  let ended = false;

  const pauseButtons = column(
    [
      { label: 'Resume', onClick: () => (paused = false) },
      { label: 'Retry', onClick: () => h.onRetry() },
      { label: 'Map select', onClick: () => h.onQuit() },
    ],
    300,
  );

  const padAt = (p: { x: number; y: number }) =>
    run.snapshot().pads.find((pad) => Math.hypot(pad.x - p.x, pad.y - p.y) <= PAD_RADIUS);
  const selected = () => run.snapshot().towers.find((t) => t.id === selectedId);

  return {
    step() {
      shots.push(run.step());
      if (!ended && run.snapshot().status !== 'playing') {
        ended = true;
        h.onEnd(run);
      }
    },
    speed: () => (paused ? 0 : speed),
    click(p) {
      if (paused) {
        clickButtons(pauseButtons, p);
        return;
      }
      if (radial) {
        const slot = radialSlotAt(radial, p);
        if (slot) {
          picked = slot;
          if (run.build(radial.padIndex, slot).ok) radial = null;
          return;
        }
        radial = null;
      }
      const pad = padAt(p);
      if (!pad) selectedId = null;
      else if (pad.towerId !== null) selectedId = pad.towerId;
      else {
        selectedId = null;
        radial = { padIndex: pad.index, x: pad.x, y: pad.y };
      }
    },
    move: (p) => (hover = p),
    contextMenu: () => {
      if (radial) radial = null;
      else selectedId = null;
    },
    key(e) {
      if (e.key === 'p' || e.key === 'P') {
        paused = !paused;
        return;
      }
      if (e.key === 'Escape') {
        if (radial && !paused) radial = null;
        else if (selectedId !== null && !paused) selectedId = null;
        else paused = !paused;
        return;
      }
      if (paused) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= TOWER_TYPES.length) {
        picked = TOWER_TYPES[n - 1];
        if (radial && run.build(radial.padIndex, picked).ok) radial = null;
      }
      if (e.key === 'f' || e.key === 'F') speed = nextSpeed(speed);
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
      if (e.code === 'Space') {
        e.preventDefault();
        run.startWave();
      }
    },
    render(ctx) {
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
      if (radial) drawRadial(ctx, radial, run.snapshot().credits, picked, hover);
      drawTopBar(ctx, run, speed);
      if (paused) {
        drawBackdrop(ctx, true);
        drawTitle(ctx, 'Paused', 240);
        drawButtons(ctx, pauseButtons, hover);
      }
    },
  };
}
