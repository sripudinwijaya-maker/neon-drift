// Keyboard and pointer input. Held keys give a steering vector; one-shot presses (start or
// restart, pause) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. The mouse steers too: move it and the ship
// follows the pointer when no key is held.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let activity = false;
  // The pointer's position in playfield coordinates, or null until the mouse moves.
  let pointer = null;

  function toField(clientX, clientY) {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const ox = (window.innerWidth - FIELD.width * scale) / 2;
    const oy = (window.innerHeight - FIELD.height * scale) / 2;
    return { x: (clientX - ox) / scale, y: (clientY - oy) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code) || RIGHT.has(event.code) || UP.has(event.code) || DOWN.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    activity = true;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  target.addEventListener('pointermove', (event) => {
    pointer = toField(event.clientX, event.clientY);
  });
  target.addEventListener('pointerdown', (event) => {
    pointer = toField(event.clientX, event.clientY);
    actions |= ACTION_CONFIRM;
    activity = true;
  });

  function has(codeSet) {
    for (const code of held) if (codeSet.has(code)) return true;
    return false;
  }

  return {
    /** The steering vector from the held keys, each component in -1..1. */
    keys() {
      const dx = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
      const dy = (has(DOWN) ? 1 : 0) - (has(UP) ? 1 : 0);
      return { dx, dy };
    },
    /** Where the pointer is in playfield coordinates, or null. */
    pointerTarget() {
      return pointer;
    },
    /** True once since the last call, when a key or click happened: the audio unlock signal. */
    takeActivity() {
      const taken = activity;
      activity = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
