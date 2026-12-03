// Balance bot: plays a Run through the Simulation API only (commands, step, snapshot).
// It builds its plan in order, each tower on the free pad that covers the most path within
// that tower's range. Whenever the next planned tower is out of reach (or the plan is built)
// it upgrades the lowest-tier tower it can afford (choosing a specialization at tier 3), so
// upgrades happen while the plan is still being built. It starts each wave as soon as the previous one is cleared.
import { createRun, towerStats, type MapData, type RunStatus, type Specialization, type TowerType } from '../../src/sim';

export interface BotResult {
  status: RunStatus;
  lives: number;
  stars: number;
  wave: number;
  credits: number;
}

/** The specialization the bot picks per tower type. */
const SPEC: Record<TowerType, Specialization> = {
  pulse: 'rapid', arc: 'storm', frost: 'glacier', mortar: 'barrage', lance: 'rail',
};

const MAX_STEPS = 400_000;

export function playPlan(map: MapData, plan: readonly TowerType[], seed: number): BotResult {
  const run = createRun(map, seed);
  const samples: { x: number; y: number }[] = [];
  for (let d = 0; d <= run.pathLength; d += 10) samples.push(run.pointAt(d));
  const cover = (pad: { x: number; y: number }, range: number) =>
    samples.filter((s) => Math.hypot(s.x - pad.x, s.y - pad.y) <= range).length;
  let built = 0;

  // Events, not snapshots, drive the loop so the bot runs at full speed.
  let onPath = 0;
  let pendingWave = false;
  let creditsChanged = true;
  let over = false;
  for (let i = 0; i < MAX_STEPS && !over; i++) {
    if (creditsChanged) { spend(); creditsChanged = false; }
    if (onPath === 0 && !pendingWave && run.startWave().ok) pendingWave = true;
    for (const e of run.step()) {
      if (e.type === 'enemySpawned') { onPath++; pendingWave = false; }
      else if (e.type === 'leak') onPath--;
      else if (e.type === 'defeat') { onPath--; creditsChanged = true; }
      else if (e.type === 'waveCleared') creditsChanged = true;
      else if (e.type === 'runWon' || e.type === 'runLost') over = true;
    }
  }
  const s = run.snapshot();
  return { status: s.status, lives: s.lives, stars: s.stars, wave: s.wave, credits: s.credits };

  function spend(): void {
    for (;;) {
      const snap = run.snapshot();
      if (built < plan.length) {
        const type = plan[built];
        const range = towerStats(type, 1).range;
        let best = -1;
        let bestCover = -1;
        for (const p of snap.pads) {
          if (p.towerId !== null) continue;
          const c = cover(p, range);
          if (c > bestCover) { best = p.index; bestCover = c; }
        }
        if (best >= 0 && run.build(best, type).ok) { built++; continue; }
      }
      // Not enough for the next tower (or the plan is built): upgrade whatever it can afford.
      const t = snap.towers.filter((t) => t.upgradeCost !== null && t.upgradeCost <= snap.credits).sort((a, b) => a.tier - b.tier || a.id - b.id)[0];
      if (!t || !run.upgrade(t.id, t.tier === 2 ? SPEC[t.type] : undefined).ok) return;
    }
  }
}
