// Keyboard and mouse input: WASD/arrows to walk, Shift to dash, click a
// corridor to pathfind-walk there, P pause, M mute, R restart the garden.

export function makeInput(canvas, handlers) {
  const input = {
    keys: new Set(),
    mouseX: 0, mouseY: 0,
    dashHeld() { return input.keys.has("shift"); },
    moveVector() {
      let dx = 0, dy = 0;
      if (input.keys.has("a") || input.keys.has("arrowleft")) dx -= 1;
      if (input.keys.has("d") || input.keys.has("arrowright")) dx += 1;
      if (input.keys.has("w") || input.keys.has("arrowup")) dy -= 1;
      if (input.keys.has("s") || input.keys.has("arrowdown")) dy += 1;
      if (dx !== 0 && dy !== 0) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
      return { dx, dy };
    },
  };

  const tracked = new Set([
    "w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift",
  ]);

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (tracked.has(key)) { input.keys.add(key); event.preventDefault(); }
    if (event.repeat) return;
    handlers.onAnyKey?.();
    if (key === "p" || key === "escape") handlers.onPause?.();
    if (key === "m") handlers.onMute?.();
    if (key === "r") handlers.onRestart?.();
    if (key === "enter" || key === " ") handlers.onConfirm?.();
    if (key === "h") handlers.onHelp?.();
  });
  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  window.addEventListener("blur", () => input.keys.clear());

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener("mousemove", (event) => {
    const p = toCanvas(event);
    input.mouseX = p.x; input.mouseY = p.y;
  });
  canvas.addEventListener("mousedown", (event) => {
    const p = toCanvas(event);
    handlers.onClick?.(p.x, p.y);
  });

  return input;
}
