import { describe, expect, it } from 'vitest';
import { createRun, type MapData } from '../src/sim';
import { map1 } from '../src/maps';

const straight: MapData = {
  id: 'test',
  name: 'Straight',
  width: 400,
  height: 200,
  path: [[0, 100], [100, 100], [200, 100], [300, 100]],
  pads: [{ x: 50, y: 60 }],
  waves: [],
};

describe('path progress to position', () => {
  it('starts at the first control point and ends at the last', () => {
    const run = createRun(straight, 1);
    expect(run.pointAt(0)).toEqual({ x: 0, y: 100 });
    const end = run.pointAt(run.pathLength);
    expect(end.x).toBeCloseTo(300);
    expect(end.y).toBeCloseTo(100);
  });

  it('has arc length 300 on a straight 300-unit path, and midpoint at progress 150', () => {
    const run = createRun(straight, 1);
    expect(run.pathLength).toBeCloseTo(300, 0);
    expect(run.pointAt(150).x).toBeCloseTo(150, 0);
  });

  it('clamps progress outside the path', () => {
    const run = createRun(straight, 1);
    expect(run.pointAt(-10)).toEqual({ x: 0, y: 100 });
    expect(run.pointAt(1e6).x).toBeCloseTo(300);
  });

  it('is arc-length parameterized on map 1: equal progress steps give equal distances, monotonic', () => {
    const run = createRun(map1, 1);
    const n = 200;
    const step = run.pathLength / n;
    let prev = run.pointAt(0);
    for (let i = 1; i <= n; i++) {
      const p = run.pointAt(i * step);
      const d = Math.hypot(p.x - prev.x, p.y - prev.y);
      expect(d).toBeGreaterThan(step * 0.9);
      expect(d).toBeLessThanOrEqual(step * 1.01);
      prev = p;
    }
    const last = map1.path[map1.path.length - 1];
    expect(prev.x).toBeCloseTo(last[0], 0);
    expect(prev.y).toBeCloseTo(last[1], 0);
  });
});

describe('simulation stepping', () => {
  it('map 1 has 12-18 pads, all free in the snapshot', () => {
    const run = createRun(map1, 1);
    const pads = run.snapshot().pads;
    expect(pads.length).toBeGreaterThanOrEqual(12);
    expect(pads.length).toBeLessThanOrEqual(18);
    expect(pads.every((p) => p.towerId === null)).toBe(true);
  });

  it('advances exactly one 1/60 s step per call', () => {
    const run = createRun(straight, 1);
    expect(run.snapshot().step).toBe(0);
    for (let i = 0; i < 60; i++) run.step();
    expect(run.snapshot().step).toBe(60);
    expect(run.snapshot().time).toBeCloseTo(1);
  });

  it('starts with 20 lives and a run status of playing', () => {
    const s = createRun(straight, 1).snapshot();
    expect(s.lives).toBe(20);
    expect(s.status).toBe('playing');
    expect(s.wave).toBe(0);
  });

  it('step returns an event list', () => {
    expect(createRun(straight, 1).step()).toEqual([]);
  });
});
