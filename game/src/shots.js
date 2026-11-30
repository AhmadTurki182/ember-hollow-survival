// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// small scripted autopilot (walk to the nearest tree, gather, build a fire;
// at night, stand by the fire while wolves close in), so every frame is what
// a short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;

/** Walk toward (tx, ty) for one step; returns the movement command. */
function walkToward(state, tx, ty) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return { mx: 0, my: 0 };
  return { mx: dx / d, my: dy / d };
}

/** The nearest resource node of any kind to the player. */
function nearestNode(state) {
  let best = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (r.amount <= 0) continue;
    const d = (r.x - state.player.x) ** 2 + (r.y - state.player.y) ** 2;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, {});
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    // A mid-afternoon on day one: the player has gathered, built a campfire,
    // and is now working a tree beside it.
    world.setTime(1, 0.34);
    world.give('wood', 12);
    world.give('stone', 6);
    world.give('berry', 4);
    world.give('fiber', 3);
    const p = state.player;
    world.placeStructure('campfire', p.x + 90, p.y + 60);
    world.placeStructure('shelter', p.x - 190, p.y - 120);
    state.built = 2;
    // Walk to the nearest tree and gather from it, the way a player would.
    for (let index = 0; index < 60 / STEP; index += 1) {
      const node = nearestNode(state);
      if (!node) break;
      const cmd = walkToward(state, node.x, node.y);
      const d = Math.hypot(node.x - p.x, node.y - p.y);
      cmd.interactHeld = d < 70;
      if (world.step(STEP, cmd) & EVENT_OVER) break;
      // Stop once the player is visibly mid-gather with a full-ish inventory.
      if (state.gathered >= 2 && p.gatherProgress > 0.3) break;
    }
    // Keep gathering a moment longer so the progress ring shows.
    for (let index = 0; index < 0.5 / STEP; index += 1) {
      const node = state.player.gatherTarget;
      if (!node) break;
      world.step(STEP, { mx: 0, my: 0, interactHeld: true });
      if (state.player.gatherProgress > 0.45) break;
    }
    return { screen: SCREEN_PLAY, best: 2 };
  }

  // end: deep night on day two — wolves closing on the player by the fire.
  world.setTime(2, 0.74);
  world.give('wood', 9);
  world.give('stone', 5);
  world.give('berry', 2);
  world.give('fiber', 6);
  const p = state.player;
  world.placeStructure('campfire', p.x + 70, p.y + 40);
  world.placeStructure('spikes', p.x - 120, p.y + 90);
  state.built = 2;
  world.spawnWolfAt(p.x + 420, p.y - 200);
  world.spawnWolfAt(p.x - 430, p.y + 120);
  world.spawnWolfAt(p.x + 180, p.y + 430);
  // Let the wolves run in briefly so they are on screen, closing in, but
  // still spread out around the player — not yet stacked on the campfire.
  for (let index = 0; index < 1.6 / STEP; index += 1) {
    if (world.step(STEP, {}) & EVENT_OVER) break;
  }
  const over = state.lost;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: 2 };
}
