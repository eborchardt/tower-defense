// The Tower guide: a reference screen with a tab per tower type plus Enemies, built from guideText.
// Used as its own scene from the main menu and as an overlay in the play scene (which pauses the run).
import { ENEMY_STATS, MAX_TIER, SPECIALIZATIONS, TOWER_TYPES, type EnemyType, type TowerType } from '../sim';
import { enemySummary, specializationSummary, TOWER_NAMES, towerSummary, type TextLine } from './guideText';
import { TOWER_COLORS, towerShape } from './render';
import type { Point, Scene } from './scenes';
import { FONT, MUTED, TEXT, WARN } from './textStyle';
import { clickButtons, drawBackdrop, drawButtons, drawTitle, isKey, SCREEN, type Button } from './ui';

type Tab = TowerType | 'enemies';
const TABS: readonly Tab[] = [...TOWER_TYPES, 'enemies'];
const tabName = (t: Tab) => (t === 'enemies' ? 'Enemies' : TOWER_NAMES[t]);

const TAB_X = 40;
const TAB_W = 180;
const TAB_H = 48;
const TAB_Y = 120;
const CONTENT_X = 260;

/** A Scene (the main menu shows it directly) whose input methods the play scene also calls. */
export interface Guide extends Scene {
  render(ctx: CanvasRenderingContext2D): void;
  click(p: Point): void;
  move(p: Point | null): void;
  /** Handles guide keys; H, Esc and Back call onClose. */
  key(e: KeyboardEvent): void;
}

export function createGuide(onClose: () => void): Guide {
  let tab: Tab = TABS[0];
  let hover: Point | null = null;
  const tabButtons = (): Button[] =>
    TABS.map((t, i) => ({ label: `${i + 1}  ${tabName(t)}`, x: TAB_X, y: TAB_Y + i * (TAB_H + 10), w: TAB_W, h: TAB_H, onClick: () => (tab = t) }));
  const backButton: Button = { label: 'Back', x: TAB_X, y: SCREEN.height - 80, w: TAB_W, h: TAB_H, onClick: onClose };

  return {
    render(ctx) {
      drawBackdrop(ctx);
      drawTitle(ctx, 'Tower guide', 70, 40);
      const buttons = tabButtons();
      drawButtons(ctx, buttons, hover);
      // Mark the open tab.
      const b = buttons[TABS.indexOf(tab)];
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.stroke();
      drawButtons(ctx, [backButton], hover);
      ctx.save();
      if (tab === 'enemies') drawEnemies(ctx);
      else drawTower(ctx, tab);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.fillStyle = MUTED;
      ctx.font = `400 14px ${FONT}`;
      ctx.fillText(`←/→ or 1–${TABS.length}: switch tab    H or Esc: close`, CONTENT_X, SCREEN.height - 24);
    },
    click: (p) => void clickButtons([...tabButtons(), backButton], p),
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

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size = 16, color = TEXT, weight = 400): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function drawTower(ctx: CanvasRenderingContext2D, type: TowerType): void {
  const tiers = Array.from({ length: MAX_TIER }, (_, i) => towerSummary(type, i + 1));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  towerShape(ctx, type, CONTENT_X + 16, 132, 14);
  ctx.fillStyle = TOWER_COLORS[type];
  ctx.fill();
  text(ctx, tiers[0].name, CONTENT_X + 44, 142, 30, TEXT, 700);
  text(ctx, tiers[0].description, CONTENT_X, 180, 18, MUTED);

  // Stats table: one column per tier, one row per stat.
  const colX = [CONTENT_X, CONTENT_X + 160, CONTENT_X + 400, CONTENT_X + 640];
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
  const cardY = Math.max(y + 30, 470);
  text(ctx, `Tier ${MAX_TIER} specializations (choose one; each modifies the Tier ${MAX_TIER} base above)`, CONTENT_X, cardY - 10, 15, MUTED, 600);
  SPECIALIZATIONS[type].forEach((s, i) => {
    const sum = specializationSummary(type, s.id);
    const x = CONTENT_X + i * 490;
    const w = 470;
    const h = SCREEN.height - 60 - cardY;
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
    sum.changes.forEach((l, j) => drawLine(ctx, l, x + 16, cardY + 80 + j * 22, 15));
  });
}

function drawLine(ctx: CanvasRenderingContext2D, l: TextLine, x: number, y: number, size: number, labelW = 90): void {
  text(ctx, l.label, x, y, size, MUTED);
  text(ctx, l.value, x + labelW, y, size, l.warning ? WARN : TEXT, l.warning ? 700 : 400);
}

function drawEnemies(ctx: CanvasRenderingContext2D): void {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  text(ctx, 'Enemies', CONTENT_X, 142, 30, TEXT, 700);
  text(ctx, 'Armor is taken off every hit (a hit always deals at least 1). Mortar cannot hit Flyers.', CONTENT_X, 180, 16, MUTED);
  const cols = ['Health', 'Speed', 'Armor', 'Flies'];
  const colX = (i: number) => CONTENT_X + 140 + i * 100;
  let y = 222;
  text(ctx, 'Enemy', CONTENT_X, y, 15, MUTED, 600);
  cols.forEach((c, i) => text(ctx, c, colX(i), y, 15, MUTED, 600));
  for (const type of Object.keys(ENEMY_STATS) as EnemyType[]) {
    const e = enemySummary(type);
    y += 30;
    text(ctx, e.name, CONTENT_X, y, 17, TEXT, 600);
    [e.health, e.speed, e.armor].forEach((v, i) => text(ctx, v, colX(i), y, 16));
    text(ctx, e.flies ? 'Yes' : 'No', colX(3), y, 16, e.flies ? '#fbbf24' : TEXT);
    text(ctx, e.description, colX(cols.length), y, 15, MUTED);
    y += 20;
    const extra = e.notes.map((l) => l.value).join(' · ');
    if (extra) text(ctx, extra, colX(cols.length), y, 13, MUTED);
  }
}
