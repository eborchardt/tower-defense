// The in-run scene: board input, rendering and the pause overlay. Calls onEnd once the run is won or lost.
import { createRun, nextSpeed } from '../sim';
import type { MapData, Run, Speed, TowerType } from '../sim';
import { drawEnemies, drawMap, drawTopBar, drawTowers, PAD_RADIUS, ShotFx } from './render';
import { drawRange, drawTowerPanel } from './selection';
import type { Scene } from './scenes';
import { audio } from './audio';
import { cuesFor } from './cues';
import { column, clickButtons, drawBackdrop, drawButtons, drawTitle } from './ui';

export interface PlayHandlers {
  onEnd: (run: Run) => void;
  onRetry: () => void;
  onQuit: () => void;
}

export function createPlayScene(map: MapData, h: PlayHandlers): Scene {
  const run = createRun(map, Date.now() >>> 0);
  const shots = new ShotFx();
  // Tower picked with keys 1-5; clicking an empty pad builds it (Pulse until the radial menu lands).
  let picked: TowerType = 'pulse';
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
      const events = run.step();
      shots.push(events);
      audio.playAll(cuesFor(events));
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
      const pad = padAt(p);
      if (!pad) selectedId = null;
      else if (pad.towerId !== null) selectedId = pad.towerId;
      else if (run.build(pad.index, picked).ok) {
        selectedId = null;
        audio.play('build');
      } else audio.play('error');
    },
    move: (p) => (hover = p),
    contextMenu: () => (selectedId = null),
    key(e) {
      if (e.key === 'p' || e.key === 'P') {
        paused = !paused;
        return;
      }
      if (e.key === 'Escape') {
        if (selectedId !== null && !paused) selectedId = null;
        else paused = !paused;
        return;
      }
      if (paused) return;
      if (e.key === '1') picked = 'pulse';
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
      if (e.key === 's' || e.key === 'S') if (selectedId !== null && run.sell(selectedId).ok) {
        selectedId = null;
        audio.play('sell');
      }
      if (e.code === 'Space') {
        e.preventDefault();
        audio.play(run.startWave().ok ? 'waveStart' : 'error');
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
      drawTopBar(ctx, run, speed);
      if (paused) {
        drawBackdrop(ctx, true);
        drawTitle(ctx, 'Paused', 240);
        drawButtons(ctx, pauseButtons, hover);
      }
    },
  };
}
