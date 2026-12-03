// Wave scheduler: turns WaveData into spawns at step indices (internal to the Simulation).
import { STEP_HZ, type EnemyType, type SpawnGroup } from './index';
import type { Rng } from './rng';

/** Max extra steps of seeded jitter added to each spawn after a group's first. */
export const SPAWN_JITTER_STEPS = 2;

export interface PendingSpawn {
  at: number; // step index
  enemy: EnemyType;
  wave: number;
}

export interface DueSpawns {
  /** Waves whose waveStarted should be emitted this step. */
  started: number[];
  spawns: PendingSpawn[];
  /** Waves whose last spawn is among `spawns`. */
  finished: number[];
}

export class WaveScheduler {
  private pending: PendingSpawn[] = [];
  private announce: number[] = [];

  /**
   * Schedule a wave's groups from step `now`. Each spawn after a group's first is delayed by
   * 0..SPAWN_JITTER_STEPS seeded steps; a spawn of an enemy with groupSize > 1 is a cluster
   * `spacing` steps apart. Returns the number of enemies scheduled.
   */
  schedule(wave: number, groups: readonly SpawnGroup[], now: number, rng: Rng, groupSize: (e: EnemyType) => number, spacing: number): number {
    let total = 0;
    for (const g of groups) {
      for (let k = 0; k < g.count; k++) {
        const jitter = k === 0 ? 0 : Math.floor(rng.next() * (SPAWN_JITTER_STEPS + 1));
        const at = now + Math.round(((g.delay ?? 0) + k * g.interval) * STEP_HZ) + jitter;
        const size = groupSize(g.enemy);
        for (let j = 0; j < size; j++) this.pending.push({ at: at + j * spacing, enemy: g.enemy, wave });
        total += size;
      }
    }
    // Stable sort keeps same-step spawns in schedule order.
    this.pending.sort((a, b) => a.at - b.at);
    this.announce.push(wave);
    return total;
  }

  isSpawning(wave: number): boolean {
    return this.pending.some((p) => p.wave === wave);
  }

  /** Remove and return everything due at step `now`. */
  take(now: number): DueSpawns {
    const started = this.announce;
    this.announce = [];
    const spawns: PendingSpawn[] = [];
    while (this.pending.length && this.pending[0].at <= now) spawns.push(this.pending.shift()!);
    const finished: number[] = [];
    for (const s of spawns) if (!finished.includes(s.wave) && !this.isSpawning(s.wave)) finished.push(s.wave);
    return { started, spawns, finished };
  }

  clear() {
    this.pending = [];
    this.announce = [];
  }
}
