// Display text for the Tower guide and the menu tooltips, generated from the sim's data tables.
// Pure (no canvas), so it is tested against the real stats of every tower, tier and specialization.
import {
  ARMOR_WAVES, ENEMY_DESCRIPTIONS, ENEMY_STATS, MAX_TIER, SPECIALIZATIONS, TARGETING_MODES, TOWER_DESCRIPTIONS, towerStats, upgradeCost,
  type EnemyAbility, type EnemyType, type Specialization, type TargetingMode, type TowerStats, type TowerType,
} from '../sim';

/** One row of text: a label, its value, and whether it is a warning (drawn highlighted). */
export interface TextLine {
  label: string;
  value: string;
  warning?: boolean;
}

/** Range thresholds in map units: up to SHORT is short, up to MEDIUM is medium, beyond is long. */
export const RANGE_SHORT = 120;
export const RANGE_MEDIUM = 200;

export const TOWER_NAMES: Record<TowerType, string> = { pulse: 'Pulse', arc: 'Arc', frost: 'Frost', mortar: 'Mortar', lance: 'Lance' };
export const ENEMY_NAMES: Record<EnemyType, string> = {
  grunt: 'Grunt', runner: 'Runner', tank: 'Tank', swarm: 'Swarm', flyer: 'Flyer', boss: 'Boss', jammer: 'Jammer',
};

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function rangeLabel(range: number): string {
  return range <= RANGE_SHORT ? 'short' : range <= RANGE_MEDIUM ? 'medium' : 'long';
}

/** Stat lines for a set of effective stats, in a fixed order. */
export function statLines(s: TowerStats): TextLine[] {
  const lines: TextLine[] = [
    { label: 'Damage', value: fmt(s.damage) },
    { label: 'Shots/s', value: fmt(s.fireRate) },
    { label: 'DPS', value: fmt(s.damage * s.fireRate) },
    { label: 'Range', value: `${fmt(s.range)} (${rangeLabel(s.range)})` },
  ];
  if (s.area) lines.push({ label: 'Targets', value: 'All enemies in range' });
  if (s.chain) lines.push({ label: 'Chain', value: `Chains to ${s.chain.count} targets` });
  if (s.slow) lines.push({ label: 'Slow', value: `Slows by ${Math.round((1 - s.slow.factor) * 100)}% for ${fmt(s.slow.seconds)} s` });
  if (s.splash) lines.push({ label: 'Splash', value: `${fmt(s.splash)} radius` });
  if (s.armorPiercing) lines.push({ label: 'Armor', value: 'Ignores armor' });
  if (s.groundOnly) lines.push({ label: 'Flyers', value: "Can't hit Flyers", warning: true });
  return lines;
}

/** before → after for every line that differs (a missing line shows as —). */
function changes(before: TextLine[], after: TextLine[]): TextLine[] {
  const get = (ls: TextLine[], label: string) => ls.find((l) => l.label === label)?.value;
  return after
    .filter((l) => get(before, l.label) !== l.value)
    .map((l) => ({ label: l.label, value: `${get(before, l.label) ?? '—'} → ${l.value}`, warning: l.warning }));
}

export interface TowerSummary {
  name: string;
  description: string;
  lines: TextLine[];
  /** Build cost at tier 1, otherwise the cost to upgrade into this tier. */
  cost: number;
}

export function towerSummary(type: TowerType, tier: number): TowerSummary {
  const s = towerStats(type, tier);
  return {
    name: TOWER_NAMES[type],
    description: TOWER_DESCRIPTIONS[type],
    lines: statLines(s),
    cost: tier === 1 ? s.cost : upgradeCost(type, tier - 1)!,
  };
}

export interface TierChange {
  from: number;
  to: number;
  lines: TextLine[];
  cost: number;
}

/** What upgrading from `tier` to tier+1 changes; null at MAX_TIER. */
export function tierChange(type: TowerType, tier: number): TierChange | null {
  const cost = upgradeCost(type, tier);
  if (cost === null) return null;
  return {
    from: tier,
    to: tier + 1,
    lines: changes(statLines(towerStats(type, tier)), statLines(towerStats(type, tier + 1))),
    cost,
  };
}

export interface SpecializationSummary {
  name: string;
  description: string;
  /** Full stats at tier 3 with this specialization. */
  lines: TextLine[];
  /** What changes compared with tier 2. */
  changes: TextLine[];
  cost: number;
}

export function specializationSummary(type: TowerType, id: Specialization): SpecializationSummary {
  const spec = SPECIALIZATIONS[type].find((s) => s.id === id)!;
  const lines = statLines(towerStats(type, MAX_TIER, id));
  return {
    name: spec.name,
    description: spec.description,
    lines,
    changes: changes(statLines(towerStats(type, MAX_TIER - 1)), lines),
    cost: upgradeCost(type, MAX_TIER - 1)!,
  };
}

export interface EnemySummary {
  name: string;
  description: string;
  health: string;
  speed: string;
  armor: string;
  flies: boolean;
  /** Extra lines (group size, leak cost) shown only where they apply. */
  notes: TextLine[];
}

/** A disrupting ability in plain words, e.g. "Disrupts towers within 90 px for 2.5 s every 4 s". */
export function abilityLine(a: EnemyAbility): TextLine {
  return { label: a.kind === 'stomp' ? 'Stomp' : 'Pulse', value: `Disrupts towers within ${fmt(a.radius)} px for ${fmt(a.duration)} s every ${fmt(a.period)} s` };
}

export function enemySummary(type: EnemyType): EnemySummary {
  const s = ENEMY_STATS[type];
  const notes: TextLine[] = [];
  if (s.groupSize > 1) notes.push({ label: 'Group', value: `${s.groupSize} at a time` });
  if (s.leakCost > 1) notes.push({ label: 'Leak', value: `Costs ${s.leakCost} lives` });
  if (s.ability) notes.push(abilityLine(s.ability));
  return {
    name: ENEMY_NAMES[type], description: ENEMY_DESCRIPTIONS[type],
    health: fmt(s.health), speed: fmt(s.speed), armor: fmt(s.armor), flies: s.flying, notes,
  };
}

const TARGETING_INFO: Record<TargetingMode, { name: string; effect: string }> = {
  first: { name: 'First', effect: 'Shoots the enemy furthest along the path' },
  last: { name: 'Last', effect: 'Shoots the enemy furthest back on the path' },
  strongest: { name: 'Strongest', effect: 'Shoots the enemy with the most health' },
  closest: { name: 'Closest', effect: 'Shoots the enemy nearest the tower' },
};

/** What the current mode does, and which mode a click (or T) switches to. */
export function targetingText(mode: TargetingMode): { current: TextLine; next: TextLine } {
  const next = TARGETING_MODES[(TARGETING_MODES.indexOf(mode) + 1) % TARGETING_MODES.length];
  return {
    current: { label: `Now: ${TARGETING_INFO[mode].name}`, value: TARGETING_INFO[mode].effect },
    next: { label: `Next: ${TARGETING_INFO[next].name}`, value: TARGETING_INFO[next].effect },
  };
}

/** The Enemies tab note on Wave scaling (the table shows base stats). */
export function waveScalingText(): string {
  const armored = (Object.keys(ENEMY_STATS) as EnemyType[]).filter((t) => ENEMY_STATS[t].armored).map((t) => ENEMY_NAMES[t]).map((n) => (n.endsWith('s') ? `${n}es` : `${n}s`));
  return `Enemies get tougher every wave. ${armored.join(' and ')} gain armor at waves ${ARMOR_WAVES.join(' and ')}.`;
}
