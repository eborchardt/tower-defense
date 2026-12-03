import { describe, expect, it } from 'vitest';
import { recordStars } from '../src/game/save';

describe('best stars per map', () => {
  it('keeps the best stars and never lowers them', () => {
    let best = recordStars({}, 'map1', 2);
    expect(best).toEqual({ map1: 2 });
    best = recordStars(best, 'map1', 1);
    expect(best).toEqual({ map1: 2 });
    best = recordStars(best, 'map1', 3);
    expect(best).toEqual({ map1: 3 });
    expect(recordStars(best, 'map2', 0)).toEqual({ map1: 3, map2: 0 });
  });
});
