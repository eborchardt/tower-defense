// What a board click does once any open build or tower menu has had its turn. Pure, so the rule is tested:
// a click that closed a menu never reaches the top-bar buttons, but a pad or tower still opens its menu.

export type ClickTarget = 'bar' | 'speed' | 'pad' | 'ground';

export function routeClick(hit: { menuClosed: boolean; bar: boolean; speed: boolean; pad: boolean }): ClickTarget {
  if (hit.pad) return 'pad';
  if (hit.menuClosed) return 'ground'; // just closes the menu (and deselects), as a click on empty ground does
  if (hit.bar) return 'bar';
  if (hit.speed) return 'speed';
  return 'ground';
}
