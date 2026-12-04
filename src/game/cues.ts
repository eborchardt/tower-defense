// Pure mapping from Simulation events to sound cues (no WebAudio here, so it is testable in node).
import type { SimEvent, TowerType } from '../sim';

export type UiCue = 'click' | 'build' | 'sell' | 'error' | 'waveStart';
export type Cue = `fire:${TowerType}` | 'hit' | 'defeat' | 'leak' | 'waveCleared' | 'runWon' | 'runLost' | 'pulse' | 'stomp' | UiCue;

/** Cues for one step's events, deduplicated so a step plays each cue at most once (in first-seen order). */
export function cuesFor(events: readonly SimEvent[]): Cue[] {
  const out: Cue[] = [];
  const add = (c: Cue) => {
    if (!out.includes(c)) out.push(c);
  };
  for (const e of events) {
    switch (e.type) {
      case 'shot':
        add(`fire:${e.tower}`);
        add('hit');
        break;
      case 'disrupt':
        add(e.ability);
        break;
      case 'defeat':
      case 'leak':
      case 'waveCleared':
      case 'runWon':
      case 'runLost':
        add(e.type);
        break;
    }
  }
  return out;
}
