// The Simulation seam: pure, DOM-free, deterministic (ADR 0003).
// Everything outside src/sim talks to the game only through this module.
import { Path, type Point } from './path';
import { Rng } from './rng';

export type { Point };

export const STEP_HZ = 60;
export const STEP_SECONDS = 1 / STEP_HZ;
export const STARTING_LIVES = 20;

export interface PadData {
  x: number;
  y: number;
}

/** Wave shape is defined by the waves ticket; kept opaque here. */
export type WaveData = unknown;

export interface MapData {
  id: string;
  name: string;
  width: number;
  height: number;
  path: Array<[number, number]>;
  pads: PadData[];
  waves: WaveData[];
}

export type RunStatus = 'playing' | 'won' | 'lost';

export interface PadSnapshot {
  index: number;
  x: number;
  y: number;
  towerId: number | null;
}

export interface Snapshot {
  step: number;
  time: number;
  credits: number;
  lives: number;
  score: number;
  wave: number;
  status: RunStatus;
  pads: PadSnapshot[];
}

/** Events emitted by a step. Variants are added by later tickets. */
export type SimEvent = never;

export interface Run {
  readonly map: Readonly<MapData>;
  readonly pathLength: number;
  pointAt(progress: number): Point;
  /** Advance exactly one fixed 1/60 s step; returns the events of that step. */
  step(): SimEvent[];
  snapshot(): Snapshot;
}

export function createRun(map: MapData, seed: number): Run {
  const path = new Path(map.path);
  const rng = new Rng(seed);
  void rng;
  let stepCount = 0;
  const state = {
    credits: 0,
    lives: STARTING_LIVES,
    score: 0,
    wave: 0,
    status: 'playing' as RunStatus,
  };

  return {
    map,
    pathLength: path.length,
    pointAt: (progress) => path.pointAt(progress),
    step() {
      stepCount++;
      return [];
    },
    snapshot() {
      return {
        step: stepCount,
        time: stepCount * STEP_SECONDS,
        ...state,
        pads: map.pads.map((p, index) => ({ index, x: p.x, y: p.y, towerId: null })),
      };
    },
  };
}
