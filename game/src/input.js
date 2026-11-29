// Keyboard and pointer input. Held keys are not needed here; one-shot presses (start,
// pause, mute, undo, drive, tool select, rotate) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice. Pointer
// positions are converted to 1280x720 field coordinates with the same fit math the renderer
// uses, so a click lands where the player sees it.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_UNDO = 8;
export const ACTION_SANDBOX = 16;
export const ACTION_GRAVITY = 32;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const UNDO = new Set(['KeyZ']);
const SANDBOX = new Set(['KeyS']);
const GRAVITY = new Set(['KeyG']);
const ROTATE = new Set(['KeyR']);

export function createInput(target) {
  let actions = 0;
  let rotateSteps = 0;
  let toolKey = null;
  const pointer = { x: 0, y: 0, down: false, downX: 0, downY: 0, clicked: false, released: false, releasedX: 0, releasedY: 0 };

  function toField(clientX, clientY) {
    const rect = target.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (UNDO.has(event.code)) {
      if (!event.repeat) actions |= ACTION_UNDO;
    } else if (SANDBOX.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SANDBOX;
    } else if (GRAVITY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_GRAVITY;
    } else if (ROTATE.has(event.code)) {
      if (!event.repeat) rotateSteps += 1;
    } else if (/^Digit[1-9]$/.test(event.code)) {
      toolKey = event.code.slice(5);
    } else {
      return;
    }
    event.preventDefault();
  });

  target.addEventListener('pointerdown', (event) => {
    const p = toField(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.downX = p.x;
    pointer.downY = p.y;
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener('pointermove', (event) => {
    const p = toField(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  target.addEventListener('pointerup', (event) => {
    const p = toField(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = false;
    pointer.released = true;
    pointer.releasedX = p.x;
    pointer.releasedY = p.y;
  });
  target.addEventListener('pointercancel', () => {
    pointer.down = false;
  });

  return {
    pointer,
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeRotate() {
      const taken = rotateSteps;
      rotateSteps = 0;
      return taken;
    },
    takeToolKey() {
      const taken = toolKey;
      toolKey = null;
      return taken;
    },
    /** True once after a pointer-up; the release point is in releasedX/releasedY. */
    takeRelease() {
      const taken = pointer.released;
      pointer.released = false;
      return taken;
    },
  };
}
