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

export type EnemyType = 'grunt';

export interface EnemyStats {
  /** Path units per second. */
  speed: number;
  health: number;
  /** Lives lost when this enemy leaks. */
  leakCost: number;
}

export const ENEMY_STATS: Record<EnemyType, EnemyStats> = {
  grunt: { speed: 80, health: 10, leakCost: 1 },
};

/** A run of identical enemies within a wave. */
export interface SpawnGroup {
  enemy: EnemyType;
  count: number;
  /** Seconds between spawns in this group. */
  interval: number;
  /** Seconds after the wave starts before the first spawn (default 0). */
  delay?: number;
}

export interface WaveData {
  groups: SpawnGroup[];
}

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

export interface EnemySnapshot {
  id: number;
  type: EnemyType;
  progress: number;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
}

export interface Snapshot {
  step: number;
  time: number;
  credits: number;
  lives: number;
  score: number;
  wave: number;
  status: RunStatus;
  /** Total waves on this map (for "wave X/N"). */
  waveCount: number;
  pads: PadSnapshot[];
  enemies: EnemySnapshot[];
}

/** Events emitted by a step; discriminated on `type`. */
export type SimEvent =
  | { type: 'enemySpawned'; enemyId: number; enemy: EnemyType; wave: number }
  | { type: 'leak'; enemyId: number; enemy: EnemyType; livesLost: number; lives: number }
  | { type: 'runLost' };

export type CommandResult = { ok: true } | { ok: false; reason: string };

export interface Run {
  readonly map: Readonly<MapData>;
  readonly pathLength: number;
  pointAt(progress: number): Point;
  /** Advance exactly one fixed 1/60 s step; returns the events of that step. */
  step(): SimEvent[];
  snapshot(): Snapshot;
  /** Start the next wave (Space). */
  startWave(): CommandResult;
}

interface Enemy {
  id: number;
  type: EnemyType;
  progress: number;
  health: number;
}

interface PendingSpawn {
  at: number; // step index
  enemy: EnemyType;
  wave: number;
}

export function createRun(map: MapData, seed: number): Run {
  const path = new Path(map.path);
  const rng = new Rng(seed);
  void rng;
  let stepCount = 0;
  let nextEnemyId = 1;
  const enemies: Enemy[] = [];
  let pending: PendingSpawn[] = [];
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
    startWave() {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
      if (state.wave >= map.waves.length) return { ok: false, reason: 'no-more-waves' };
      const wave = ++state.wave;
      for (const g of map.waves[wave - 1].groups) {
        for (let k = 0; k < g.count; k++) {
          const at = stepCount + Math.round(((g.delay ?? 0) + k * g.interval) * STEP_HZ);
          pending.push({ at, enemy: g.enemy, wave });
        }
      }
      pending.sort((a, b) => a.at - b.at);
      return { ok: true };
    },
    step() {
      const events: SimEvent[] = [];
      if (state.status !== 'playing') return events;
      while (pending.length && pending[0].at <= stepCount) {
        const p = pending.shift()!;
        const e: Enemy = { id: nextEnemyId++, type: p.enemy, progress: 0, health: ENEMY_STATS[p.enemy].health };
        enemies.push(e);
        events.push({ type: 'enemySpawned', enemyId: e.id, enemy: e.type, wave: p.wave });
      }
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        e.progress += ENEMY_STATS[e.type].speed * STEP_SECONDS;
        if (e.progress >= path.length) {
          enemies.splice(i--, 1);
          const livesLost = Math.min(ENEMY_STATS[e.type].leakCost, state.lives);
          state.lives -= livesLost;
          events.push({ type: 'leak', enemyId: e.id, enemy: e.type, livesLost, lives: state.lives });
          if (state.lives <= 0) {
            state.status = 'lost';
            pending = [];
            events.push({ type: 'runLost' });
            break;
          }
        }
      }
      stepCount++;
      return events;
    },
    snapshot() {
      return {
        step: stepCount,
        time: stepCount * STEP_SECONDS,
        ...state,
        waveCount: map.waves.length,
        pads: map.pads.map((p, index) => ({ index, x: p.x, y: p.y, towerId: null })),
        enemies: enemies.map((e) => {
          const pt = path.pointAt(e.progress);
          const max = ENEMY_STATS[e.type].health;
          return { id: e.id, type: e.type, progress: e.progress, x: pt.x, y: pt.y, health: e.health, maxHealth: max };
        }),
      };
    },
  };
}
