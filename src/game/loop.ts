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
}): () => void {
  let acc = 0;
  let last = performance.now();
  let handle = 0;
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    acc += dt * opts.speed();
    let steps = 0;
    while (acc >= STEP_SECONDS && steps < MAX_STEPS_PER_FRAME * Math.max(1, opts.speed())) {
      opts.step();
      acc -= STEP_SECONDS;
      steps++;
    }
    if (acc >= STEP_SECONDS) acc = 0;
    opts.render(acc / STEP_SECONDS);
    handle = requestAnimationFrame(frame);
  };
  handle = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(handle);
}
