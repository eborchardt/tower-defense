// The in-run scene: board input, rendering and the pause overlay. Calls onEnd once the run is won or lost.
import { createRun, MAX_TIER, nextSpeed, SPECIALIZATIONS, TOWER_TYPES } from '../sim';
import type { MapData, Point, Run, Snapshot, Speed, TowerSnapshot, TowerType } from '../sim';
import type { Intensity } from './music';
import { drawEnemies, drawIconButton, drawTopBar, drawTowers, PAD_RADIUS, ShotFx } from './render';
import { MapView } from './mapView';
import { drawRange, drawTowerPanel } from './selection';
import { buildOptionAt, buildOptions, drawBuildMenu, drawTowerMenu, towerOptionAt, towerOptions, type BuildMenu, type TowerAction, type TowerMenu } from './menus';
import type { Scene } from './scenes';
import { audio } from './audio';
import { cuesFor } from './cues';
import { drawGlow, FxLayer, type FxOptions } from './fx';
import { TOWER_COLORS } from './render';
import { drawSummary, drawSummaryAt, intoSummary, overSummary, summaryExpired, summaryFit, type WaveSummary } from './summary';
import { pauseButtons as makePauseButtons, pauseMenuSpec, PAUSE_TITLE_Y } from './pauseMenu';
import { fromFit, ScrolledFit, setUiTransform, visibleRect, type ScreenFit } from './screenFit';
import { createGuide } from './guide';
import { buildTooltip, drawButtonTooltip, drawTooltip, menuTooltipZoom, towerTooltip } from './tooltip';
import { TOP_BAR_TEXT, topBarButtonLook, topBarButtons, type TopBarButtonId } from './topBar';
import { inRect } from './rect';
import { routeClick } from './clickRoute';
import type { MuteControl } from './volume';
import { padAtTap, TOUCH_MARGIN } from './touch';
import { DESKTOP_MENU, mobileMenuSize } from './menuLayout';
import { drawSideRail, railButtonAt, type MobileState, type RailButton } from './sideRail';
import type { RailButtonId } from './mobileView';
import { clickButtons, drawBackdrop, drawButtons, drawTitle, isKey, SCREEN, type Button } from './ui';

export interface PlayHandlers {
  fx: () => FxOptions;
  mute: MuteControl;
  /** The settings screen as an overlay; `close` is called on Back or Esc. */
  settings: (close: () => void) => Scene;
  onEnd: (run: Run) => void;
  onRetry: () => void;
  onQuit: () => void;
  /** Touch device: drop key hints from labels. */
  touch?: boolean;
  /** Enter fullscreen; given only where the browser allows it (adds a pause menu button). */
  fullscreen?: () => void;
  /** The Mobile view, while it applies (null or absent otherwise). */
  view?: () => MobileState | null;
}

export function createPlayScene(map: MapData, h: PlayHandlers): Scene {
  const run = createRun(map, Date.now() >>> 0);
  const shots = new ShotFx();
  const mapView = new MapView(run);
  const fx = new FxLayer(h.fx);
  // Tower picked with keys 1-5 (highlighted in the build menu; pressed while it is open, builds it).
  let picked: TowerType = 'pulse';
  let buildMenu: BuildMenu | null = null;
  let towerMenu: TowerMenu | null = null;
  /** The tower the open tower menu belongs to, or null when no tower menu is open (or its tower is gone). */
  const menuTower = (snap: Snapshot): TowerSnapshot | null =>
    (towerMenu && snap.towers.find((t) => t.id === towerMenu!.towerId)) ?? null;
  let selectedId: number | null = null;
  /** The mouse position, or the point a finger is held at (the press highlight shows there). */
  let pointer: Point | null = null;
  /** True while `pointer` is a finger held down, which gets touch reach on menu options. */
  let pressing = false;
  /** True once the held finger became a Long press: only then do its tooltips show. */
  let longPressed = false;
  const showTooltips = () => !pressing || longPressed;
  let paused = false;
  /** Drums play from a wave's start until it's cleared or the run ends. */
  let intensity: Intensity = 'calm';
  /** The Tower guide overlay; while open the run doesn't step. Closing it leaves `paused` as it was. */
  let guideOpen = false;
  const guide = createGuide(() => (guideOpen = false));
  /** The settings overlay; like the guide, it stops the run stepping and closing it leaves `paused` as it was. */
  let settingsOpen = false;
  const settings = h.settings(() => (settingsOpen = false));
  const barButtons = topBarButtons();
  const barAction: Record<TopBarButtonId, () => void> = {
    pause: () => (paused = true),
    mute: () => h.mute.toggle(),
    settings: () => (settingsOpen = true),
  };
  const barButtonAt = (p: Point) => barButtons.find((b) => inRect(b, p));
  /** The latest cleared wave's summary, while it is on screen. */
  let summary: WaveSummary | null = null;
  let speed: Speed = 1;
  let ended = false;

  /** Start the next wave or make an early call (Space or the HUD button). */
  const startWave = () => {
    const ok = run.startWave().ok;
    if (ok) intensity = 'wave';
    audio.play(ok ? 'waveStart' : 'error');
  };
  const waveButton: Button = { label: 'Start wave (Space)', x: 16, y: SCREEN.height - 56, w: 230, h: 40, onClick: startWave };
  const overSpeed = (p: Point) => inRect(TOP_BAR_TEXT.speed, p);
  const fullscreen = h.fullscreen;
  const pauseButtons = makePauseButtons({
    resume: () => (paused = false),
    guide: () => (guideOpen = true),
    settings: () => (settingsOpen = true),
    fullscreen,
    retry: () => h.onRetry(),
    quit: () => h.onQuit(),
  });

  const mobile = () => h.view?.() ?? null;
  /** Menu sizes: finger-sized in the Mobile view, the desktop ones otherwise. */
  const menuSize = () => {
    const view = mobile();
    return view ? mobileMenuSize(view.map.scale) : DESKTOP_MENU;
  };
  const padAt = (p: Point) => {
    const view = mobile();
    if (view) return padAtTap(run.snapshot().pads, p, view.map.scale) ?? undefined;
    return run.snapshot().pads.find((pad) => Math.hypot(pad.x - p.x, pad.y - p.y) <= PAD_RADIUS);
  };
  /** Mobile view: the UI point a finger is held at, for the rail button highlight. */
  let uiPointer: Point | null = null;
  /** Mobile view: the open overlay (settings, guide or pause menu) is fitted in UI units and drag-scrolled. */
  const overlay = () => (settingsOpen ? 'settings' : guideOpen ? 'guide' : paused ? 'pause' : null);
  const overlayScroll = new ScrolledFit();
  const overlayFit = (view: MobileState): ScreenFit | null => {
    const open = overlay();
    const spec = open === 'settings' ? settings.screen!(view.win) : open === 'guide' ? guide.screen(view.win) : open === 'pause' ? pauseMenuSpec(!!fullscreen) : null;
    return overlayScroll.fit(open, view.win, spec);
  };
  /** Mobile view: each rail or bar button's tooltip title, look and action. */
  const railButtons = (): Record<RailButtonId, RailButton> => {
    const muteLook = topBarButtonLook('mute', h.mute.muted());
    const noKeyHint = (title: string) => title.replace(/ \(.\)$/, ''); // a touch screen has no keys
    return {
      pause: { title: noKeyHint(topBarButtonLook('pause', false).title), icon: 'pause', action: barAction.pause },
      mute: { title: noKeyHint(muteLook.title), icon: muteLook.icon, action: barAction.mute },
      settings: { title: 'Settings', icon: 'settings', action: barAction.settings },
      speed: { title: 'Game speed: tap to change', label: `${speed}x`, action: () => (speed = nextSpeed(speed)) },
      wave: { title: 'Start the next wave', label: run.snapshot().wave === 0 ? 'Start wave' : 'Next wave', action: startWave },
    };
  };
  /** The pointer in the open overlay's design units (the map point outside the Mobile view). */
  let overlayPointer: Point | null = null;
  const tryBuild = (padIndex: number, type: TowerType) => {
    if (run.build(padIndex, type).ok) {
      buildMenu = null;
      audio.play('build');
    } else audio.play('error');
  };
  const selected = () => run.snapshot().towers.find((t) => t.id === selectedId);
  const towerAct = (id: number, a: TowerAction) => {
    if (a.kind === 'targeting') {
      run.cycleTargeting(id);
      audio.play('click');
    } else if (a.kind === 'sell') {
      if (run.sell(id).ok) {
        if (selectedId === id) selectedId = null;
        towerMenu = null;
        audio.play('sell');
      }
    } else {
      const ok = run.upgrade(id, a.kind === 'specialize' ? a.specialization : undefined).ok;
      audio.play(ok ? 'build' : 'error');
    }
  };
  /** U: upgrade the selected tower; going to tier 3 opens its menu to pick a specialization. */
  const upgradeSelected = () => {
    const t = selected();
    if (!t) return;
    if (t.tier + 1 === MAX_TIER) towerMenu = { towerId: t.id, x: t.x, y: t.y };
    else towerAct(t.id, { kind: 'upgrade' });
  };

  /** The run doesn't step while paused or with the Tower guide or settings open over it. */
  const halted = () => paused || guideOpen || settingsOpen;

  return {
    step() {
      const events = run.step();
      for (const e of events)
        if (e.type === 'waveCleared') {
          intensity = 'calm';
          summary = { wave: e.wave, stats: e.stats, shownAt: performance.now() };
        }
      shots.push(events);
      fx.push(events);
      audio.playAll(cuesFor(events));
      if (!ended && run.snapshot().status !== 'playing') {
        ended = true;
        intensity = 'calm';
        h.onEnd(run);
      }
    },
    music: () => ({ intensity, muffled: halted() }),
    speed: () => (halted() ? 0 : speed),
    click(p, touch, ui) {
      const margin = touch ? TOUCH_MARGIN : 0;
      const view = mobile();
      const overlayFitted = view && ui ? overlayFit(view) : null;
      if (overlayFitted && ui) p = fromFit(overlayFitted, ui);
      if (settingsOpen) {
        settings.click?.(p, touch);
        return;
      }
      if (guideOpen) {
        guide.click(p);
        return;
      }
      if (paused) {
        clickButtons(pauseButtons, p);
        return;
      }
      if (view) {
        // Mobile view: the rail or bar comes first, then the map.
        const id = ui && railButtonAt(view.ui, ui, run.snapshot().canStartWave);
        if (id) {
          buildMenu = null;
          towerMenu = null;
          audio.play('click');
          railButtons()[id].action();
          return;
        }
      } else if (!buildMenu && !towerMenu && run.snapshot().canStartWave && clickButtons([waveButton], p)) return;
      if (summary && overSummary(view && ui ? intoSummary(summaryFit(view.map), ui) : p)) {
        summary = null; // click the summary to dismiss it
        return;
      }
      let menuClosed = false;
      if (buildMenu) {
        const option = buildOptionAt(buildOptions(buildMenu, menuSize()), p, margin);
        if (option) {
          picked = option;
          tryBuild(buildMenu.padIndex, option);
          return;
        }
        buildMenu = null;
        menuClosed = true;
      }
      if (towerMenu) {
        const t = menuTower(run.snapshot());
        const option = t && towerOptionAt(towerOptions(towerMenu, t, run.snapshot().credits, menuSize()), p, margin);
        if (option) {
          if (option.enabled) towerAct(towerMenu.towerId, option.action);
          else audio.play('error');
          return;
        }
        towerMenu = null;
        menuClosed = true;
      }
      // Top-bar buttons come after the open menus, and a click that closed a menu never reaches them.
      const bar = view ? undefined : barButtonAt(p);
      const pad = padAt(p);
      const target = routeClick({ menuClosed, bar: !!bar, speed: !view && overSpeed(p), pad: !!pad });
      if (target === 'bar' && bar) {
        audio.play('click');
        barAction[bar.id]();
        return;
      }
      if (target === 'speed') {
        audio.play('click');
        speed = nextSpeed(speed);
        return;
      }
      if (!pad) selectedId = null;
      else if (pad.towerId !== null) {
        selectedId = pad.towerId;
        towerMenu = { towerId: pad.towerId, x: pad.x, y: pad.y };
      } else {
        selectedId = null;
        buildMenu = { padIndex: pad.index, x: pad.x, y: pad.y };
      }
    },
    move: (p, touch, ui) => {
      const view = mobile();
      const overlayFitted = view ? overlayFit(view) : null;
      // A drag that scrolls the overlay leaves the pointer, and so its button highlight, where it was.
      if (view && overlayFitted && overlayScroll.drag(touch && ui ? ui : null)) return;
      pointer = p;
      uiPointer = ui ?? null;
      pressing = !!touch && !!p;
      if (!pressing) longPressed = false;
      overlayPointer = overlayFitted && ui ? fromFit(overlayFitted, ui) : overlayFitted ? null : p;
      guide.move(overlayPointer);
      settings.move?.(overlayPointer, touch);
    },
    longPress: (p) => {
      pointer = p;
      pressing = true;
      longPressed = true;
    },
    pause: () => {
      if (!ended) paused = true;
    },
    contextMenu: () => {
      if (guideOpen || settingsOpen) return;
      if (buildMenu) buildMenu = null;
      else if (towerMenu) towerMenu = null;
      else selectedId = null;
    },
    key(e) {
      if (isKey(e, 'm')) {
        h.mute.toggle();
        return;
      }
      if (settingsOpen) {
        settings.key?.(e);
        return;
      }
      if (guideOpen) {
        guide.key(e);
        return;
      }
      if (isKey(e, 'h')) {
        guideOpen = true;
        return;
      }
      if (isKey(e, 'p')) {
        paused = !paused;
        return;
      }
      if (e.key === 'Escape') {
        if (buildMenu && !paused) buildMenu = null;
        else if (towerMenu && !paused) towerMenu = null;
        else if (selectedId !== null && !paused) selectedId = null;
        else paused = !paused;
        return;
      }
      if (paused) return;
      const n = Number(e.key);
      const t = menuTower(run.snapshot());
      if (t && t.tier + 1 === MAX_TIER && (n === 1 || n === 2)) {
        // Keys 1/2 pick a specialization while the tower menu offers them.
        towerAct(t.id, { kind: 'specialize', specialization: SPECIALIZATIONS[t.type][n - 1].id });
      } else if (Number.isInteger(n) && n >= 1 && n <= TOWER_TYPES.length) {
        picked = TOWER_TYPES[n - 1];
        if (buildMenu) tryBuild(buildMenu.padIndex, picked);
      }
      if (e.key === 'f' || e.key === 'F') speed = nextSpeed(speed);
      if (e.key === 'Tab') {
        e.preventDefault();
        const towers = run.snapshot().towers;
        if (towers.length) {
          const i = towers.findIndex((t) => t.id === selectedId);
          selectedId = towers[(i + (e.shiftKey ? towers.length - 1 : 1)) % towers.length].id;
        }
      }
      if (e.key === 'u' || e.key === 'U') upgradeSelected();
      if (e.key === 't' || e.key === 'T') if (selectedId !== null) run.cycleTargeting(selectedId);
      if (e.key === 's' || e.key === 'S') if (selectedId !== null && run.sell(selectedId).ok) {
        selectedId = null;
        towerMenu = null;
        audio.play('sell');
      }
      if (e.code === 'Space') {
        e.preventDefault();
        startWave();
      }
    },
    render(ctx) {
      ctx.save();
      fx.applyShake(ctx);
      mapView.draw(ctx, performance.now(), h.fx().reducedMotion);
      for (const t of run.snapshot().towers) if (t.disruptedSecondsLeft === 0) drawGlow(ctx, t.x, t.y, 40, TOWER_COLORS[t.type]);
      drawTowers(ctx, run, h.fx().reducedMotion, performance.now());
      if (run.snapshot().wave === 0) mapView.drawLabels(ctx);
      drawEnemies(ctx, run);
      shots.draw(ctx);
      fx.draw(ctx);
      ctx.restore();
      const sel = selected();
      if (selectedId !== null && !sel) selectedId = null;
      const hoverPad = pointer && padAt(pointer);
      const hovered = hoverPad && run.snapshot().towers.find((t) => t.id === hoverPad.towerId);
      if (hovered && hovered.id !== sel?.id) drawRange(ctx, hovered);
      const view = mobile();
      if (sel) {
        drawRange(ctx, sel);
        if (!view) drawTowerPanel(ctx, run, sel);
      }
      if (!view) drawTopBar(ctx, run, speed, !h.touch);
      const overBar = !view && !buildMenu && !towerMenu && !paused && !guideOpen && !settingsOpen && pointer ? barButtonAt(pointer) : undefined;
      if (!view) for (const b of barButtons) drawIconButton(ctx, b, topBarButtonLook(b.id, h.mute.muted()).icon, b === overBar);
      const snap = run.snapshot();
      if (!view && snap.canStartWave) {
        waveButton.label = snap.wave === 0 ? 'Start wave (Space)' : 'Next wave (Space)';
        drawButtons(ctx, [waveButton], pointer);
      }
      const now = performance.now();
      if (summary && (snap.status !== 'playing' || summaryExpired(summary, now))) summary = null;
      if (summary && !view) drawSummary(ctx, summary, now);
      // Menus go above the top bar, wave button, tower panel and wave summary.
      // Mobile view tooltips: body text at 14 CSS px or more, kept inside the map.
      const tipPlace = view ? { zoom: menuTooltipZoom(view.map.scale), safe: menuSize().safeArea } : undefined;
      const shownTower = menuTower(snap);
      if (!shownTower) towerMenu = null;
      if (towerMenu && shownTower) {
        const menu = towerOptions(towerMenu, shownTower, snap.credits, menuSize());
        drawTowerMenu(ctx, towerMenu, menu, pointer);
        const o = !paused && showTooltips() && pointer && towerOptionAt(menu, pointer, pressing ? TOUCH_MARGIN : 0);
        if (o) drawTooltip(ctx, towerMenu, menu.layout, towerTooltip(o, shownTower, snap.credits), tipPlace);
      }
      if (buildMenu) {
        const menu = buildOptions(buildMenu, menuSize());
        drawBuildMenu(ctx, buildMenu, menu, snap.credits, picked, pointer);
        const type = !paused && showTooltips() && pointer && buildOptionAt(menu, pointer, pressing ? TOUCH_MARGIN : 0);
        if (type) drawTooltip(ctx, buildMenu, menu.layout, buildTooltip(type, snap.credits), tipPlace);
      }
      if (overBar && showTooltips()) drawButtonTooltip(ctx, overBar, topBarButtonLook(overBar.id, h.mute.muted()).title);
      if (view) {
        const hot = pressing && uiPointer ? railButtonAt(view.ui, uiPointer, snap.canStartWave) : null;
        const tip = longPressed && !buildMenu && !towerMenu && !overlay();
        drawSideRail(ctx, view, { run, buttons: railButtons(), hot, selected: sel, tip });
        if (summary) {
          ctx.save();
          setUiTransform(ctx, view.dpr);
          drawSummaryAt(ctx, summary, now, summaryFit(view.map));
          ctx.restore();
        }
      }
      const overlayFitted = view ? overlayFit(view) : null;
      if (!overlayFitted) {
        guide.setView(null, 1);
        settings.setView?.(null, 1);
      }
      ctx.save();
      if (view && overlayFitted) {
        // Mobile view: the overlay in UI units at its fitted scale, over the whole window.
        setUiTransform(ctx, view.dpr, overlayFitted);
        const visible = visibleRect(overlayFitted, view.win);
        guide.setView(visible, overlayFitted.scale);
        settings.setView?.(visible, overlayFitted.scale);
        ctx.fillStyle = paused && !settingsOpen && !guideOpen ? 'rgba(15, 23, 42, 0.78)' : '#0f172a';
        ctx.fillRect(visible.x, visible.y, visible.w, visible.h);
      }
      if (settingsOpen) settings.render(ctx);
      else if (guideOpen) guide.render(ctx);
      else if (paused) {
        if (!overlayFitted) drawBackdrop(ctx, true);
        drawTitle(ctx, 'Paused', PAUSE_TITLE_Y);
        drawButtons(ctx, pauseButtons, view ? overlayPointer : pointer);
      }
      ctx.restore();
    },
  };
}
