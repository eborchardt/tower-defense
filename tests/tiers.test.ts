import { describe, it, expect } from 'vitest';
import { createRun, type MapData } from '../src/sim';

const testMap = (startingCredits = 1000): MapData => ({
  id: 't', name: 'T', width: 1280, height: 720, startingCredits,
  path: [[0, 0], [400, 0]],
  pads: [{ x: 160, y: 40 }],
  waves: [{ groups: [{ enemy: 'grunt', count: 1, interval: 1 }] }, { groups: [{ enemy: 'grunt', count: 1, interval: 1 }] }],
});

function withPulse(startingCredits = 1000) {
  const run = createRun(testMap(startingCredits), 1);
  expect(run.build(0, 'pulse')).toEqual({ ok: true });
  return { run, id: run.snapshot().towers[0].id };
}

describe('Tiers and specializations', () => {
  it('an upgrade costs credits and raises the tier', () => {
    const { run, id } = withPulse();
    expect(run.snapshot().credits).toBe(950);
    expect(run.upgrade(id)).toEqual({ ok: true });
    const s = run.snapshot();
    expect(s.credits).toBe(910); // pulse tier 2 costs 40
    expect(s.towers[0].tier).toBe(2);
  });

  it('an upgrade without enough credits is rejected with no state change', () => {
    const { run, id } = withPulse(80); // 30 left, tier 2 costs 40
    const before = run.snapshot();
    expect(run.upgrade(id)).toEqual({ ok: false, reason: 'not-enough-credits' });
    expect(run.snapshot()).toEqual(before);
  });

  it('tier 3 requires one of the tower type\'s specializations', () => {
    const { run, id } = withPulse();
    run.upgrade(id);
    expect(run.upgrade(id)).toEqual({ ok: false, reason: 'specialization-required' });
    expect(run.upgrade(id, 'storm')).toEqual({ ok: false, reason: 'no-such-specialization' });
    expect(run.upgrade(id, 'heavy')).toEqual({ ok: true });
    const t = run.snapshot().towers[0];
    expect(t.tier).toBe(3);
    expect(t.specialization).toBe('heavy');
    expect(t.upgradeCost).toBeNull();
  });

  it('upgrading past tier 3 is rejected', () => {
    const { run, id } = withPulse();
    run.upgrade(id);
    run.upgrade(id, 'rapid');
    const before = run.snapshot();
    expect(run.upgrade(id)).toEqual({ ok: false, reason: 'max-tier' });
    expect(run.snapshot()).toEqual(before);
  });

  it('a specialization cannot be changed', () => {
    const { run, id } = withPulse();
    run.upgrade(id);
    run.upgrade(id, 'rapid');
    expect(run.upgrade(id, 'heavy')).toEqual({ ok: false, reason: 'specialization-locked' });
    expect(run.snapshot().towers[0].specialization).toBe('rapid');
  });

  it('the sell refund includes upgrades', () => {
    const { run, id } = withPulse();
    run.upgrade(id); // 40
    run.upgrade(id, 'rapid'); // 80; total spent 50+40+80 = 170
    const credits = run.snapshot().credits;
    expect(run.snapshot().towers[0].sellValue).toBe(119);
    run.sell(id);
    expect(run.snapshot().credits).toBe(credits + 119);
  });

  it('a higher tier hits harder', () => {
    const shotDamage = (tiers: number) => {
      const { run, id } = withPulse();
      for (let i = 0; i < tiers; i++) run.upgrade(id, 'heavy');
      run.startWave();
      for (let i = 0; i < 200; i++) {
        const shot = run.step().find((e) => e.type === 'shot');
        if (shot && shot.type === 'shot') return shot.damage;
      }
      return 0;
    };
    expect([shotDamage(0), shotDamage(1), shotDamage(2)]).toEqual([4, 6, 22]);
  });

  it('no specialization makes a tower unable to hit Flyers', async () => {
    const { SPECIALIZATIONS } = await import('../src/sim');
    for (const specs of Object.values(SPECIALIZATIONS)) {
      for (const s of specs) expect('groundOnly' in s.stats).toBe(false);
    }
  });
});
