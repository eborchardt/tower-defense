// Targeting modes: how a tower picks among enemies in range (internal to the Simulation).
import type { TargetingMode } from './index';

export interface TargetCandidate {
  progress: number;
  health: number;
  x: number;
  y: number;
}

/** Does candidate c beat current target b for a tower at (tx, ty) in `mode`? Ties go to First. */
export function better(mode: TargetingMode, tx: number, ty: number, c: TargetCandidate, b: TargetCandidate): boolean {
  const first = c.progress > b.progress;
  switch (mode) {
    case 'first': return first;
    case 'last': return c.progress < b.progress;
    case 'strongest':
      return c.health !== b.health ? c.health > b.health : first;
    case 'closest': {
      const dc = Math.hypot(c.x - tx, c.y - ty), db = Math.hypot(b.x - tx, b.y - ty);
      return dc !== db ? dc < db : first;
    }
  }
}
