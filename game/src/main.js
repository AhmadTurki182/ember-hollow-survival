// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over, with a build menu over play.
// ?seed=N fixes the clearing. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILT, EVENT_CRAFT, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_OVER, EVENT_WIN, EVENT_WOLF_DIED } from './world.js';
import { ACTION_ATTACK, ACTION_BUILD, ACTION_CONFIRM, ACTION_CRAFT_BANDAGE, ACTION_CRAFT_COOKED, ACTION_PAUSE, ACTION_SLOT1, ACTION_SLOT2, ACTION_SLOT3, ACTION_SLOT4, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let wasNight = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and the big events.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    wasNight = false;
    announce('Playing. Survive 5 days, then build the signal pyre.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    if (world.state.won) {
      audio.win();
      announce(`Rescued! You survived ${world.state.day} days.`);
    } else {
      audio.lose();
      announce(`The hollow keeps you. You ${world.state.loseReason} on day ${world.state.day}.`);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) audio.gather();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hit! Health ${Math.ceil(world.state.player.health)}.`);
    }
    if (events & EVENT_WOLF_DIED) audio.wolfDie();
    if (events & EVENT_BUILT) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_WIN) endGame();
  }

  function buildCommand(actions) {
    const move = input.move();
    const cmd = { mx: move.x, my: move.y, interactHeld: input.interactHeld() };
    // Click (or Space) swings the axe toward the mouse.
    if (actions & ACTION_ATTACK) {
      const m = input.mouse();
      const w = renderer.screenToWorld(m.x, m.y);
      const p = world.state.player;
      const dx = w.x - p.x;
      const dy = w.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        p.faceX = dx / d;
        p.faceY = dy / d;
      }
      cmd.attack = true;
    }
    if (actions & ACTION_BUILD) cmd.buildToggle = true;
    if (world.state.buildMenu) {
      // While the build menu is open, 1-4 pick what to build.
      if (actions & ACTION_SLOT1) cmd.buildChoice = 0;
      else if (actions & ACTION_SLOT2) cmd.buildChoice = 1;
      else if (actions & ACTION_SLOT3) cmd.buildChoice = 2;
      else if (actions & ACTION_SLOT4) cmd.buildChoice = 3;
    } else {
      // Otherwise 1-4 are quick actions: eat, bandage, roast, build menu.
      if (actions & ACTION_SLOT1) cmd.consume = 0;
      else if (actions & ACTION_SLOT2) cmd.craft = 'bandage';
      else if (actions & ACTION_SLOT3) cmd.craft = 'cooked';
      else if (actions & ACTION_SLOT4) cmd.buildToggle = true;
    }
    if (actions & ACTION_CRAFT_BANDAGE) cmd.craft = 'bandage';
    if (actions & ACTION_CRAFT_COOKED) cmd.craft = 'cooked';
    return cmd;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & (ACTION_CONFIRM | ACTION_ATTACK)) audio.unlock();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY && screen !== SCREEN_PAUSED) return;
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { ambient: true });
      return;
    }
    const actions = input.takeActions();
    const events = world.step(STEP, buildCommand(actions));
    const night = world.isNight();
    if (night && !wasNight) audio.night();
    wasNight = night;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Hollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
