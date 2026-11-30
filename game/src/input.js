// Keyboard and pointer input for Ember Hollow.
// Held keys give a movement vector; one-shot presses (interact tap, attack,
// build menu, pause, consume slots) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice.
// The mouse position is kept in screen pixels and converted by the renderer
// (the main loop asks input for the world-space click target when it attacks).
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_INTERACT = 4;
export const ACTION_ATTACK = 8;
export const ACTION_BUILD = 16;
export const ACTION_SLOT1 = 32;
export const ACTION_SLOT2 = 64;
export const ACTION_SLOT3 = 128;
export const ACTION_SLOT4 = 256;
export const ACTION_CRAFT_BANDAGE = 512;
export const ACTION_CRAFT_COOKED = 1024;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const INTERACT = new Set(['KeyE']);
const BUILD = new Set(['KeyB']);
const SLOTS = { Digit1: ACTION_SLOT1, Digit2: ACTION_SLOT2, Digit3: ACTION_SLOT3, Digit4: ACTION_SLOT4 };
const CRAFT = { KeyQ: ACTION_CRAFT_BANDAGE, KeyC: ACTION_CRAFT_COOKED };

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, down: false };

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (INTERACT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_INTERACT;
    } else if (BUILD.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD;
    } else if (SLOTS[event.code] !== undefined) {
      if (!event.repeat) actions |= SLOTS[event.code];
    } else if (CRAFT[event.code] !== undefined) {
      if (!event.repeat) actions |= CRAFT[event.code];
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.clear();
    mouse.down = false;
  });

  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, down: mouse.down };
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, down: true };
    actions |= ACTION_ATTACK;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    mouse = { x: mouse.x, y: mouse.y, down: false };
  });

  function hasAny(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Movement vector, each component -1, 0 or 1, normalised by the caller. */
    move() {
      return {
        x: (hasAny(RIGHT) ? 1 : 0) - (hasAny(LEFT) ? 1 : 0),
        y: (hasAny(DOWN) ? 1 : 0) - (hasAny(UP) ? 1 : 0),
      };
    },
    /** Is E (gather) currently held down? */
    interactHeld() {
      return held.has('KeyE');
    },
    /** Mouse position in canvas CSS pixels. */
    mouse() {
      return mouse;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
