# Tower Defense

A tower defense game in which the player builds towers on fixed pads to stop waves of enemies walking a winding path.

## Map

**Map**:
One playable level: a path, its pads, and its waves.
_Avoid_: Level, stage

**Path**:
The single winding route enemies follow from the spawn to the exit, defined as a Catmull-Rom spline through control points.
_Avoid_: Road, track, lane, course

**Spawn**:
The point where enemies enter the path.
_Avoid_: Start point, entrance, entry

**Exit**:
The point where enemies leave the path; an enemy that reaches it is a leak.
_Avoid_: End point, goal, base

**Scenery**:
Purely visual objects drawn around the path that have no effect on play.
_Avoid_: Decorations, course decorations, props

**Progress**:
How far along the path an enemy has traveled.
_Avoid_: Position, distance

**Pad**:
A fixed spot beside the path where exactly one tower can stand.
_Avoid_: Slot, tile, plot, build spot

## Towers

**Tower**:
A defensive structure the player builds on a pad.
_Avoid_: Turret, defender

**Tier**:
A tower's upgrade level, from 1 to 3.
_Avoid_: Level, rank

**Specialization**:
One of two mutually exclusive tier-3 variants a player picks for a tower.
_Avoid_: Branch, path (path means the enemy route)

**Targeting mode**:
The rule a tower uses to pick among enemies in range: First, Last, Strongest, or Closest.
_Avoid_: Priority, AI

**Pulse**, **Arc**, **Frost**, **Mortar**, **Lance**:
The five tower types: cheap single target, chain lightning, area slow, splash (cannot hit Flyers), and long-range anti-armor sniper.

**Selected tower**:
The tower the player has clicked or reached with Tab; U, S and T act on it, and the bottom-right panel shows it.
_Avoid_: Active tower, focused tower

**Disrupted**:
A tower that has been temporarily stopped from attacking by a Jammer's pulse or a Boss's stomp; towers are never damaged or destroyed.
_Avoid_: Stunned, disabled, damaged, destroyed

**Range**:
The radius around a tower within which it can attack.

## Enemies and waves

**Enemy**:
A hostile unit that walks the path toward the exit.
_Avoid_: Creep, mob, monster

**Runner**, **Grunt**, **Tank**, **Swarm**:
Ground enemy types: fast, standard, armored, and small groups.

**Flyer**:
An enemy that follows the path like any other but that Mortar cannot hit.

**Jammer**:
A ground enemy that periodically sends out a pulse that disrupts nearby towers.
_Avoid_: EMP, disabler, saboteur

**Boss**:
The single strong enemy that ends every tenth wave.

**Wave**:
A scripted group of enemies sent together, started by the player.
_Avoid_: Round, level

**Early call**:
Starting the next wave after the current one has finished spawning but before it is cleared; pays 1 credit per enemy still on the path.

**Defeat**:
An enemy brought to zero health before it reaches the exit.
_Avoid_: Kill, stop

**Leak**:
An enemy that reaches the exit, costing the player lives.
_Avoid_: Escape, breach

## Economy and results

**Credits**:
The currency earned from defeats and waves and spent on towers and tiers.
_Avoid_: Points, money, gold

**Bounty**:
The credits an enemy is worth when it is defeated; it depends only on the enemy type.
_Avoid_: Reward, loot, drop

**Clear bonus**:
The fixed credits added when a wave is cleared.
_Avoid_: Wave reward, completion bonus

**Score**:
The final result of a run, used only for ranking and never spent.
_Avoid_: Points

**Lives**:
How many leaks the player can still take; the run is lost at zero.
_Avoid_: Health, HP (those belong to enemies)

**Run**:
One attempt at a map, from wave 1 to a win or a loss.
_Avoid_: Game, match, session

**Stars**:
A 1-to-3 rating of a won run, based on lives left: 3 at 18–20, 2 at 10–17, 1 at 1–9.

**Wave scaling**:
The rule that makes each wave's enemies tougher than the last, by raising their health and, at set waves, their armor.
_Avoid_: Difficulty level, wave level

## Controls

**Fast-forward**:
Running the simulation at 2x or 3x by taking more fixed steps per frame.
_Avoid_: Speed-up, turbo

**Build menu**:
The menu that opens on an empty pad, for choosing a tower to build there.
_Avoid_: Radial menu, build wheel

**Tower menu**:
The menu that opens on a built tower, for upgrading, choosing a specialization, changing the targeting mode or selling it.
_Avoid_: Radial menu, context menu

**Tower guide**:
The in-game reference screen that explains every tower, its tiers and specializations, and the enemy types.
_Avoid_: Help menu, manual, encyclopedia

**Top bar**:
The strip across the top of the screen during a run that shows lives, credits, wave, speed and score, and holds the pause, mute and settings buttons.
_Avoid_: Header, HUD bar, status bar

**Mute**:
Silencing all game sound at once without changing the saved volume levels.
_Avoid_: Sound off (as a setting name)

**Long press**:
Holding a finger on an option for about half a second, which shows its tooltip on a touch screen.
_Avoid_: Tap and hold, hover (on touch)

**Mobile view**:
The layout used on small touch screens, where text, buttons and menus keep a fixed size on the screen instead of shrinking with the map.
_Avoid_: Phone mode, mobile mode, responsive layout

**Side rail**:
In the mobile view, the column beside the map that holds the top bar's readouts and buttons, the wave button and the tower panel. Where there is no room beside the map, the same things go in a **taller top bar** above the map instead, which never covers it.
_Avoid_: Sidebar, side panel, drawer
