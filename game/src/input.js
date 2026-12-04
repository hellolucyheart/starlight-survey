// Keyboard and mouse input, read once a frame. Keys set a thrust vector and
// one-frame action pulses; a click on the canvas sets a navigation target in
// world coordinates (the main loop converts it) or scans a nearby planet.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;
export const ACTION_UPGRADE_1 = 16;
export const ACTION_UPGRADE_2 = 32;
export const ACTION_UPGRADE_3 = 64;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyE: ACTION_SCAN,
  KeyM: ACTION_MUTE,
  Digit1: ACTION_UPGRADE_1,
  Digit2: ACTION_UPGRADE_2,
  Digit3: ACTION_UPGRADE_3,
  Numpad1: ACTION_UPGRADE_1,
  Numpad2: ACTION_UPGRADE_2,
  Numpad3: ACTION_UPGRADE_3,
};

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;
  let mouse = { x: 0, y: 0, inside: false };

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action !== undefined) {
      actions |= action;
      event.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, inside: true };
  }

  function onMouseLeave() {
    mouse.inside = false;
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('click', onClick);

  /** Thrust direction from held keys, -1..1 on each axis. */
  function direction() {
    let tx = 0;
    let ty = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) tx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) tx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ty -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ty += 1;
    if (tx !== 0 && ty !== 0) {
      tx *= Math.SQRT1_2;
      ty *= Math.SQRT1_2;
    }
    return { tx, ty };
  }

  /** One-frame actions since the last call (confirm, pause, scan, mute, upgrades). */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** The last click since the last call, in canvas pixels, or null. */
  function takeClick() {
    const taken = click;
    click = null;
    return taken;
  }

  function mousePosition() {
    return mouse;
  }

  return { direction, takeActions, takeClick, mousePosition };
}
