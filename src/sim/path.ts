export interface Point {
  x: number;
  y: number;
}

/**
 * A Catmull-Rom spline through control points, reparameterized by arc length
 * so that progress is distance along the path (ADR 0002).
 */
export class Path {
  readonly length: number;
  private readonly samples: Point[];
  private readonly cumulative: number[];

  constructor(controlPoints: ReadonlyArray<readonly [number, number]>, samplesPerSegment = 64) {
    if (controlPoints.length < 2) throw new Error('A path needs at least 2 control points');
    const pts = controlPoints.map(([x, y]) => ({ x, y }));
    const samples: Point[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 1; s <= samplesPerSegment; s++) {
        samples.push(catmullRom(p0, p1, p2, p3, s / samplesPerSegment));
      }
    }
    const cumulative = [0];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      cumulative.push(cumulative[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
    }
    this.samples = samples;
    this.cumulative = cumulative;
    this.length = cumulative[cumulative.length - 1];
  }

  /** Position on the path at the given progress (clamped to [0, length]). */
  pointAt(progress: number): Point {
    const c = this.cumulative;
    if (progress <= 0) return { ...this.samples[0] };
    if (progress >= this.length) return { ...this.samples[this.samples.length - 1] };
    let lo = 0;
    let hi = c.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (c[mid] <= progress) lo = mid;
      else hi = mid;
    }
    const span = c[hi] - c[lo];
    const t = span > 0 ? (progress - c[lo]) / span : 0;
    const a = this.samples[lo];
    const b = this.samples[hi];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
}

function catmullRom(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}
