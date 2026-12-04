import { describe, expect, it } from 'vitest';
import {
  ENEMY_DESCRIPTIONS, ENEMY_STATS, MAX_TIER, SPECIALIZATIONS, TARGETING_MODES, TOWER_DESCRIPTIONS, TOWER_STATS, TOWER_TIERS, TOWER_TYPES, towerStats, upgradeCost,
  type EnemyType, type TowerStats,
} from '../src/sim';
import {
  enemySummary, specializationSummary, targetingText, tierChange, towerSummary, waveScalingText, type TextLine,
} from '../src/game/guideText';

const value = (lines: TextLine[], label: string) => lines.find((l) => l.label === label)?.value;
const num = (s: string | undefined) => Number(s?.match(/-?\d+(\.\d+)?/)?.[0]);

/** The numbers a player reads should equal the effective stats. */
function expectMatches(lines: TextLine[], s: TowerStats): void {
  expect(num(value(lines, 'Damage'))).toBe(s.damage);
  expect(num(value(lines, 'Shots/s'))).toBeCloseTo(s.fireRate, 2);
  expect(num(value(lines, 'DPS'))).toBeCloseTo(s.damage * s.fireRate, 1);
  expect(num(value(lines, 'Range'))).toBe(s.range);
  if (s.chain) expect(value(lines, 'Chain')).toContain(String(s.chain.count));
  if (s.slow) expect(value(lines, 'Slow')).toContain(`${Math.round((1 - s.slow.factor) * 100)}%`);
  if (s.splash) expect(num(value(lines, 'Splash'))).toBe(s.splash);
  expect(lines.some((l) => /ignores armor/i.test(l.value))).toBe(!!s.armorPiercing);
  expect(lines.some((l) => l.warning && /can't hit flyers/i.test(l.value))).toBe(!!s.groundOnly);
}

describe('towerSummary', () => {
  for (const type of TOWER_TYPES)
    for (let tier = 1; tier <= MAX_TIER; tier++)
      it(`${type} tier ${tier} matches its stats`, () => {
        const t = towerSummary(type, tier);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.description.length).toBeGreaterThan(0);
        expectMatches(t.lines, towerStats(type, tier));
      });

  for (const type of TOWER_TYPES)
    it(`${type} build cost is its tier 1 cost`, () => expect(towerSummary(type, 1).cost).toBe(TOWER_STATS[type].cost));

  it('only Mortar is marked as unable to hit Flyers', () => {
    const marked = TOWER_TYPES.filter((t) => towerSummary(t, 1).lines.some((l) => l.warning));
    expect(marked).toEqual(['mortar']);
  });

  it('labels range short/medium/long', () => {
    expect(value(towerSummary('frost', 1).lines, 'Range')).toMatch(/short/);
    expect(value(towerSummary('lance', 1).lines, 'Range')).toMatch(/long/);
  });
});

describe('tierChange', () => {
  for (const type of TOWER_TYPES)
    for (let tier = 1; tier < MAX_TIER - 1; tier++)
      it(`${type} ${tier} -> ${tier + 1} lists exactly the changed stats`, () => {
        const c = tierChange(type, tier)!;
        expect(c.cost).toBe(upgradeCost(type, tier));
        const before = towerSummary(type, tier).lines;
        const after = towerSummary(type, tier + 1).lines;
        const changed = after.filter((l) => value(before, l.label) !== l.value).map((l) => l.label);
        expect(c.lines.map((l) => l.label)).toEqual(changed);
        for (const l of c.lines) expect(l.value).toBe(`${value(before, l.label) ?? '—'} → ${value(after, l.label)}`);
      });

  it('pulse tier 1 -> 2 is damage 4 -> 6, range 120 -> 130 for 40 credits', () => {
    const c = tierChange('pulse', 1)!;
    expect(c.cost).toBe(40);
    expect(value(c.lines, 'Damage')).toBe('4 → 6');
    expect(value(c.lines, 'Range')).toMatch(/^120.*→ 130/);
  });

  it('is null at the max tier', () => expect(tierChange('pulse', MAX_TIER)).toBeNull());
});

describe('specializationSummary', () => {
  for (const type of TOWER_TYPES)
    for (const s of SPECIALIZATIONS[type])
      it(`${s.name} matches its stats and cost`, () => {
        const sum = specializationSummary(type, s.id);
        expect(sum.name).toBe(s.name);
        expect(sum.description.length).toBeGreaterThan(0);
        expect(sum.cost).toBe(upgradeCost(type, MAX_TIER - 1));
        expectMatches(sum.lines, towerStats(type, MAX_TIER, s.id));
        expect(sum.changes.length).toBeGreaterThan(0);
        expect(sum.lines.some((l) => l.warning)).toBe(!!TOWER_STATS[type].groundOnly);
      });
});

describe('waveScalingText', () => {
  it('says enemies get tougher every wave and when Tanks and Bosses gain armor', () => {
    expect(waveScalingText()).toContain('Enemies get tougher every wave.');
    expect(waveScalingText()).toContain('Tanks and Bosses gain armor at waves 8 and 15');
  });
});

describe('enemySummary', () => {
  for (const type of Object.keys(ENEMY_STATS) as EnemyType[])
    it(`${type} shows health, speed, armor and flying`, () => {
      const e = enemySummary(type);
      const s = ENEMY_STATS[type];
      expect(e.description.length).toBeGreaterThan(0);
      expect(num(e.health)).toBe(s.health);
      expect(num(e.speed)).toBe(s.speed);
      expect(num(e.armor)).toBe(s.armor);
      expect(e.flies).toBe(s.flying);
      expect(e.notes.some((l) => l.label === 'Group' && l.value.includes(String(s.groupSize)))).toBe(s.groupSize > 1);
      expect(e.notes.some((l) => l.label === 'Leak' && l.value.includes(String(s.leakCost)))).toBe(s.leakCost > 1);
    });
});

describe('enemy abilities', () => {
  it('Jammer reads its pulse in plain words', () => {
    expect(enemySummary('jammer').notes).toContainEqual({ label: 'Pulse', value: 'Disrupts towers within 90 px for 2.5 s every 4 s' });
  });
  it('Boss reads its stomp', () => {
    expect(enemySummary('boss').notes).toContainEqual({ label: 'Stomp', value: 'Disrupts towers within 130 px for 3 s every 6 s' });
  });
  it('enemies without an ability have no ability line', () => {
    expect(enemySummary('grunt').notes.some((l) => l.label === 'Pulse' || l.label === 'Stomp')).toBe(false);
  });
});

describe('DPS', () => {
  // Independent of statLines: shots per second times damage per shot, from the raw tables.
  const check = (lines: TextLine[], damage: number, fireRate: number) =>
    expect(num(value(lines, 'DPS'))).toBeCloseTo(damage * fireRate, 1);
  for (const type of TOWER_TYPES) {
    it(`${type} DPS at every tier`, () => {
      let s = { ...TOWER_STATS[type] };
      for (let tier = 1; tier <= MAX_TIER; tier++) {
        check(towerSummary(type, tier).lines, s.damage, s.fireRate);
        if (tier < MAX_TIER) s = { ...s, ...TOWER_TIERS[type][tier - 1].stats };
      }
    });
    for (const spec of SPECIALIZATIONS[type])
      it(`${spec.name} DPS`, () => {
        let s = { ...TOWER_STATS[type] };
        for (const t of TOWER_TIERS[type]) s = { ...s, ...t.stats };
        s = { ...s, ...spec.stats };
        check(specializationSummary(type, spec.id).lines, s.damage, s.fireRate);
      });
  }
});

describe('hand-written descriptions', () => {
  it('repeat no numbers (the generated lines show them)', () => {
    const texts = [
      ...Object.values(TOWER_DESCRIPTIONS), ...Object.values(ENEMY_DESCRIPTIONS),
      ...TOWER_TYPES.flatMap((t) => SPECIALIZATIONS[t].map((s) => s.description)),
    ];
    for (const d of texts) expect(d).not.toMatch(/\d/);
  });

  it('Rapid fires twice as fast as the tier 3 base', () => {
    expect(SPECIALIZATIONS.pulse.find((s) => s.id === 'rapid')!.description).toBe('Fires twice as fast');
    expect(towerStats('pulse', MAX_TIER, 'rapid').fireRate).toBe(2 * towerStats('pulse', MAX_TIER).fireRate);
  });
});

describe('targetingText', () => {
  it('describes the current mode and names the next one in cycle order', () => {
    TARGETING_MODES.forEach((m, i) => {
      const t = targetingText(m);
      expect(t.current.value.length).toBeGreaterThan(0);
      expect(t.next.label.toLowerCase()).toContain(TARGETING_MODES[(i + 1) % TARGETING_MODES.length]);
    });
  });
});
