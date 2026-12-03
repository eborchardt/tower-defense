import { describe, it, expect } from 'vitest';
import { createRun, type MapData, type Run, type SimEvent, type TargetingMode } from '../src/sim';

// Three Grunts 40 path units apart on a straight path; after 150 steps they sit at
// x ~201 (lead), ~161 (middle), ~121 (rear). Pad 0 at x=160 has all three in range.
const testMap = (): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720,
  path: [[0, 0], [400, 0]],
  pads: [{ x: 160, y: 40 }, { x: 160, y: -40 }, { x: 1000, y: 600 }],
  waves: [{ groups: [{ enemy: 'grunt', count: 3, interval: 0.5 }] }],
});

function runFor(run: Run, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) all.push(...run.step());
  return all;
}

function positioned() {
  const run = createRun(testMap(), 1);
  run.startWave();
  runFor(run, 150);
  const ids = run.snapshot().enemies.slice().sort((a, b) => b.progress - a.progress).map((e) => e.id);
  return { run, lead: ids[0], middle: ids[1], rear: ids[2] };
}

function firstShotTarget(run: Run, towerId: number): number | undefined {
  const shot = run.step().find((e) => e.type === 'shot' && e.towerId === towerId);
  return shot && shot.type === 'shot' ? shot.enemyId : undefined;
}

function buildWith(run: Run, pad: number, mode: TargetingMode): number {
  expect(run.build(pad, 'pulse')).toEqual({ ok: true });
  const id = run.snapshot().pads[pad].towerId!;
  expect(run.setTargeting(id, mode)).toEqual({ ok: true });
  return id;
}

describe('Targeting modes', () => {
  it('towers default to First', () => {
    const { run, lead } = positioned();
    run.build(0, 'pulse');
    const id = run.snapshot().pads[0].towerId!;
    expect(run.snapshot().towers[0].targeting).toBe('first');
    expect(firstShotTarget(run, id)).toBe(lead);
  });

  it('Last targets the enemy furthest from the exit', () => {
    const { run, rear } = positioned();
    expect(firstShotTarget(run, buildWith(run, 0, 'last'))).toBe(rear);
  });

  it('Closest targets the enemy nearest the tower', () => {
    const { run, middle } = positioned();
    expect(firstShotTarget(run, buildWith(run, 0, 'closest'))).toBe(middle);
  });

  it('Strongest targets the healthiest enemy, ties broken by First', () => {
    const { run, middle } = positioned();
    buildWith(run, 1, 'first'); // fires first, wounds the lead
    const strong = buildWith(run, 0, 'strongest');
    expect(firstShotTarget(run, strong)).toBe(middle);
  });

  it('modes cycle First -> Last -> Strongest -> Closest -> First', () => {
    const run = createRun(testMap(), 1);
    run.build(0, 'pulse');
    const id = run.snapshot().pads[0].towerId!;
    const seen: TargetingMode[] = [];
    for (let i = 0; i < 4; i++) {
      expect(run.cycleTargeting(id)).toEqual({ ok: true });
      seen.push(run.snapshot().towers[0].targeting);
    }
    expect(seen).toEqual(['last', 'strongest', 'closest', 'first']);
  });

  it('rejects targeting an unknown tower', () => {
    const run = createRun(testMap(), 1);
    expect(run.setTargeting(99, 'last')).toEqual({ ok: false, reason: 'no-such-tower' });
  });
});

describe('Selling', () => {
  it('refunds 70% of the total spent and frees the pad', () => {
    const run = createRun(testMap(), 1);
    run.build(0, 'pulse');
    const id = run.snapshot().pads[0].towerId!;
    expect(run.sell(id)).toEqual({ ok: true });
    const s = run.snapshot();
    expect(s.credits).toBe(85); // 100 - 50 + 35
    expect(s.towers).toHaveLength(0);
    expect(s.pads[0].towerId).toBeNull();
    expect(run.build(0, 'pulse')).toEqual({ ok: true });
  });

  it('works mid-wave', () => {
    const { run } = positioned();
    run.build(0, 'pulse');
    runFor(run, 5);
    const id = run.snapshot().pads[0].towerId!;
    const before = run.snapshot().credits;
    expect(run.sell(id)).toEqual({ ok: true });
    expect(run.snapshot().credits).toBe(before + 35);
    expect(runFor(run, 30).some((e) => e.type === 'shot')).toBe(false);
  });

  it('rejects selling an unknown tower', () => {
    const run = createRun(testMap(), 1);
    expect(run.sell(1)).toEqual({ ok: false, reason: 'no-such-tower' });
  });
});
