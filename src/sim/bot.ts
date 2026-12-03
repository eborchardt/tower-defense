// Headless auto-play bot for the balance check. Drives a Run only through its public commands.
import { createRun, type MapData, type RunStatus, type Specialization, type TowerType } from './index';

export interface BotResult {
  status: RunStatus;
  lives: number;
  credits: number;
  score: number;
  wave: number;
}

export interface BotOptions {
  /** Pulse only, no upgrades: a lower bar that a tuned map should beat. */
  naive?: boolean;
  /** Safety cap on steps. */
  maxSteps?: number;
}

const BUILD_ORDER: TowerType[] = ['pulse', 'mortar', 'frost', 'pulse', 'arc', 'lance', 'mortar', 'pulse', 'arc', 'lance'];
const SPEC: Record<TowerType, Specialization> = {
  pulse: 'rapid', arc: 'storm', frost: 'glacier', mortar: 'barrage', lance: 'sunder',
};
/** Towers built before the bot starts upgrading. */
const CORE_TOWERS = 5;

export function playBot(map: MapData, seed: number, options: BotOptions = {}): BotResult {
  const run = createRun(map, seed);
  // Rank pads by how much path lies within 130 units.
  const samples: { x: number; y: number }[] = [];
  for (let d = 0; d <= run.pathLength; d += 10) samples.push(run.pointAt(d));
  const pads = map.pads
    .map((p, index) => ({ index, cover: samples.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) <= 130).length }))
    .sort((a, b) => b.cover - a.cover || a.index - b.index)
    .map((p) => p.index);

  const maxSteps = options.maxSteps ?? 400_000;
  let built = 0;
  for (let i = 0; i < maxSteps; i++) {
    const snap = run.snapshot();
    if (snap.status !== 'playing') break;
    spend();
    if (snap.enemies.length === 0) run.startWave();
    run.step();
  }
  const s = run.snapshot();
  return { status: s.status, lives: s.lives, credits: s.credits, score: s.score, wave: s.wave };

  function spend(): void {
    for (;;) {
      const snap = run.snapshot();
      const free = pads.find((p) => snap.pads[p].towerId === null);
      const upgradable = options.naive ? [] : snap.towers.filter((t) => t.upgradeCost !== null)
        .sort((a, b) => a.tier - b.tier || a.id - b.id);
      const wantUpgrade = upgradable.length > 0 && (free === undefined || snap.towers.length >= CORE_TOWERS && upgradable[0].tier < 2 + Math.floor(snap.towers.length / 8));
      let ok = false;
      if (wantUpgrade) {
        const t = upgradable[0];
        ok = run.upgrade(t.id, t.tier === 2 ? SPEC[t.type] : undefined).ok;
      } else if (free !== undefined) {
        const type = options.naive ? 'pulse' : BUILD_ORDER[built % BUILD_ORDER.length];
        ok = run.build(free, type).ok;
        if (ok) built++;
      }
      if (!ok) return;
    }
  }
}
