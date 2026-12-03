// Scene manager: exactly one scene is active; main.ts routes loop ticks and input to it.

export interface Point {
  x: number;
  y: number;
}

export interface Scene {
  render(ctx: CanvasRenderingContext2D): void;
  /** One 1/60 s simulation step (only scenes with a run). */
  step?(): void;
  /** Steps per real-time step; 0 = paused. Defaults to 0 (menus don't step). */
  speed?(): number;
  /** A click or a tap; `touch` is true for a tap, which gets extra reach on menu options. */
  click?(p: Point, touch?: boolean): void;
  /** Pointer position, or null once it leaves. On touch, a finger held down counts as hover. */
  move?(p: Point | null, touch?: boolean): void;
  /** A Long press is held at p (touch only): show tooltips; lifting the finger then does nothing. */
  longPress?(p: Point): void;
  /** The page was hidden or the device turned to portrait: pause the run if there is one. */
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
