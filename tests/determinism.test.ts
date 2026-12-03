import { describe, it, expect } from 'vitest';
import { createRun, nextSpeed, SPEEDS, type Run, type SimEvent } from '../src/sim';
import { map1 } from '../src/maps';

type Command = (run: Run) => void;
/** Commands keyed by the step index at which they are issued (multiples of 6, so every speed hits them). */
const script: Record<number, Command> = {
  0: (r) => { r.build(0, 'pulse'); r.startWave(); },
  120: (r) => r.build(1, 'pulse'),
  600: (r) => r.startWave(),
  900: (r) => { const t = r.snapshot().towers[0]; if (t) r.cycleTargeting(t.id); },
  1500: (r) => r.startWave(),
};
const TOTAL = 60 * 90;

/** Plays the script in frames of `speed` steps; commands land between frames. */
function play(seed: number, speed: number) {
  const run = createRun(map1, seed);
  const events: SimEvent[] = [];
  for (let step = 0; step < TOTAL; step += speed) {
    script[step]?.(run);
    for (let i = 0; i < speed; i++) events.push(...run.step());
  }
  return { snapshot: run.snapshot(), events };
}

describe('Fast-forward and determinism', () => {
  it('F cycles 1x, 2x, 3x and back', () => {
    expect(SPEEDS).toEqual([1, 2, 3]);
    expect(nextSpeed(1)).toBe(2);
    expect(nextSpeed(2)).toBe(3);
    expect(nextSpeed(3)).toBe(1);
  });

  it('the same seed and commands give identical final snapshots', () => {
    const a = play(42, 1);
    const b = play(42, 1);
    expect(a.snapshot.step).toBe(TOTAL);
    expect(a.snapshot.towers.length).toBe(2);
    expect(a.events.some((e) => e.type === 'defeat')).toBe(true);
    expect(b.snapshot).toEqual(a.snapshot);
    expect(b.events).toEqual(a.events);
  });

  it('stepping in 1x, 2x and 3x batches gives the same outcome', () => {
    const one = play(7, 1);
    for (const speed of [2, 3]) {
      const fast = play(7, speed);
      expect(fast.snapshot).toEqual(one.snapshot);
      expect(fast.events).toEqual(one.events);
    }
  });
});
