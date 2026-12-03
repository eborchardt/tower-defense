import { STEP_SECONDS } from '../sim';

const MAX_STEPS_PER_FRAME = 30; // avoid a spiral of death after a long stall

/**
 * Fixed-timestep loop (ADR 0003). The simulation always steps at 60 Hz;
 * fast-forward multiplies the elapsed time fed in, never the step length.
 */
export function startLoop(opts: {
  step: () => void;
  render: (alpha: number) => void;
  speed: () => number; // 1, 2 or 3; 0 while paused
  /** Runs once per frame after the steps, before render. */
  frame?: () => void;
}): () => void {
  let pendingSeconds = 0;
  let last = performance.now();
  let handle = 0;
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    pendingSeconds += dt * opts.speed();
    let steps = 0;
    while (pendingSeconds >= STEP_SECONDS && steps < MAX_STEPS_PER_FRAME * Math.max(1, opts.speed())) {
      opts.step();
      pendingSeconds -= STEP_SECONDS;
      steps++;
    }
    if (pendingSeconds >= STEP_SECONDS) pendingSeconds = 0;
    opts.frame?.();
    opts.render(pendingSeconds / STEP_SECONDS);
    handle = requestAnimationFrame(frame);
  };
  handle = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(handle);
}
