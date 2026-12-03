// An axis-aligned box in game units, and the one point-in-box test every button and hit area uses.

export interface Rect { x: number; y: number; w: number; h: number }

/** True when p is inside r, edges included. */
export const inRect = (r: Rect, p: { x: number; y: number }): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
