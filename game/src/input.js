// Keyboard and mouse, read the same way every frame: the game asks what is held
// and what was just pressed, and the input object forgets the presses it hands out,
// so one click never fires twice. Arrows and Space never scroll the page.

import { KEYS } from './config.js';

export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_TACKLE = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;
export const ACTION_RESTART = 32;
export const ACTION_MUTE = 64;
export const ACTION_SWITCH = 128;

/** Wire the keyboard and the mouse to a canvas and hand the game their state. */
export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseIn = false;
  let clicked = false;
  let clickedButton = 0;
  let shootHeld = false;
  let shootReleased = false;

  function codeOf(event) {
    return event.code;
  }

  function onKeyDown(event) {
    if (KEYS.up.includes(event.code) || KEYS.down.includes(event.code)
      || KEYS.left.includes(event.code) || KEYS.right.includes(event.code)
      || KEYS.shoot.includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(codeOf(event));
    held.add(codeOf(event));
  }

  function onKeyUp(event) {
    held.delete(codeOf(event));
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseIn = true;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    clicked = true;
    clickedButton = event.button;
    if (event.button === 0) shootHeld = true;
    event.preventDefault();
  }

  function onMouseUp(event) {
    if (event.button === 0) {
      shootHeld = false;
      shootReleased = true;
    }
  }

  function onBlur() {
    held.clear();
    shootHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mouseleave', () => {
    mouseIn = false;
  });

  function anyHeld(codes) {
    return codes.some((code) => held.has(code));
  }

  function anyPressed(codes) {
    return codes.some((code) => pressed.has(code));
  }

  return {
    /** The movement the player wants this frame, as a unit vector (or 0, 0). */
    direction() {
      const x = (anyHeld(KEYS.right) ? 1 : 0) - (anyHeld(KEYS.left) ? 1 : 0);
      const y = (anyHeld(KEYS.down) ? 1 : 0) - (anyHeld(KEYS.up) ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    get sprinting() {
      return anyHeld(KEYS.sprint);
    },
    get shootCharging() {
      return anyHeld(KEYS.shoot) || shootHeld;
    },
    get mouse() {
      return { x: mouseX, y: mouseY, inside: mouseIn };
    },
    /** True once for the frame a left click lands on the canvas. */
    takeClick() {
      if (!clicked) return null;
      clicked = false;
      return { x: mouseX, y: mouseY, button: clickedButton };
    },
    /** True once for the frame the left mouse button comes back up. */
    takeShootRelease() {
      if (!shootReleased) return false;
      shootReleased = false;
      return true;
    },
    /** One-shot actions since the last call; each is handed out at most once. */
    takeActions() {
      let actions = 0;
      if (anyPressed(KEYS.pass)) actions |= ACTION_PASS;
      if (anyPressed(KEYS.shoot)) actions |= ACTION_SHOOT;
      if (anyPressed(KEYS.tackle)) actions |= ACTION_TACKLE;
      if (anyPressed(KEYS.pause)) actions |= ACTION_PAUSE;
      if (anyPressed(KEYS.confirm)) actions |= ACTION_CONFIRM;
      if (anyPressed(KEYS.restart)) actions |= ACTION_RESTART;
      if (anyPressed(KEYS.mute)) actions |= ACTION_MUTE;
      if (pressed.has('KeyQ')) actions |= ACTION_SWITCH;
      pressed.clear();
      return actions;
    },
  };
}
