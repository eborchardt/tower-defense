// Canvas-drawn screen widgets: titles and clickable buttons laid out in map coordinates (1280x720).
import type { Point } from '../sim';
import { audio } from './audio';

export const SCREEN = { width: 1280, height: 720 } as const;

export interface Button {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  onClick: () => void;
  disabled?: boolean;
}

/** A vertical column of buttons centred on the screen, starting at y. */
export function column(items: Array<Omit<Button, 'x' | 'y' | 'w' | 'h'>>, y: number, w = 320, h = 52, gap = 14): Button[] {
  return items.map((it, i) => ({ ...it, x: (SCREEN.width - w) / 2, y: y + i * (h + gap), w, h }));
}

export const hit = (b: Button, p: Point) =>
  !b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

export function clickButtons(buttons: Button[], p: Point): boolean {
  const b = buttons.find((b) => hit(b, p));
  if (b) audio.play('click');
  b?.onClick();
  return !!b;
}

export function drawButtons(ctx: CanvasRenderingContext2D, buttons: Button[], hover: Point | null) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  for (const b of buttons) {
    const over = hover && hit(b, hover);
    ctx.fillStyle = b.disabled ? '#1e293b' : over ? '#334155' : '#1e293b';
    ctx.strokeStyle = b.disabled ? '#334155' : over ? '#a78bfa' : '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.disabled ? '#64748b' : '#e2e8f0';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
  }
  ctx.textBaseline = 'alphabetic';
}

export function drawBackdrop(ctx: CanvasRenderingContext2D, dim = false) {
  ctx.fillStyle = dim ? 'rgba(15, 23, 42, 0.78)' : '#0f172a';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
}

export function drawTitle(ctx: CanvasRenderingContext2D, text: string, y: number, size = 48, color = '#e2e8f0') {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, SCREEN.width / 2, y);
}

export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

/** True when `e` is the letter key `letter`, with or without Shift / Caps Lock. */
export const isKey = (e: KeyboardEvent, letter: string) => e.key.toLowerCase() === letter.toLowerCase();
