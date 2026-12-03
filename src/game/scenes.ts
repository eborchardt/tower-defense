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
  click?(p: Point): void;
  move?(p: Point | null): void;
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
