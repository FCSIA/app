import type { BoardBounds, BoardPoint } from "./elements";

/** Board coordinates to screen points: `screen = (board + offset) * zoom`. */
export type Viewport = { x: number; y: number; zoom: number };
export type ViewSize = { width: number; height: number };

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;
/** The website opens boards with its top left corner at zero, so new drawings start in the middle of its canvas. */
const EMPTY_CENTER = { x: 400, y: 340 };

export function toBoard(viewport: Viewport, [x, y]: BoardPoint): BoardPoint {
  return [x / viewport.zoom - viewport.x, y / viewport.zoom - viewport.y];
}

export function toScreen(viewport: Viewport, [x, y]: BoardPoint): BoardPoint {
  return [(x + viewport.x) * viewport.zoom, (y + viewport.y) * viewport.zoom];
}

/** Keeps the board point that was under `from` under `to` while zooming. */
export function pinchViewport(start: Viewport, from: BoardPoint, to: BoardPoint, scale: number): Viewport {
  // A large board can open already smaller than the usual limit.
  const zoom = Math.min(MAX_ZOOM, Math.max(Math.min(MIN_ZOOM, start.zoom), start.zoom * scale));
  const [boardX, boardY] = toBoard(start, from);
  return { zoom, x: to[0] / zoom - boardX, y: to[1] / zoom - boardY };
}

/** Centers `bounds` with a margin, without enlarging small drawings. */
export function fitViewport(bounds: BoardBounds | null, size: ViewSize, padding: number): Viewport {
  if (!bounds) return { x: size.width / 2 - EMPTY_CENTER.x, y: size.height / 2 - EMPTY_CENTER.y, zoom: 1 };
  const zoom = Math.min(
    1,
    (size.width - padding * 2) / Math.max(1, bounds.width),
    (size.height - padding * 2) / Math.max(1, bounds.height),
  );
  return {
    zoom,
    x: size.width / zoom / 2 - (bounds.x + bounds.width / 2),
    y: size.height / zoom / 2 - (bounds.y + bounds.height / 2),
  };
}
