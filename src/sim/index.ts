// The Simulation seam: pure, DOM-free, deterministic (ADR 0003).
// Everything outside src/sim talks to the game only through this module.
import { Path, type Point } from './path';
import { Rng } from './rng';
import { SpatialGrid } from './grid';
import { WaveScheduler } from './waves';
import { better } from './targeting';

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
export const WAVE_CLEAR_BONUS = 30;

export interface PadData {
  x: number;
  y: number;
}

export type EnemyType = 'grunt' | 'runner' | 'tank' | 'swarm' | 'flyer' | 'boss' | 'jammer';

/** Kinds of disrupting ability; both share the EnemyAbility shape. */
export type AbilityKind = 'pulse' | 'stomp';

/**
 * A periodic ability that disrupts towers (Jammer pulse, Boss stomp). Counted in fixed steps from
 * the enemy's spawn: it hits every `period` seconds, with a warning `warning` seconds before.
 */
export interface EnemyAbility {
  kind: AbilityKind;
  period: number;
  warning: number;
  /** Towers whose centre is within this many map units are disrupted. */
  radius: number;
  /** Seconds of disruption; overlapping hits take the larger remaining time, never stack. */
  duration: number;
}

export interface EnemyStats {
  /** Path units per second. */
  speed: number;
  health: number;
  /** Flat damage absorbed per hit (a hit always deals at least 1). */
  armor: number;
  /** Gains 1 armor at each of ARMOR_WAVES (Wave scaling). */
  armored: boolean;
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
  /** Disrupts nearby towers periodically. */
  ability?: EnemyAbility;
}

export const ENEMY_STATS: Record<EnemyType, EnemyStats> = {
  grunt: { speed: 80, health: 13, armor: 0, armored: false, flying: false, groupSize: 1, leakCost: 1, bounty: 5, score: 10 },
  runner: { speed: 150, health: 8, armor: 0, armored: false, flying: false, groupSize: 1, leakCost: 1, bounty: 4, score: 10 },
  tank: { speed: 45, health: 55, armor: 2, armored: true, flying: false, groupSize: 1, leakCost: 1, bounty: 12, score: 25 },
  swarm: { speed: 95, health: 3, armor: 0, armored: false, flying: false, groupSize: 5, leakCost: 1, bounty: 1, score: 3 },
  flyer: { speed: 90, health: 11, armor: 0, armored: false, flying: true, groupSize: 1, leakCost: 1, bounty: 6, score: 12 },
  boss: { speed: 35, health: 420, armor: 3, armored: true, flying: false, groupSize: 1, leakCost: 5, bounty: 100, score: 250,
    ability: { kind: 'stomp', period: 6, warning: 0.5, radius: 130, duration: 3 } },
  jammer: { speed: 60, health: 40, armor: 0, armored: false, flying: false, groupSize: 1, leakCost: 1, bounty: 10, score: 20,
    ability: { kind: 'pulse', period: 4, warning: 0.5, radius: 90, duration: 2.5 } },
};

/** One hand-written line per enemy type, shown in the Tower guide. */
export const ENEMY_DESCRIPTIONS: Record<EnemyType, string> = {
  grunt: 'The basic enemy: average speed and health.',
  runner: 'Fast and fragile; slips past slow towers.',
  tank: 'Slow and tough; armor shrugs off small hits.',
  swarm: 'Comes in groups of weak enemies; splash and chains shine.',
  flyer: 'Flies over the path; Mortar cannot hit it.',
  boss: 'Huge health and armor; costs extra lives if it leaks.',
  jammer: 'Sends out pulses that stop nearby towers attacking for a while.',
};

/** Base health growth per wave, compounding; a map's waveScalingRate multiplies it. */
export const WAVE_HEALTH_GROWTH = 0.09;
/** Waves at which Tanks and Bosses gain 1 armor each. */
export const ARMOR_WAVES: readonly number[] = [8, 15];

/**
 * Wave scaling: an enemy's health and armor in a given wave of a map. Pure (no randomness),
 * so seeded runs stay reproducible. Bounty, score, speed and leak cost never scale.
 */
export function scaledEnemy(map: Pick<MapData, 'waveScalingRate'>, wave: number, type: EnemyType): Pick<EnemyStats, 'health' | 'armor'> {
  const base = ENEMY_STATS[type];
  const growth = 1 + WAVE_HEALTH_GROWTH * (map.waveScalingRate ?? 1);
  const health = Math.round(base.health * growth ** (wave - 1));
  const armor = base.armor + (base.armored ? ARMOR_WAVES.filter((w) => wave >= w).length : 0);
  return { health, armor };
}

/** Steps between members of one group spawn (keeps a Swarm visibly clustered, not stacked). */
export const SWARM_SPACING_STEPS = 4;

export type TowerType = 'pulse' | 'arc' | 'frost' | 'mortar' | 'lance';
/** Build order; keys 1-5 pick these. */
export const TOWER_TYPES: readonly TowerType[] = ['pulse', 'arc', 'frost', 'mortar', 'lance'];
export type TargetingMode = 'first' | 'last' | 'strongest' | 'closest';
/** Cycle order for T. */
export const TARGETING_MODES: readonly TargetingMode[] = ['first', 'last', 'strongest', 'closest'];
/** Share of total spent on a tower returned when selling. */
export const SELL_REFUND = 0.7;
/** Floored refund; the epsilon keeps e.g. 170 * 0.7 at 119, not 118.99... */
function sellValue(spent: number): number {
  return Math.floor(spent * SELL_REFUND + 1e-9);
}

export interface TowerStats {
  cost: number;
  /** Map units. */
  range: number;
  damage: number;
  /** Shots per second. */
  fireRate: number;
  /** Arc: a bolt jumps to up to `count` targets, each within `hop` of the last. */
  chain?: { count: number; hop: number };
  /** Frost: each pulse hits every enemy in range instead of one target. */
  area?: boolean;
  /** Frost: hit enemies move at speed*factor for `seconds`. */
  slow?: { factor: number; seconds: number };
  /** Mortar: damage also lands on ground enemies within this radius of the target. */
  splash?: number;
  /** Mortar: cannot target or splash Flyers. */
  groundOnly?: boolean;
  /** Lance: hits ignore armor. */
  armorPiercing?: boolean;
}

export const TOWER_STATS: Record<TowerType, TowerStats> = {
  pulse: { cost: 50, range: 120, damage: 4, fireRate: 2 },
  arc: { cost: 70, range: 110, damage: 3, fireRate: 1, chain: { count: 3, hop: 80 } },
  frost: { cost: 60, range: 100, damage: 1, fireRate: 1, area: true, slow: { factor: 0.5, seconds: 1.5 } },
  mortar: { cost: 80, range: 170, damage: 6, fireRate: 0.5, splash: 50, groundOnly: true },
  lance: { cost: 100, range: 260, damage: 30, fireRate: 0.4, armorPiercing: true },
};

/** One hand-written line per tower type, shown in the Tower guide and build menu tooltips. */
export const TOWER_DESCRIPTIONS: Record<TowerType, string> = {
  pulse: 'Cheap all-rounder that fires steady single shots.',
  arc: 'Lightning that chains between nearby enemies; good against groups.',
  frost: 'Hits every enemy in range and slows them down.',
  mortar: 'Long-range shells that splash ground enemies.',
  lance: 'Very long range, heavy hits that ignore armor.',
};

/** Highest tier; reaching it requires choosing a specialization. */
export const MAX_TIER = 3;

export type Specialization =
  | 'rapid' | 'heavy'          // pulse
  | 'storm' | 'overload'       // arc
  | 'glacier' | 'shatter'      // frost
  | 'barrage' | 'siege'        // mortar
  | 'rail' | 'sunder';         // lance

export interface SpecializationData {
  id: Specialization;
  name: string;
  description: string;
  /** Overrides applied on top of the tier 3 stats. Never sets groundOnly. */
  stats: Partial<Omit<TowerStats, 'cost' | 'groundOnly'>>;
}

export interface TierData {
  /** Credits to upgrade into this tier. */
  cost: number;
  /** Overrides applied on top of the previous tier. */
  stats: Partial<Omit<TowerStats, 'cost' | 'groundOnly'>>;
}

/** Tiers 2 and 3 per tower type (tier 1 is TOWER_STATS). */
export const TOWER_TIERS: Record<TowerType, [TierData, TierData]> = {
  pulse: [
    { cost: 40, stats: { damage: 6, range: 130 } },
    { cost: 80, stats: { damage: 9, range: 140, fireRate: 2.5 } },
  ],
  arc: [
    { cost: 60, stats: { damage: 4, chain: { count: 4, hop: 85 } } },
    { cost: 110, stats: { damage: 6, range: 120, chain: { count: 5, hop: 90 } } },
  ],
  frost: [
    { cost: 50, stats: { damage: 2, range: 110, slow: { factor: 0.45, seconds: 1.75 } } },
    { cost: 90, stats: { damage: 3, range: 120, slow: { factor: 0.4, seconds: 2 } } },
  ],
  mortar: [
    { cost: 70, stats: { damage: 9, splash: 55 } },
    { cost: 130, stats: { damage: 14, range: 185, splash: 60 } },
  ],
  lance: [
    { cost: 90, stats: { damage: 45, range: 280 } },
    { cost: 160, stats: { damage: 65, range: 300, fireRate: 0.5 } },
  ],
};

/** The 2 tier 3 specializations per tower type, in tower menu order. */
export const SPECIALIZATIONS: Record<TowerType, [SpecializationData, SpecializationData]> = {
  pulse: [
    { id: 'rapid', name: 'Rapid', description: 'Fires twice as fast', stats: { fireRate: 5, damage: 7 } },
    { id: 'heavy', name: 'Heavy', description: 'Big slow hits', stats: { damage: 22, fireRate: 1.5 } },
  ],
  arc: [
    { id: 'storm', name: 'Storm', description: 'Chains to more targets', stats: { chain: { count: 8, hop: 100 } } },
    { id: 'overload', name: 'Overload', description: 'Harder, shorter chains', stats: { damage: 12, chain: { count: 3, hop: 90 } } },
  ],
  frost: [
    { id: 'glacier', name: 'Glacier', description: 'Deeper, longer slow', stats: { slow: { factor: 0.25, seconds: 3 } } },
    { id: 'shatter', name: 'Shatter', description: 'Pierces armor', stats: { damage: 6, armorPiercing: true } },
  ],
  mortar: [
    { id: 'barrage', name: 'Barrage', description: 'Fires twice as fast with harder shells', stats: { fireRate: 1, damage: 12 } },
    { id: 'siege', name: 'Siege', description: 'Huge blast radius', stats: { damage: 20, splash: 90 } },
  ],
  lance: [
    { id: 'rail', name: 'Rail', description: 'Extreme range and damage', stats: { damage: 120, range: 380, fireRate: 0.35 } },
    { id: 'sunder', name: 'Sunder', description: 'Fast armor-piercing bolts', stats: { damage: 28, fireRate: 1.2 } },
  ],
};

/** Effective stats for a tower type at a tier and (tier 3) specialization. */
export function towerStats(type: TowerType, tier: number, specialization: Specialization | null = null): TowerStats {
  let stats: TowerStats = { ...TOWER_STATS[type] };
  for (let i = 0; i < tier - 1; i++) stats = { ...stats, ...TOWER_TIERS[type][i].stats };
  const spec = SPECIALIZATIONS[type].find((s) => s.id === specialization);
  if (spec) stats = { ...stats, ...spec.stats };
  return stats;
}

/** Credits to upgrade from `tier` to tier+1, or null at MAX_TIER. */
export function upgradeCost(type: TowerType, tier: number): number | null {
  return tier >= MAX_TIER ? null : TOWER_TIERS[type][tier - 1].cost;
}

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
  /** Wave scaling rate: multiplies WAVE_HEALTH_GROWTH (default 1, so a new map scales too). */
  waveScalingRate?: number;
  /** Overrides STARTING_CREDITS (tests, custom maps). */
  startingCredits?: number;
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
  /** Under a Frost slow this step. */
  slowed: boolean;
}

export interface TowerSnapshot {
  id: number;
  type: TowerType;
  padIndex: number;
  x: number;
  y: number;
  tier: number;
  specialization: Specialization | null;
  targeting: TargetingMode;
  range: number;
  /** Credits for the next upgrade; null at MAX_TIER. */
  upgradeCost: number | null;
  /** Credits returned if sold now. */
  sellValue: number;
  /** Seconds left until it may attack again; 0 when not disrupted. */
  disruptedSecondsLeft: number;
  /** Length in seconds of the disruption in progress (for a countdown ring); 0 when not disrupted. */
  disruptedSecondsTotal: number;
}

/** What happened to one wave's enemies, reported when the wave is cleared. */
export interface WaveStats {
  /** Enemies the wave spawned. */
  enemies: number;
  defeats: number;
  leaks: number;
  livesLost: number;
  /** Damage dealt to this wave's enemies. */
  damage: number;
  /** Credits from defeats. */
  bounty: number;
  score: number;
  /** Total credits the wave earned: bounty plus the clear bonus. */
  credits: number;
  /** Sum over towers of seconds disrupted by this wave's enemies (as applied at each pulse). */
  towerSecondsDisrupted: number;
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
  /** True when startWave would be accepted right now. */
  canStartWave: boolean;
  pads: PadSnapshot[];
  enemies: EnemySnapshot[];
  towers: TowerSnapshot[];
}

/** Events emitted by a step; discriminated on `type`. */
export type SimEvent =
  /** First step of a wave after startWave (before its first spawn). */
  | { type: 'waveStarted'; wave: number }
  /** The wave's last scheduled enemy spawned this step; the next wave may be started. */
  | { type: 'waveFinishedSpawning'; wave: number }
  | { type: 'enemySpawned'; enemyId: number; enemy: EnemyType; wave: number }
  | { type: 'leak'; enemyId: number; enemy: EnemyType; livesLost: number; lives: number }
  | { type: 'runLost' }
  | { type: 'runWon'; lives: number; stars: number }
  | { type: 'waveCleared'; wave: number; credits: number; stats: WaveStats }
  /** One hit. An Arc bolt emits one per chained target (`from` = previous link); Mortar one per splashed enemy. */
  | { type: 'shot'; towerId: number; tower: TowerType; enemyId: number; damage: number; from: Point; to: Point }
  | { type: 'blast'; towerId: number; tower: TowerType; x: number; y: number; radius: number }
  /** An ability's warning starts; it hits `warning` seconds later at the enemy's position then. */
  | ({ type: 'disruptWarning'; seconds: number } & AbilityUse)
  /** An ability hit; `towerIds` are the towers it disrupted. */
  | ({ type: 'disrupt'; towerIds: number[] } & AbilityUse)
  | { type: 'defeat'; enemyId: number; enemy: EnemyType; credits: number; score: number; x: number; y: number };

/** Who used an ability, which one, and where it is centred. */
export interface AbilityUse { enemyId: number; enemy: EnemyType; ability: AbilityKind; x: number; y: number; radius: number }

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
  /**
   * Upgrade one tier (U). Going to tier 3 requires a specialization of this tower type;
   * it is permanent. Reasons: run-over, no-such-tower, max-tier, specialization-locked,
   * specialization-required, no-such-specialization, not-enough-credits.
   */
  upgrade(towerId: number, specialization?: Specialization): CommandResult;
}

interface Tower {
  id: number;
  type: TowerType;
  padIndex: number;
  x: number;
  y: number;
  tier: number;
  specialization: Specialization | null;
  /** Cached towerStats(type, tier, specialization). */
  stats: TowerStats;
  targeting: TargetingMode;
  /** Total credits spent on this tower (build + upgrades). */
  spent: number;
  /** Step index at which it may fire next. */
  readyAt: number;
  /** Steps left disrupted; it does not acquire targets or fire while above 0. */
  disrupted: number;
  /** Steps of the disruption in progress. */
  disruptedTotal: number;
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
  /** Scaled for the enemy's wave. */
  maxHealth: number;
  armor: number;
  /** Step index until which the Frost slow applies. */
  slowUntil: number;
  slowFactor: number;
  /** Steps since spawn (drives ability timing). */
  age: number;
}


export function createRun(map: MapData, seed: number): Run {
  const path = new Path(map.path);
  const rng = new Rng(seed);
  let stepCount = 0;
  let nextEnemyId = 1;
  const enemies: Enemy[] = [];
  const towers: Tower[] = [];
  const padTower: Array<number | null> = map.pads.map(() => null);
  let nextTowerId = 1;
  const grid = new SpatialGrid<Located>();
  const scheduler = new WaveScheduler();
  /** Enemies of each wave not yet defeated or leaked (pending + on path), keyed by wave. */
  const remaining = new Map<number, number>();
  /** Running stats per wave, kept until the wave is cleared. */
  const waveStats = new Map<number, WaveStats>();
  const statsFor = (wave: number) => waveStats.get(wave)!;

  function enemyGone(e: Enemy, events: SimEvent[]) {
    const left = remaining.get(e.wave)! - 1;
    remaining.set(e.wave, left);
    if (left > 0 || state.status !== 'playing') return;
    remaining.delete(e.wave);
    state.credits += WAVE_CLEAR_BONUS;
    const stats = statsFor(e.wave);
    waveStats.delete(e.wave);
    stats.credits = stats.bounty + WAVE_CLEAR_BONUS;
    events.push({ type: 'waveCleared', wave: e.wave, credits: WAVE_CLEAR_BONUS, stats });
    if (state.wave === map.waves.length && remaining.size === 0) {
      state.status = 'won';
      state.stars = starsFor(state.lives);
      events.push({ type: 'runWon', lives: state.lives, stars: state.stars });
    }
  }
  const state = {
    credits: map.startingCredits ?? STARTING_CREDITS,
    lives: STARTING_LIVES,
    score: 0,
    wave: 0,
    status: 'playing' as RunStatus,
    stars: 0,
  };

  /** Why startWave would be rejected right now, or null if it would be accepted. */
  function startBlocked(): string | null {
    if (state.status !== 'playing') return 'run-over';
    if (state.wave >= map.waves.length) return 'no-more-waves';
    if (scheduler.isSpawning(state.wave)) return 'still-spawning';
    return null;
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
      if (t.disrupted > 0 || stepCount < t.readyAt) continue;
      const stats = t.stats;
      const canHit = (c: Located) => c.enemy.health > 0 && !(stats.groundOnly && ENEMY_STATS[c.enemy.type].flying);
      let target: Located | undefined;
      const inRange: Located[] = [];
      for (const c of grid.query(t.x, t.y, stats.range)) {
        if (!canHit(c)) continue;
        inRange.push(c);
        if (!target || better(t.targeting, t.x, t.y, { ...c, ...c.enemy }, { ...target, ...target.enemy })) target = c;
      }
      if (!target) continue;
      t.readyAt = stepCount + Math.round(STEP_HZ / stats.fireRate);
      const from = { x: t.x, y: t.y };
      if (stats.area) {
        events.push({ type: 'blast', towerId: t.id, tower: t.type, x: t.x, y: t.y, radius: stats.range });
        for (const c of inRange) hit(t, c, from, events);
      } else if (stats.chain) {
        const hitIds = new Set<number>();
        let link: Located | undefined = target;
        let prev = from;
        while (link && hitIds.size < stats.chain.count) {
          hitIds.add(link.enemy.id);
          hit(t, link, prev, events);
          prev = { x: link.x, y: link.y };
          let next: Located | undefined;
          let best = Infinity;
          for (const c of grid.query(link.x, link.y, stats.chain.hop)) {
            if (hitIds.has(c.enemy.id) || !canHit(c)) continue;
            const d = Math.hypot(c.x - link.x, c.y - link.y);
            if (d < best || (d === best && next && c.enemy.id < next.enemy.id)) { best = d; next = c; }
          }
          link = next;
        }
      } else if (stats.splash) {
        const at = { x: target.x, y: target.y };
        events.push({ type: 'blast', towerId: t.id, tower: t.type, x: at.x, y: at.y, radius: stats.splash });
        for (const c of grid.query(at.x, at.y, stats.splash)) if (canHit(c)) hit(t, c, from, events);
      } else {
        hit(t, target, from, events);
      }
    }
  }

  /** Ages every enemy one step and fires any ability warnings and hits due this step. */
  function useAbilities(events: SimEvent[]) {
    for (const e of enemies) {
      const ability = ENEMY_STATS[e.type].ability;
      const age = e.age++;
      if (!ability || age === 0) continue;
      const period = Math.round(ability.period * STEP_HZ);
      const phase = age % period;
      const use = (): AbilityUse => {
        const pt = path.pointAt(e.progress);
        return { enemyId: e.id, enemy: e.type, ability: ability.kind, x: pt.x, y: pt.y, radius: ability.radius };
      };
      if (phase === period - Math.round(ability.warning * STEP_HZ)) {
        events.push({ type: 'disruptWarning', ...use(), seconds: ability.warning });
      }
      if (phase !== 0) continue;
      const at = use();
      const duration = Math.round(ability.duration * STEP_HZ);
      const towerIds: number[] = [];
      for (const t of towers) {
        if (Math.hypot(t.x - at.x, t.y - at.y) > ability.radius) continue;
        towerIds.push(t.id);
        if (duration > t.disrupted) {
          statsFor(e.wave).towerSecondsDisrupted += (duration - t.disrupted) * STEP_SECONDS;
          t.disrupted = duration;
          t.disruptedTotal = duration;
        }
      }
      events.push({ type: 'disrupt', ...at, towerIds });
    }
  }

  function hit(t: Tower, target: Located, from: Point, events: SimEvent[]) {
    const stats = t.stats;
    const e = target.enemy;
    if (e.health <= 0) return;
    const armor = stats.armorPiercing ? 0 : e.armor;
    const damage = Math.max(1, stats.damage - armor);
    e.health -= damage;
    statsFor(e.wave).damage += damage;
    if (stats.slow) {
      e.slowUntil = stepCount + Math.round(stats.slow.seconds * STEP_HZ);
      e.slowFactor = stats.slow.factor;
    }
    events.push({ type: 'shot', towerId: t.id, tower: t.type, enemyId: e.id, damage, from, to: { x: target.x, y: target.y } });
    if (e.health <= 0) {
      const es = ENEMY_STATS[e.type];
      enemies.splice(enemies.indexOf(e), 1);
      state.credits += es.bounty;
      state.score += es.score;
      const ws = statsFor(e.wave);
      ws.defeats++;
      ws.bounty += es.bounty;
      ws.score += es.score;
      events.push({ type: 'defeat', enemyId: e.id, enemy: e.type, credits: es.bounty, score: es.score, x: target.x, y: target.y });
      enemyGone(e, events);
    }
  }

  return {
    map,
    pathLength: path.length,
    pointAt: (progress) => path.pointAt(progress),
    startWave() {
      const blocked = startBlocked();
      if (blocked) return { ok: false, reason: blocked };
      // Early call: 1 credit per enemy still on the path (0 on a normal start).
      state.credits += enemies.length;
      const wave = ++state.wave;
      const count = scheduler.schedule(wave, map.waves[wave - 1].groups, stepCount, rng, (e) => ENEMY_STATS[e].groupSize, SWARM_SPACING_STEPS);
      remaining.set(wave, (remaining.get(wave) ?? 0) + count);
      waveStats.set(wave, { enemies: count, defeats: 0, leaks: 0, livesLost: 0, damage: 0, bounty: 0, score: 0, credits: 0, towerSecondsDisrupted: 0 });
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
      const t: Tower = { id: nextTowerId++, type, padIndex, x: pad.x, y: pad.y, tier: 1, specialization: null, stats: towerStats(type, 1), targeting: 'first', spent: stats.cost, readyAt: stepCount, disrupted: 0, disruptedTotal: 0 };
      towers.push(t);
      padTower[padIndex] = t.id;
      return { ok: true };
    },
    setTargeting(towerId, mode) {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
      const t = findTower(towerId);
      if (!t) return { ok: false, reason: 'no-such-tower' };
      t.targeting = mode;
      return { ok: true };
    },
    cycleTargeting(towerId) {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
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
      state.credits += sellValue(t.spent);
      return { ok: true };
    },
    upgrade(towerId, specialization) {
      if (state.status !== 'playing') return { ok: false, reason: 'run-over' };
      const t = findTower(towerId);
      if (!t) return { ok: false, reason: 'no-such-tower' };
      if (t.tier >= MAX_TIER) {
        const changing = specialization !== undefined && specialization !== t.specialization;
        return { ok: false, reason: changing ? 'specialization-locked' : 'max-tier' };
      }
      const next = t.tier + 1;
      let spec: Specialization | null = null;
      if (next === MAX_TIER) {
        if (specialization === undefined) return { ok: false, reason: 'specialization-required' };
        if (!SPECIALIZATIONS[t.type].some((s) => s.id === specialization)) return { ok: false, reason: 'no-such-specialization' };
        spec = specialization;
      }
      const cost = upgradeCost(t.type, t.tier)!;
      if (state.credits < cost) return { ok: false, reason: 'not-enough-credits' };
      state.credits -= cost;
      t.spent += cost;
      t.tier = next;
      t.specialization = spec;
      t.stats = towerStats(t.type, next, spec);
      return { ok: true };
    },
    step() {
      const events: SimEvent[] = [];
      if (state.status !== 'playing') return events;
      const due = scheduler.take(stepCount);
      for (const wave of due.started) events.push({ type: 'waveStarted', wave });
      for (const p of due.spawns) {
        const scaled = scaledEnemy(map, p.wave, p.enemy);
        const e: Enemy = { id: nextEnemyId++, wave: p.wave, type: p.enemy, progress: 0, health: scaled.health, maxHealth: scaled.health, armor: scaled.armor, slowUntil: 0, slowFactor: 1, age: 0 };
        enemies.push(e);
        events.push({ type: 'enemySpawned', enemyId: e.id, enemy: e.type, wave: p.wave });
      }
      for (const wave of due.finished) events.push({ type: 'waveFinishedSpawning', wave });
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        e.progress += ENEMY_STATS[e.type].speed * (stepCount < e.slowUntil ? e.slowFactor : 1) * STEP_SECONDS;
        if (e.progress >= path.length) {
          enemies.splice(i--, 1);
          const livesLost = Math.min(ENEMY_STATS[e.type].leakCost, state.lives);
          state.lives -= livesLost;
          const ws = statsFor(e.wave);
          ws.leaks++;
          ws.livesLost += livesLost;
          events.push({ type: 'leak', enemyId: e.id, enemy: e.type, livesLost, lives: state.lives });
          if (state.lives <= 0) {
            state.status = 'lost';
            scheduler.clear();
            events.push({ type: 'runLost' });
            break;
          }
          enemyGone(e, events);
        }
      }
      if (state.status === 'playing') {
        useAbilities(events);
        fireTowers(events);
      }
      for (const t of towers) if (t.disrupted > 0 && --t.disrupted === 0) t.disruptedTotal = 0;
      stepCount++;
      return events;
    },
    snapshot() {
      return {
        step: stepCount,
        time: stepCount * STEP_SECONDS,
        ...state,
        waveCount: map.waves.length,
        canStartWave: startBlocked() === null,
        pads: map.pads.map((p, index) => ({ index, x: p.x, y: p.y, towerId: padTower[index] })),
        towers: towers.map((t) => ({
          id: t.id, type: t.type, padIndex: t.padIndex, x: t.x, y: t.y,
          tier: t.tier, specialization: t.specialization, targeting: t.targeting, range: t.stats.range,
          upgradeCost: upgradeCost(t.type, t.tier),
          sellValue: sellValue(t.spent),
          disruptedSecondsLeft: t.disrupted * STEP_SECONDS,
          disruptedSecondsTotal: t.disruptedTotal * STEP_SECONDS,
        })),
        enemies: enemies.map((e) => {
          const pt = path.pointAt(e.progress);
          return { id: e.id, type: e.type, progress: e.progress, x: pt.x, y: pt.y, health: e.health, maxHealth: e.maxHealth, slowed: stepCount < e.slowUntil };
        }),
      };
    },
  };
}
