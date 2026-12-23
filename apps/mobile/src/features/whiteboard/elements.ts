import { generateKeyBetween } from "fractional-indexing";
import type { WhiteboardElementType } from "~/apps/shared/chat/whiteboard-limits";

/**
 * Whiteboard drawings are stored as Excalidraw elements, which the website
 * edits directly. These helpers read and write that format without Excalidraw,
 * so a board looks and behaves the same from either app.
 */
export type BoardPoint = readonly [number, number];

export type BoardElement = {
  id: string;
  type: WhiteboardElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: string;
  strokeWidth: number;
  strokeStyle: string;
  opacity: number;
  roundness: { type: number; value?: number } | null;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  index?: string | null;
  locked?: boolean;
  groupIds?: readonly string[];
  frameId?: string | null;
  points?: readonly BoardPoint[];
  pressures?: readonly number[];
  simulatePressure?: boolean;
  text?: string;
  originalText?: string;
  fontSize?: number;
  fontFamily?: number;
  textAlign?: string;
  lineHeight?: number;
  containerId?: string | null;
  startArrowhead?: string | null;
  endArrowhead?: string | null;
  name?: string | null;
};

export type BoardBounds = { x: number; y: number; width: number; height: number };

export type ShapeType = "line" | "arrow" | "rectangle" | "diamond" | "ellipse";
export type DrawnType = ShapeType | "freedraw";

export type BoardStyle = { strokeColor: string; strokeWidth: number; filled: boolean };

/** Helvetica in Excalidraw's font table: the one face both apps have. */
const FONT_HELVETICA = 2;
const HELVETICA_LINE_HEIGHT = 1.15;
export const TEXT_SIZE = 24;

const ID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

function newId() {
  return Array.from({ length: 21 }, () => ID_ALPHABET[Math.floor(Math.random() * 64)]).join("");
}

export function newNonce() {
  return Math.floor(Math.random() * 2 ** 31);
}

export function parseElement(data: string): BoardElement | null {
  try {
    const element = JSON.parse(data) as BoardElement;
    return Number.isFinite(element.x) && Number.isFinite(element.y) ? element : null;
  } catch {
    return null;
  }
}

/** Drawing order: by fractional index, then by id so every device agrees. */
export function sortElements(elements: Iterable<BoardElement>) {
  return Array.from(elements).sort((a, b) => {
    const left = a.index ?? "";
    const right = b.index ?? "";
    if (left !== right) return left < right ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** An index that draws above everything already on the board. */
export function topIndex(elements: Iterable<BoardElement>) {
  let last: string | null = null;
  for (const { index } of elements) if (index && (last === null || index > last)) last = index;
  try {
    return generateKeyBetween(last, null);
  } catch {
    // An index another client wrote incorrectly; the website repairs these.
    return `${last}V`;
  }
}

/** The same shape as a newer version, which is what makes every device adopt it. */
export function revise(element: BoardElement, changes: Partial<BoardElement>): BoardElement {
  return {
    ...element,
    ...changes,
    version: element.version + 1,
    versionNonce: newNonce(),
    ...({ updated: Date.now() } as object),
  };
}

function baseElement(type: WhiteboardElementType, style: BoardStyle, index: string) {
  return {
    id: newId(),
    type,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: style.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: style.strokeWidth,
    strokeStyle: "solid",
    // Clean outlines, so the website draws the same line the phone does.
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index,
    roundness: null,
    seed: newNonce(),
    version: 1,
    versionNonce: newNonce(),
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
  };
}

/** The shape drawn by dragging through `path`, in board coordinates. */
export function drawnElement(
  type: DrawnType,
  path: readonly BoardPoint[],
  style: BoardStyle,
  index: string,
): BoardElement {
  const [startX, startY] = path[0]!;
  const [endX, endY] = path[path.length - 1]!;
  const base = baseElement(type, style, index);
  if (type === "freedraw") {
    const points = path.map(([x, y]) => [x - startX, y - startY] as const);
    return {
      ...base,
      x: startX,
      y: startY,
      ...pointsSize(points),
      points,
      pressures: [],
      simulatePressure: true,
      ...({ lastCommittedPoint: points[points.length - 1] } as object),
    };
  }
  if (type === "line" || type === "arrow") {
    return {
      ...base,
      x: startX,
      y: startY,
      width: Math.abs(endX - startX),
      height: Math.abs(endY - startY),
      points: [[0, 0], [endX - startX, endY - startY]],
      startArrowhead: null,
      endArrowhead: type === "arrow" ? "arrow" : null,
      ...({
        lastCommittedPoint: null,
        startBinding: null,
        endBinding: null,
        ...(type === "arrow" ? { elbowed: false } : { polygon: false }),
      } as object),
    };
  }
  return {
    ...base,
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY),
    backgroundColor: style.filled ? fillFor(style.strokeColor) : "transparent",
    // Rectangles use Excalidraw's fixed corner radius, diamonds its proportional one.
    roundness: type === "rectangle" ? { type: 3 } : type === "diamond" ? { type: 2 } : null,
  };
}

/** The pale partner of each pen color, as the website's palette pairs them. */
const FILLS: Record<string, string> = {
  "#1e1e1e": "#e9ecef",
  "#e03131": "#ffc9c9",
  "#2f9e44": "#b2f2bb",
  "#1971c2": "#a5d8ff",
  "#f08c00": "#ffec99",
  "#9c36b5": "#eebefa",
};

export const BOARD_COLORS = [
  { value: "#1e1e1e", label: "Black" },
  { value: "#e03131", label: "Red" },
  { value: "#f08c00", label: "Orange" },
  { value: "#2f9e44", label: "Green" },
  { value: "#1971c2", label: "Blue" },
  { value: "#9c36b5", label: "Purple" },
] as const;

export const BOARD_WIDTHS = [
  { value: 1, label: "Thin" },
  { value: 2, label: "Medium" },
  { value: 4, label: "Thick" },
] as const;

export function fillFor(strokeColor: string) {
  return FILLS[strokeColor] ?? "#e9ecef";
}

export function textElement(
  text: string,
  at: BoardPoint,
  size: { width: number; height: number },
  style: BoardStyle,
  index: string,
): BoardElement {
  return {
    ...baseElement("text", style, index),
    x: at[0],
    y: at[1],
    ...size,
    ...textContent(text),
    fontSize: TEXT_SIZE,
    fontFamily: FONT_HELVETICA,
    textAlign: "left",
    lineHeight: HELVETICA_LINE_HEIGHT,
    containerId: null,
    ...({ verticalAlign: "top", autoResize: true } as object),
  };
}

export function textContent(text: string) {
  return { text, originalText: text };
}

function pointsSize(points: readonly BoardPoint[]) {
  const { width, height } = pointsBounds(points);
  return { width, height };
}

function pointsBounds(points: readonly BoardPoint[]): BoardBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return points.length ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : { x: 0, y: 0, width: 0, height: 0 };
}

/** The element's box before rotation. */
export function elementBounds(element: BoardElement): BoardBounds {
  if (!element.points?.length) {
    return { x: element.x, y: element.y, width: element.width, height: element.height };
  }
  const local = pointsBounds(element.points);
  return { ...local, x: element.x + local.x, y: element.y + local.y };
}

function rotate([x, y]: BoardPoint, [centerX, centerY]: BoardPoint, angle: number): BoardPoint {
  if (!angle) return [x, y];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    centerX + (x - centerX) * cos - (y - centerY) * sin,
    centerY + (x - centerX) * sin + (y - centerY) * cos,
  ];
}

export function boundsCenter(bounds: BoardBounds): BoardPoint {
  return [bounds.x + bounds.width / 2, bounds.y + bounds.height / 2];
}

/** The box around everything visible, or null for an empty board. */
export function sceneBounds(elements: readonly BoardElement[]): BoardBounds | null {
  const corners = elements.flatMap((element) => {
    const bounds = elementBounds(element);
    const center = boundsCenter(bounds);
    const pad = element.strokeWidth;
    return [
      [bounds.x - pad, bounds.y - pad],
      [bounds.x + bounds.width + pad, bounds.y - pad],
      [bounds.x - pad, bounds.y + bounds.height + pad],
      [bounds.x + bounds.width + pad, bounds.y + bounds.height + pad],
    ].map((corner) => rotate(corner as unknown as BoardPoint, center, element.angle));
  });
  return corners.length ? pointsBounds(corners) : null;
}

function segmentDistance([x, y]: BoardPoint, [ax, ay]: BoardPoint, [bx, by]: BoardPoint) {
  const lengthSquared = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / lengthSquared)) : 0;
  return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
}

function outlinePoints(element: BoardElement, { x, y, width, height }: BoardBounds): BoardPoint[] {
  if (element.type === "diamond") {
    return [[x + width / 2, y], [x + width, y + height / 2], [x + width / 2, y + height], [x, y + height / 2]];
  }
  if (element.type === "ellipse") {
    return Array.from({ length: 32 }, (_, step) => {
      const turn = (step / 32) * Math.PI * 2;
      return [x + (width / 2) * (1 + Math.cos(turn)), y + (height / 2) * (1 + Math.sin(turn))] as const;
    });
  }
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

function isInside([x, y]: BoardPoint, polygon: readonly BoardPoint[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [ax, ay] = polygon[i]!;
    const [bx, by] = polygon[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

type Hit = "ink" | "interior" | null;

function hitElement(element: BoardElement, point: BoardPoint, tolerance: number): Hit {
  const bounds = elementBounds(element);
  const local = rotate(point, boundsCenter(bounds), -element.angle);
  const reach = tolerance + element.strokeWidth;
  if (element.points?.length) {
    const points = element.points.map(([x, y]) => [x + element.x, y + element.y] as const);
    if (points.length === 1) return Math.hypot(local[0] - points[0]![0], local[1] - points[0]![1]) <= reach ? "ink" : null;
    for (let i = 1; i < points.length; i += 1) {
      if (segmentDistance(local, points[i - 1]!, points[i]!) <= reach) return "ink";
    }
    return null;
  }
  const outline = outlinePoints(element, bounds);
  for (let i = 0; i < outline.length; i += 1) {
    if (segmentDistance(local, outline[i]!, outline[(i + 1) % outline.length]!) <= reach) return "ink";
  }
  if (!isInside(local, outline)) return null;
  if (element.type === "frame") return null;
  return element.type === "text" || element.backgroundColor !== "transparent" ? "ink" : "interior";
}

/**
 * The topmost shape under a finger. Drawn lines win over the empty inside of
 * a shape, which only counts when `includeInterior` is set and nothing else is hit.
 */
export function elementAt(
  elements: readonly BoardElement[],
  point: BoardPoint,
  tolerance: number,
  includeInterior: boolean,
): BoardElement | null {
  let interior: BoardElement | null = null;
  for (let i = elements.length - 1; i >= 0; i -= 1) {
    const element = elements[i]!;
    if (element.locked) continue;
    const hit = hitElement(element, point, tolerance);
    if (hit === "ink") return element;
    if (hit === "interior") interior ??= element;
  }
  return includeInterior ? interior : null;
}

/** Everything that moves or disappears together with `element`: its label, group, or frame contents. */
export function attachedElements(elements: readonly BoardElement[], element: BoardElement): BoardElement[] {
  const root = element.containerId ? (elements.find(({ id }) => id === element.containerId) ?? element) : element;
  const groups = new Set(root.groupIds ?? []);
  const members = new Set(
    elements
      .filter((other) => other.id === root.id || other.frameId === root.id || other.groupIds?.some((id) => groups.has(id)))
      .map(({ id }) => id),
  );
  return elements.filter(({ id, containerId }) => members.has(id) || (!!containerId && members.has(containerId)));
}

/** What erasing `element` removes: itself and the label written inside it. */
export function erasedElements(elements: readonly BoardElement[], element: BoardElement): BoardElement[] {
  return elements.filter(({ id, containerId }) => id === element.id || containerId === element.id);
}

/** Resizes from the top-left corner. Text scales its letters and keeps its proportions. */
export function resizeElement(element: BoardElement, width: number, height: number): Partial<BoardElement> {
  const bounds = elementBounds(element);
  const nextWidth = Math.max(8, width);
  const nextHeight = Math.max(8, height);
  if (element.type === "text") {
    const scale = Math.max(0.25, nextWidth / Math.max(1, bounds.width));
    return {
      width: bounds.width * scale,
      height: bounds.height * scale,
      fontSize: (element.fontSize ?? TEXT_SIZE) * scale,
    };
  }
  if (!element.points) return { width: nextWidth, height: nextHeight };
  const scaleX = bounds.width > 1 ? nextWidth / bounds.width : 1;
  const scaleY = bounds.height > 1 ? nextHeight / bounds.height : 1;
  const points = element.points.map(([x, y]) => [x * scaleX, y * scaleY] as const);
  return {
    // The first point need not be the top-left corner, so keep that corner still.
    x: bounds.x - (bounds.x - element.x) * scaleX,
    y: bounds.y - (bounds.y - element.y) * scaleY,
    points,
    ...pointsSize(points),
  };
}
