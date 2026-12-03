// The map as the player sees it: a pre-rendered static layer (background, Scenery, path, rim, pads) plus the
// per-frame decorations (direction chevrons, Spawn and Exit gates, pre-wave labels).
import type { Point, Run } from '../sim';
import { drawMap } from './render';
import { PLAY_AREA, placeMarkers, placeScenery, type Gate } from './mapDecor';

const CHEVRON_SPACING = 48;
/** Chevrons drift toward the Exit at this many px per second. */
const CHEVRON_SPEED = 30;
/** Chevrons are stronger along this first stretch after the Spawn. */
const STRONG_STRETCH = 260;
const SPAWN_COLOR = '#7dd3fc';
const EXIT_COLOR = '#ef4444';

export class MapView {
  private readonly layer: HTMLCanvasElement;
  private readonly spawn: Gate;
  private readonly exit: Gate;

  constructor(private readonly run: Run) {
    const path = { length: run.pathLength, pointAt: (d: number) => run.pointAt(d) };
    const markers = placeMarkers(path);
    this.spawn = markers.spawn;
    this.exit = markers.exit;
    this.layer = document.createElement('canvas');
    this.layer.width = run.map.width;
    this.layer.height = run.map.height;
    drawMap(this.layer.getContext('2d')!, run, placeScenery(run.map, path));
  }

  /** The static map layer, then chevrons and gates (above the path, below towers and enemies). */
  draw(ctx: CanvasRenderingContext2D, now: number, reducedMotion: boolean): void {
    ctx.drawImage(this.layer, 0, 0);
    const t = reducedMotion ? 0 : now / 1000;
    this.drawChevrons(ctx, t);
    this.drawSpawn(ctx, reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3));
    this.drawExit(ctx);
  }

  /** "Enemies enter here" and "Exit" beside the gates; call only before wave 1 starts. */
  drawLabels(ctx: CanvasRenderingContext2D): void {
    label(ctx, this.spawn, 'Enemies enter here', SPAWN_COLOR);
    label(ctx, this.exit, 'Exit', '#fca5a5');
  }

  private drawChevrons(ctx: CanvasRenderingContext2D, t: number): void {
    const { run } = this;
    const offset = (t * CHEVRON_SPEED) % CHEVRON_SPACING;
    ctx.save();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let d = this.spawn.progress + offset; d < this.exit.progress - 20; d += CHEVRON_SPACING) {
      const from = d - this.spawn.progress;
      ctx.globalAlpha = from < STRONG_STRETCH ? 0.55 - 0.4 * (from / STRONG_STRETCH) : 0.15;
      const p = run.pointAt(d);
      const dir = unit(run.pointAt(d - 3), run.pointAt(d + 3));
      const nx = -dir.y, ny = dir.x;
      ctx.beginPath();
      ctx.moveTo(p.x - dir.x * 5 + nx * 6, p.y - dir.y * 5 + ny * 6);
      ctx.lineTo(p.x + dir.x * 3, p.y + dir.y * 3);
      ctx.lineTo(p.x - dir.x * 5 - nx * 6, p.y - dir.y * 5 - ny * 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSpawn(ctx: CanvasRenderingContext2D, pulse: number): void {
    gateFrame(ctx, this.spawn, SPAWN_COLOR, 8 + 14 * pulse);
  }

  private drawExit(ctx: CanvasRenderingContext2D): void {
    gateFrame(ctx, this.exit, EXIT_COLOR, 10);
    // Lives icon: a small heart just past the gate.
    const { point: p, dir } = this.exit;
    const hx = p.x + dir.x * 4, hy = p.y + dir.y * 4;
    ctx.save();
    ctx.fillStyle = EXIT_COLOR;
    ctx.shadowColor = EXIT_COLOR;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 6);
    ctx.bezierCurveTo(hx - 9, hy - 1, hx - 4, hy - 8, hx, hy - 3);
    ctx.bezierCurveTo(hx + 4, hy - 8, hx + 9, hy - 1, hx, hy + 6);
    ctx.fill();
    ctx.restore();
  }
}

function unit(a: Point, b: Point): Point {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
}

/** Two posts across the path joined by a bar, facing along the path. */
function gateFrame(ctx: CanvasRenderingContext2D, g: Gate, color: string, glow: number): void {
  const { point: p, dir } = g;
  const nx = -dir.y, ny = dir.x;
  const half = 21;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x + nx * half, p.y + ny * half);
  ctx.lineTo(p.x - nx * half, p.y - ny * half);
  ctx.stroke();
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.arc(p.x + nx * half * s, p.y + ny * half * s, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A short label to the side of a gate, kept inside the play area. */
function label(ctx: CanvasRenderingContext2D, g: Gate, text: string, color: string): void {
  ctx.save();
  ctx.font = '600 14px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 16;
  const h = 24;
  const nx = -g.dir.y, ny = g.dir.x;
  // Beside the gate, on the side with more room.
  const side = nx * (640 - g.point.x) + ny * (360 - g.point.y) >= 0 ? 1 : -1;
  let cx = g.point.x + nx * side * 50;
  let cy = g.point.y + ny * side * 50;
  const a = PLAY_AREA;
  cx = Math.min(Math.max(cx, a.left + w / 2), a.right - w / 2);
  cy = Math.min(Math.max(cy, a.top + h / 2), a.bottom - h / 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy);
  ctx.restore();
}
