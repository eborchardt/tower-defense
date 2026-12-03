// The Tower guide: a reference screen with a tab per tower type plus Enemies, built from guideText.
// Used as its own scene from the main menu and as an overlay in the play scene (which pauses the run).
import { ENEMY_STATS, MAX_TIER, SPECIALIZATIONS, TOWER_TYPES, type EnemyType, type TowerType } from '../sim';
import { enemySummary, waveScalingText, specializationSummary, TOWER_NAMES, towerSummary, type TextLine } from './guideText';
import { TOWER_COLORS, towerShape } from './render';
import type { Point, Scene } from './scenes';
import { FONT, MUTED, TEXT, WARN } from './textStyle';
import { BODY_TEXT } from './mobileView';
import type { Rect } from './rect';
import type { ScreenSpec } from './screenFit';
import { clickButtons, drawBackdrop, drawButtons, drawTitle, isKey, SCREEN, type Button } from './ui';

type Tab = TowerType | 'enemies';
const TABS: readonly Tab[] = [...TOWER_TYPES, 'enemies'];
const tabName = (t: Tab) => (t === 'enemies' ? 'Enemies' : TOWER_NAMES[t]);

/** Where the guide's parts go. The desktop layout, or (Mobile view) one fitted to a narrower width, cards stacked. */
export interface GuideLayout {
  width: number;
  tabX: number; tabW: number; tabH: number; tabY: number;
  backY: number;
  contentX: number; contentW: number;
  /** Stat column then one column per tier. */
  colX: number[];
  colW: number;
  /** Specialization cards stacked (Mobile view) instead of side by side. */
  stacked: boolean;
  /** Total height of the guide (scrolls in the Mobile view when taller than the window). */
  height: number;
  /** Key hints at the bottom (not in the Mobile view). */
  hints: boolean;
}

/** Smallest guide text (enemy notes), in design units. */
const SMALLEST_TEXT = 13;
const CARD_H = 200;

export function guideLayout(width?: number): GuideLayout {
  if (width === undefined) {
    return {
      width: SCREEN.width, tabX: 40, tabW: 180, tabH: 48, tabY: 120, backY: SCREEN.height - 80, contentX: 260, contentW: 980,
      colX: [260, 420, 660, 900], colW: 240, stacked: false, height: SCREEN.height, hints: true,
    };
  }
  const tabX = 8, tabW = 150, tabH = 48, tabY = 60;
  const contentX = tabX + tabW + 16, contentW = width - contentX - 8;
  const statW = 110, colW = (contentW - statW) / MAX_TIER;
  const colX = [contentX, ...Array.from({ length: MAX_TIER }, (_, i) => contentX + statW + i * colW)];
  const backY = tabY + TABS.length * (tabH + 10);
  // Table rows then two stacked cards (the enemies tab is shorter).
  const height = Math.max(backY + tabH + 12, 222 + 12 * 26 + 2 * (CARD_H + 10) + 40);
  return { width, tabX, tabW, tabH, tabY, backY, contentX, contentW, colX, colW, stacked: true, height, hints: false };
}

/** Mobile view: the guide is laid out for the window's width at its minimum scale. */
export function guideSpec(windowWidth: number): ScreenSpec {
  const g = guideLayout(windowWidth / (BODY_TEXT / SMALLEST_TEXT));
  return { content: { x: 0, y: 0, w: g.width, h: g.height }, smallestText: SMALLEST_TEXT, smallestButton: g.tabH };
}

/** A Scene (the main menu shows it directly) whose input methods the play scene also calls. */
export interface Guide extends Scene {
  render(ctx: CanvasRenderingContext2D): void;
  screen(win: { width: number; height: number }): ScreenSpec;
  setView(visible: Rect | null, scale: number): void;
  click(p: Point): void;
  move(p: Point | null): void;
  /** Handles guide keys; H, Esc and Back call onClose. */
  key(e: KeyboardEvent): void;
}

export function createGuide(onClose: () => void): Guide {
  let tab: Tab = TABS[0];
  let hover: Point | null = null;
  let g = guideLayout();
  let visible: Rect | null = null;
  const tabButtons = (): Button[] =>
    TABS.map((t, i) => ({ label: g.hints ? `${i + 1}  ${tabName(t)}` : tabName(t), x: g.tabX, y: g.tabY + i * (g.tabH + 10), w: g.tabW, h: g.tabH, onClick: () => (tab = t) }));
  const backButton = (): Button => ({ label: 'Back', x: g.tabX, y: g.backY, w: g.tabW, h: g.tabH, onClick: onClose });

  return {
    screen: (win) => guideSpec(win.width),
    setView(v) {
      visible = v;
      g = v ? guideLayout(v.w) : guideLayout();
    },
    render(ctx) {
      if (visible) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(visible.x, visible.y, visible.w, visible.h);
      } else drawBackdrop(ctx);
      if (g.hints) drawTitle(ctx, 'Tower guide', 70, 40);
      else {
        ctx.fillStyle = TEXT;
        ctx.font = `700 28px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText('Tower guide', g.tabX, 42);
      }
      const buttons = tabButtons();
      drawButtons(ctx, buttons, hover);
      // Mark the open tab.
      const b = buttons[TABS.indexOf(tab)];
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.stroke();
      drawButtons(ctx, [backButton()], hover);
      ctx.save();
      if (tab === 'enemies') drawEnemies(ctx, g);
      else drawTower(ctx, tab, g);
      ctx.restore();
      if (g.hints) {
        ctx.textAlign = 'left';
        ctx.fillStyle = MUTED;
        ctx.font = `400 14px ${FONT}`;
        ctx.fillText(`←/→ or 1–${TABS.length}: switch tab    H or Esc: close`, g.contentX, SCREEN.height - 24);
      }
    },
    click: (p) => void clickButtons([...tabButtons(), backButton()], p),
    move: (p) => (hover = p),
    key(e) {
      const i = TABS.indexOf(tab);
      if (isKey(e, 'h') || e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') tab = TABS[(i + 1) % TABS.length];
      else if (e.key === 'ArrowLeft') tab = TABS[(i + TABS.length - 1) % TABS.length];
      else {
        const n = Number(e.key);
        if (Number.isInteger(n) && n >= 1 && n <= TABS.length) tab = TABS[n - 1];
      }
    },
  };
}

/** Text squeezed into this width when set (the Mobile view's narrower columns). */
let maxW: number | undefined;
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size = 16, color = TEXT, weight = 400): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  if (maxW === undefined) ctx.fillText(s, x, y);
  else ctx.fillText(s, x, y, maxW);
}

function drawTower(ctx: CanvasRenderingContext2D, type: TowerType, g: GuideLayout): void {
  const CONTENT_X = g.contentX;
  const fit = (w: number) => (maxW = g.stacked ? w : undefined);
  const tiers = Array.from({ length: MAX_TIER }, (_, i) => towerSummary(type, i + 1));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  towerShape(ctx, type, CONTENT_X + 16, 132, 14);
  ctx.fillStyle = TOWER_COLORS[type];
  ctx.fill();
  fit(g.contentW - 44);
  text(ctx, tiers[0].name, CONTENT_X + 44, 142, 30, TEXT, 700);
  fit(g.contentW);
  text(ctx, tiers[0].description, CONTENT_X, 180, 18, MUTED);

  // Stats table: one column per tier, one row per stat.
  const colX = g.colX;
  fit(g.colW - 8);
  let y = 222;
  text(ctx, 'Stat', colX[0], y, 15, MUTED, 600);
  // The last tier is never built bare: it is the base each specialization card below builds on.
  const tierHeader = (tier: number) => (tier === MAX_TIER ? `Tier ${tier} (base)` : `Tier ${tier}`);
  const costText = (tier: number, cost: number) =>
    tier === 1 ? `${cost} to build` : tier === MAX_TIER ? `+${cost} with a specialization` : `+${cost} to upgrade`;
  tiers.forEach((_, i) => text(ctx, tierHeader(i + 1), colX[i + 1], y, 15, MUTED, 600));
  y += 28;
  text(ctx, 'Cost', colX[0], y);
  tiers.forEach((t, i) => text(ctx, costText(i + 1, t.cost), colX[i + 1], y));
  const labels: string[] = [];
  for (const t of tiers) for (const l of t.lines) if (!labels.includes(l.label)) labels.push(l.label);
  for (const label of labels) {
    y += 26;
    text(ctx, label, colX[0], y);
    tiers.forEach((t, i) => {
      const l = t.lines.find((l) => l.label === label);
      if (l) text(ctx, l.value, colX[i + 1], y, 16, l.warning ? WARN : TEXT, l.warning ? 700 : 400);
    });
  }

  // Specialization cards.
  const cardTop = g.stacked ? y + 40 : Math.max(y + 30, 470);
  const cardY = cardTop;
  fit(g.contentW);
  text(ctx, `Tier ${MAX_TIER} specializations (choose one; each modifies the Tier ${MAX_TIER} base above)`, CONTENT_X, cardY - 10, 15, MUTED, 600);
  SPECIALIZATIONS[type].forEach((s, i) => {
    const sum = specializationSummary(type, s.id);
    const x = g.stacked ? CONTENT_X : CONTENT_X + i * 490;
    const w = g.stacked ? g.contentW : 470;
    const h = g.stacked ? CARD_H : SCREEN.height - 60 - cardTop;
    const cardY = g.stacked ? cardTop + i * (CARD_H + 10) : cardTop;
    fit(w - 32);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, cardY, w, h, 10);
    ctx.fill();
    ctx.stroke();
    text(ctx, `${sum.name}`, x + 16, cardY + 28, 20, TEXT, 700);
    ctx.textAlign = 'right';
    text(ctx, `+${sum.cost}`, x + w - 16, cardY + 28, 16, '#fbbf24', 600);
    ctx.textAlign = 'left';
    text(ctx, sum.description, x + 16, cardY + 52, 15, MUTED);
    fit(w - 32 - 90);
    sum.changes.forEach((l, j) => drawLine(ctx, l, x + 16, cardY + 80 + j * 22, 15));
  });
  maxW = undefined;
}

function drawLine(ctx: CanvasRenderingContext2D, l: TextLine, x: number, y: number, size: number, labelW = 90): void {
  text(ctx, l.label, x, y, size, MUTED);
  text(ctx, l.value, x + labelW, y, size, l.warning ? WARN : TEXT, l.warning ? 700 : 400);
}

function drawEnemies(ctx: CanvasRenderingContext2D, g: GuideLayout): void {
  const CONTENT_X = g.contentX;
  maxW = g.stacked ? g.contentW : undefined;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  text(ctx, 'Enemies', CONTENT_X, 142, 30, TEXT, 700);
  text(ctx, 'Armor is taken off every hit (a hit always deals at least 1). Mortar cannot hit Flyers.', CONTENT_X, 180, 16, MUTED);
  text(ctx, `${waveScalingText()} Stats below are for wave 1.`, CONTENT_X, 202, 16, MUTED);
  const cols = ['Health', 'Speed', 'Armor', 'Flies'];
  const colX = (i: number) => (g.stacked && i === cols.length ? CONTENT_X + 140 : CONTENT_X + 140 + i * 100);
  let y = 238;
  text(ctx, 'Enemy', CONTENT_X, y, 15, MUTED, 600);
  cols.forEach((c, i) => text(ctx, c, colX(i), y, 15, MUTED, 600));
  for (const type of Object.keys(ENEMY_STATS) as EnemyType[]) {
    const e = enemySummary(type);
    y += 30;
    text(ctx, e.name, CONTENT_X, y, 17, TEXT, 600);
    [e.health, e.speed, e.armor].forEach((v, i) => text(ctx, v, colX(i), y, 16));
    text(ctx, e.flies ? 'Yes' : 'No', colX(3), y, 16, e.flies ? '#fbbf24' : TEXT);
    if (g.stacked) {
      // Narrow: the description and notes go on their own rows under the stats.
      maxW = g.contentW - 140;
      y += 22;
    }
    text(ctx, e.description, colX(cols.length), y, 15, MUTED);
    y += 20;
    const extra = e.notes.map((l) => l.value).join(' · ');
    if (extra) text(ctx, extra, colX(cols.length), y, 13, MUTED);
  }
  maxW = undefined;
}
