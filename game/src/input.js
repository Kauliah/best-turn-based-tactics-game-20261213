// input.js — mouse and keyboard, translated into game intents.
// The game logic lives in main.js; this file only decides what a click
// or a key press means: a tile, a button, or a command.

import { BOARD_X, BOARD_Y, TILE, BOARD_W, BOARD_H, CANVAS_W, CANVAS_H, clamp } from "./config.js";

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * CANVAS_W,
    y: ((event.clientY - rect.top) / rect.height) * CANVAS_H,
  };
}

export function pointToTile(point) {
  const x = Math.floor((point.x - BOARD_X) / TILE);
  const y = Math.floor((point.y - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return { x, y };
}

export function buttonAt(ui, point) {
  for (let i = ui.buttons.length - 1; i >= 0; i--) {
    const b = ui.buttons[i];
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
      return b;
    }
  }
  return null;
}

export function attachInput(canvas, ui, api) {
  canvas.addEventListener("mousemove", (event) => {
    const point = canvasPoint(canvas, event);
    api.onHover(pointToTile(point), point);
  });

  canvas.addEventListener("mouseleave", () => api.onHover(null, null));

  canvas.addEventListener("click", (event) => {
    canvas.focus();
    const point = canvasPoint(canvas, event);
    const button = buttonAt(ui, point);
    if (button) {
      if (!button.disabled) api.onButton(button.id);
      return;
    }
    const tile = pointToTile(point);
    if (tile) api.onTile(tile.x, tile.y);
  });

  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    api.onCommand("cancel");
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key;
    const lower = key.toLowerCase();
    const cursor = ui.cursor || { x: 0, y: 0 };
    const moveCursor = (dx, dy) => {
      event.preventDefault();
      api.onCursor(
        clamp(cursor.x + dx, 0, BOARD_W - 1),
        clamp(cursor.y + dy, 0, BOARD_H - 1)
      );
    };

    if (key === "ArrowLeft" || lower === "a") moveCursor(-1, 0);
    else if (key === "ArrowRight" || lower === "d") moveCursor(1, 0);
    else if (key === "ArrowUp" || lower === "w") moveCursor(0, -1);
    else if (key === "ArrowDown" || lower === "s") moveCursor(0, 1);
    else if (key === "Enter" || key === " ") {
      event.preventDefault();
      api.onCommand("confirm");
    } else if (key === "Escape") api.onCommand("cancel");
    else if (key === "Tab") {
      event.preventDefault();
      api.onCommand("inspect");
    } else if (lower === "e") api.onCommand("end");
    else if (lower === "h") api.onCommand("help");
    else if (lower === "m") api.onCommand("mute");
    else if (lower === "r") api.onCommand("restart");
    else if (key === "1") api.onCommand("attack");
    else if (key === "2") api.onCommand("ability");
  });
}
