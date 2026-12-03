# Fixed-timestep simulation kept separate from rendering

The game simulation always steps at a fixed 60 Hz, separate from how often frames are drawn. Fast-forward runs more simulation steps per frame instead of making each step longer, so a run plays out the same at 1x, 2x, or 3x. The same separation lets the simulation run headless, which the balance tests use to auto-play waves. Variable timesteps would make fast-forward change the outcome and would break those tests.
