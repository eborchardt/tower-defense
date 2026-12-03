import { describe, expect, it } from 'vitest';
import { routeClick } from '../src/game/clickRoute';

const click = (over: Partial<Parameters<typeof routeClick>[0]>) =>
  routeClick({ menuClosed: false, bar: false, speed: false, pad: false, ...over });

describe('a click with a menu open', () => {
  it('a click that closes a menu acts as empty ground, never pressing a top-bar button or the speed indicator', () => {
    expect(click({ menuClosed: true, bar: true })).toBe('ground');
    expect(click({ menuClosed: true, speed: true })).toBe('ground');
    expect(click({ menuClosed: true })).toBe('ground');
  });
  it('a pad or tower clicked while a menu is open still opens its menu', () => {
    expect(click({ menuClosed: true, pad: true })).toBe('pad');
  });
  it('with no menu open, the top bar and the ground work as before', () => {
    expect(click({ bar: true })).toBe('bar');
    expect(click({ speed: true })).toBe('speed');
    expect(click({})).toBe('ground');
  });
});
