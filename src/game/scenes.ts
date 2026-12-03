import type { Intensity } from './music';
// Scene manager: exactly one scene is active; main.ts routes loop ticks and input to it.

export interface Point {
  x: number;
  y: number;
}

import type { Rect } from './rect';
import type { ScreenSpec } from './screenFit';
import type { Size } from './touch';

export interface Scene {
  /** Mobile view: the scene is a screen drawn in UI units, fitted (and scrolled) by main.ts from this spec. */
  screen?(win: Size): ScreenSpec;
  /** Mobile view: the design-unit rectangle the window shows and the scale, or null outside the Mobile view. */
  setView?(visible: Rect | null, scale: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  /** One 1/60 s simulation step (only scenes with a run). */
  step?(): void;
  /** Steps per real-time step; 0 = paused. Defaults to 0 (menus don't step). */
  speed?(): number;
  /** The music for this scene: drum intensity and whether it is muffled (paused). Absent means calm, unmuffled. */
  music?(): { intensity: Intensity; muffled: boolean };
  /** A click or a tap, in map units; in the Mobile view `ui` is the same point in UI units; `touch` is true for a tap, which gets extra reach on menu options. */
  click?(p: Point, touch?: boolean, ui?: Point): void;
  /** Mouse position, or null once it leaves. With `touch`, the point a finger is held at (null once lifted):
   *  options there light up at once, but tooltips wait for a Long press. */
  move?(p: Point | null, touch?: boolean, ui?: Point | null): void;
  /** A Long press is held at p (touch only): show tooltips; lifting the finger then does nothing. */
  longPress?(p: Point): void;
  /** The page was hidden: pause the run if there is one. */
  pause?(): void;
  contextMenu?(): void;
  key?(e: KeyboardEvent): void;
}

export class SceneManager {
  current: Scene;
  constructor(initial: Scene) {
    this.current = initial;
  }
  go(scene: Scene) {
    this.current = scene;
  }
}
