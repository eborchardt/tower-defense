// The Simulation seam: pure, DOM-free, deterministic (ADR 0003).
// Everything outside src/sim talks to the game only through this module.
import { Path, type Point } from './path';
import { Rng } from './rng';
import { SpatialGrid } from './grid';

export type { Point };

export const STEP_HZ = 60;
export const STEP_SECONDS = 1 / STEP_HZ;

/** Fast-forward speeds, in F cycle order. Speed N runs N fixed steps per frame (ADR 0003). */
export const SPEEDS = [1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];
export function nextSpeed(speed: Speed): Speed {
  return SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
}
export const STARTING_LIVES = 20;
export const STARTING_CREDITS = 100;
/** Credits paid when every enemy of a wave has been defeated or has leaked. */
export const WAVE_CLEAR_BONUS = 25;

export interface PadData {
  x: number;
  y: number;
}

export type EnemyType = 'grunt' | 'runner' | 'tank' | 'swarm' | 'flyer' | 'boss';

export interface EnemyStats {
  /** Path units per second. */
  speed: number;
  health: number;
  /** Flat damage absorbed per hit (a hit always deals at least 1). */
  armor: number;
  /** Flyers follow the path but some towers (Mortar) cannot hit them. */
  flying: boolean;
  /** Enemies spawned together per scripted spawn (Swarm > 1). */
  groupSize: number;
  /** Lives lost when this enemy leaks. */
  leakCost: number;
  /** Credits awarded on defeat. */
  bounty: number;
  /** Score awarded on defeat (never spent). */
  score: number;
}

export const ENEMY_STATS: Record<EnemyType, EnemyStats> = {
  grunt: { speed: 80, health: 10, armor: 0, flying: false, groupSize: 1, leakCost: 1, bounty: 5, score: 10 },
  runner: { speed: 150, health: 6, armor: 0, flying: false, groupSize: 1, leakCost: 1, bounty: 4, score: 10 },
  tank: { speed: 45, health: 40, armor: 2, flying: false, groupSize: 1, leakCost: 1, bounty: 12, score: 25 },
  swarm: { speed: 95, health: 3, armor: 0, flying: false, groupSize: 5, leakCost: 1, bounty: 1, score: 3 },
  flyer: { speed: 90, health: 8, armor: 0, flying: true, groupSize: 1, leakCost: 1, bounty: 6, score: 12 },
  boss: { speed: 35, health: 300, armor: 3, flying: false, groupSize: 1, leakCost: 5, bounty: 100, score: 250 },
};

/** Steps between members of one group spawn (keeps a Swarm visibly clustered, not stacked). */
export const SWARM_SPACING_STEPS = 4;

export type TowerType = 'pulse';
export type TargetingMode = 'first' | 'last' | 'strongest' | 'closest';
/** Cycle order for T. */
export const TARGETING_MODES: readonly TargetingMode[] = ['first', 'last', 'strongest', 'closest'];
/** Share of total spent on a tower returned when selling. */
export const SELL_REFUND = 0.7;

export interface TowerStats {
  cost: number;
  /** Map units. */
  range: number;
  damage: number;
  /** Shots per second. */
  fireRate: number;
}

export const TOWER_STATS: Record<TowerType, TowerStats> = {
  pulse: { cost: 50, range: 120, damage: 4, fireRate: 2 },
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

/** Stars for a won run with the given lives left: 3 at 18-20, 2 at 10-17, 1 at 1-9. */
export function starsFor(lives: number): number {
  return lives >= 18 ? 3 : lives >= 10 ? 2 : lives >= 1 ? 1 : 0;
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

export interface TowerSnapshot {
  id: number;
  type: TowerType;
  padIndex: number;
  x: number;
  y: number;
  tier: number;
  targeting: TargetingMode;
  range: number;
  /** Credits returned if sold now. */
  sellValue: number;
}

export interface Snapshot {
  step: number;
  time: number;
  credits: number;
  lives: number;
  score: number;
  wave: number;
  status: RunStatus;
  /** Stars earned; 0 until the run is won. */
  stars: number;
  /** Total waves on this map (for "wave X/N"). */
  waveCount: number;
  pads: PadSnapshot[];
  enemies: EnemySnapshot[];
  towers: TowerSnapshot[];
}

/** Events emitted by a step; discriminated on `type`. */
export type SimEvent =
  | { type: 'enemySpawned'; enemyId: number; enemy: EnemyType; wave: number }
  | { type: 'leak'; enemyId: number; enemy: EnemyType; livesLost: number; lives: number }
  | { type: 'runLost' }
  | { type: 'runWon'; lives: number; stars: number }
  | { type: 'waveCleared'; wave: number; credits: number }
  | { type: 'shot'; towerId: number; tower: TowerType; enemyId: number; damage: number; from: Point; to: Point }
  | { type: 'defeat'; enemyId: number; enemy: EnemyType; credits: number; score: number; x: number; y: number };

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
  /** Build a tower on an empty pad for its cost in credits. */
  build(padIndex: number, tower: TowerType): CommandResult;
  setTargeting(towerId: number, mode: TargetingMode): CommandResult;
  /** Advance to the next mode in TARGETING_MODES (T). */
  cycleTargeting(towerId: number): CommandResult;
  /** Sell for SELL_REFUND of total spent (floored); frees the pad. Works mid-wave. */
  sell(towerId: number): CommandResult;
}

interface Tower {
  id: number;
  type: TowerType;
  padIndex: number;
  x: number;
  y: number;
  tier: number;
  targeting: TargetingMode;
  /** Total credits spent on this tower (build + upgrades). */
  spent: number;
  /** Step index at which it may fire next. */
  readyAt: number;
}

interface Located {
  enemy: Enemy;
  x: number;
  y: number;
}

interface Enemy {
  id: number;
  wave: number;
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
  const towers: Tower[] = [];
  const padTower: Array<number | null> = map.pads.map(() => null);
  let nextTowerId = 1;
  const grid = new SpatialGrid<Located>();
  let pending: PendingSpawn[] = [];
  /** Enemies of each wave not yet defeated or leaked (pending + on path), keyed by wave. */
  const remaining = new Map<number, number>();

  function enemyGone(e: Enemy, events: SimEvent[]) {
    const left = remaining.get(e.wave)! - 1;
    remaining.set(e.wave, left);
    if (left > 0 || state.status !== 'playing') return;
    remaining.delete(e.wave);
    state.credits += WAVE_CLEAR_BONUS;
    events.push({ type: 'waveCleared', wave: e.wave, credits: WAVE_CLEAR_BONUS });
    if (state.wave === map.waves.length && remaining.size === 0) {
      state.status = 'won';
      state.stars = starsFor(state.lives);
      events.push({ type: 'runWon', lives: state.lives, stars: state.stars });
    }
  }
  const state = {
    credits: STARTING_CREDITS,
    lives: STARTING_LIVES,
    score: 0,
    wave: 0,
    status: 'playing' as RunStatus,
    stars: 0,
  };

  /** Does candidate c beat current target b under tower t's targeting mode? */
  function better(t: Tower, c: Located, b: Located): boolean {
    const first = c.enemy.progress > b.enemy.progress;
    switch (t.targeting) {
      case 'first': return first;
      case 'last': return c.enemy.progress < b.enemy.progress;
      case 'strongest':
        return c.enemy.health !== b.enemy.health ? c.enemy.health > b.enemy.health : first;
      case 'closest': {
        const dc = Math.hypot(c.x - t.x, c.y - t.y), db = Math.hypot(b.x - t.x, b.y - t.y);
        return dc !== db ? dc < db : first;
      }
    }
  }

  function findTower(id: number): Tower | undefined {
    return towers.find((t) => t.id === id);
  }

  function fireTowers(events: SimEvent[]) {
    if (!towers.length || !enemies.length) return;
    grid.clear();
    for (const enemy of enemies) {
      const pt = path.pointAt(enemy.progress);
      grid.insert({ enemy, x: pt.x, y: pt.y });
    }
    for (const t of towers) {
      if (stepCount < t.readyAt) continue;
      const stats = TOWER_STATS[t.type];
      let target: Located | undefined;
      for (const c of grid.query(t.x, t.y, stats.range)) {
        if (c.enemy.health <= 0) continue;
        if (!target || better(t, c, target)) target = c;
      }
      if (!target) continue;
      t.readyAt = stepCount + Math.round(STEP_HZ / stats.fireRate);
      const e = target.enemy;
      const damage = Math.max(1, stats.damage - ENEMY_STATS[e.type].armor);
      e.health -= damage;
      events.push({
        type: 'shot', towerId: t.id, tower: t.type, enemyId: e.id, damage,
        from: { x: t.x, y: t.y }, to: { x: target.x, y: target.y },
      });
      if (e.health <= 0) {
        const es = ENEMY_STATS[e.type];
        enemies.splice(enemies.indexOf(e), 1);
        state.credits += es.bounty;
        state.score += es.score;
        events.push({ type: 'defeat', enemyId: e.id, enemy: e.type, credits: es.bounty, score: es.score, x: target.x, y: target.y });
        enemyGone(e, events);
      }
    }
  }

  return {
    map,
    pathLength: path.length,
    pointAt: (progress) => path.pointAt(progress),
    startWave() {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
      if (state.wave >= map.waves.length) return { ok: false, reason: 'no-more-waves' };
      if (pending.some((p) => p.wave === state.wave)) return { ok: false, reason: 'still-spawning' };
      // Early call: 1 credit per enemy still on the path (0 on a normal start).
      state.credits += enemies.length;
      const wave = ++state.wave;
      for (const g of map.waves[wave - 1].groups) {
        for (let k = 0; k < g.count; k++) {
          const at = stepCount + Math.round(((g.delay ?? 0) + k * g.interval) * STEP_HZ);
          // A Swarm spawn is a tight cluster: groupSize enemies a few steps apart.
          const size = ENEMY_STATS[g.enemy].groupSize;
          for (let j = 0; j < size; j++) pending.push({ at: at + j * SWARM_SPACING_STEPS, enemy: g.enemy, wave });
          remaining.set(wave, (remaining.get(wave) ?? 0) + size);
        }
      }
      pending.sort((a, b) => a.at - b.at);
      return { ok: true };
    },
    build(padIndex, type) {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
      const pad = map.pads[padIndex];
      if (!pad) return { ok: false, reason: 'no-such-pad' };
      if (padTower[padIndex] !== null) return { ok: false, reason: 'pad-occupied' };
      const stats = TOWER_STATS[type];
      if (state.credits < stats.cost) return { ok: false, reason: 'not-enough-credits' };
      state.credits -= stats.cost;
      const t: Tower = { id: nextTowerId++, type, padIndex, x: pad.x, y: pad.y, tier: 1, targeting: 'first', spent: stats.cost, readyAt: stepCount };
      towers.push(t);
      padTower[padIndex] = t.id;
      return { ok: true };
    },
    setTargeting(towerId, mode) {
      const t = findTower(towerId);
      if (!t) return { ok: false, reason: 'no-such-tower' };
      t.targeting = mode;
      return { ok: true };
    },
    cycleTargeting(towerId) {
      const t = findTower(towerId);
      if (!t) return { ok: false, reason: 'no-such-tower' };
      t.targeting = TARGETING_MODES[(TARGETING_MODES.indexOf(t.targeting) + 1) % TARGETING_MODES.length];
      return { ok: true };
    },
    sell(towerId) {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
      const t = findTower(towerId);
      if (!t) return { ok: false, reason: 'no-such-tower' };
      towers.splice(towers.indexOf(t), 1);
      padTower[t.padIndex] = null;
      state.credits += Math.floor(t.spent * SELL_REFUND);
      return { ok: true };
    },
    step() {
      const events: SimEvent[] = [];
      if (state.status !== 'playing') return events;
      while (pending.length && pending[0].at <= stepCount) {
        const p = pending.shift()!;
        const e: Enemy = { id: nextEnemyId++, wave: p.wave, type: p.enemy, progress: 0, health: ENEMY_STATS[p.enemy].health };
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
          enemyGone(e, events);
        }
      }
      if (state.status === 'playing') fireTowers(events);
      stepCount++;
      return events;
    },
    snapshot() {
      return {
        step: stepCount,
        time: stepCount * STEP_SECONDS,
        ...state,
        waveCount: map.waves.length,
        pads: map.pads.map((p, index) => ({ index, x: p.x, y: p.y, towerId: padTower[index] })),
        towers: towers.map((t) => ({
          id: t.id, type: t.type, padIndex: t.padIndex, x: t.x, y: t.y,
          tier: t.tier, targeting: t.targeting, range: TOWER_STATS[t.type].range,
          sellValue: Math.floor(t.spent * SELL_REFUND),
        })),
        enemies: enemies.map((e) => {
          const pt = path.pointAt(e.progress);
          const max = ENEMY_STATS[e.type].health;
          return { id: e.id, type: e.type, progress: e.progress, x: pt.x, y: pt.y, health: e.health, maxHealth: max };
        }),
      };
    },
  };
}
