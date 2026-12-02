// Keyboard + mouse input for Sunset Ridge GP.
// The game is played with keyboard (drive) and mouse (menus); this module
// owns the key set and the click queue, and translates them into the
// driving input the race step consumes.

const DRIVE_KEYS = {
  ArrowUp: 'throttle',
  KeyW: 'throttle',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
};

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    pressed: new Set(), // keys pressed since last read (edge-triggered)
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(e.code);
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
  const toLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toLocal(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toLocal(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.clicked = true;
    input.mouse.clickX = p.x;
    input.mouse.clickY = p.y;
  });
  return input;
}

// Driving input for this frame: throttle/brake 0..1, steer -1..1, drift.
export function readDriveInput(input) {
  const down = (code) => input.keys.has(code);
  return {
    throttle: down('ArrowUp') || down('KeyW') ? 1 : 0,
    brake: down('ArrowDown') || down('KeyS') ? 1 : 0,
    steer: (down('ArrowLeft') || down('KeyA') ? -1 : 0) + (down('ArrowRight') || down('KeyD') ? 1 : 0),
    drift: down('Space'),
  };
}

// True once when the key goes down; call once per frame per key.
export function wasPressed(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

// True once when the mouse was clicked inside the rect; consumes the click.
export function clickedIn(input, rect) {
  if (!rect || !input.mouse.clicked) return false;
  const { clickX, clickY } = input.mouse;
  if (clickX >= rect.x && clickX <= rect.x + rect.w && clickY >= rect.y && clickY <= rect.y + rect.h) {
    input.mouse.clicked = false;
    return true;
  }
  return false;
}

export function consumeClick(input) {
  input.mouse.clicked = false;
}

export function clearPressed(input) {
  input.pressed.clear();
}
