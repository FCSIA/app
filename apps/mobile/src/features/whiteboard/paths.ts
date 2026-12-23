import { getStroke } from "perfect-freehand";
import { boundsCenter, elementBounds, type BoardElement, type BoardPoint } from "./elements";

const round = (value: number) => Math.round(value * 100) / 100;
const at = ([x, y]: BoardPoint) => `${round(x)} ${round(y)}`;
const middle = ([ax, ay]: BoardPoint, [bx, by]: BoardPoint): BoardPoint => [(ax + bx) / 2, (ay + by) / 2];

/** The pen's filled outline, with the same stroke settings Excalidraw uses. */
export function freedrawPath(element: BoardElement) {
  const points = element.points?.length ? element.points : ([[0, 0]] as const);
  const input = element.simulatePressure
    ? points.map(([x, y]) => [x, y])
    : points.map(([x, y], index) => [x, y, element.pressures?.[index] ?? 0.5]);
  const outline = getStroke(input, {
    simulatePressure: element.simulatePressure ?? true,
    size: element.strokeWidth * 4.25,
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    easing: (t) => Math.sin((t * Math.PI) / 2),
    last: true,
  }).map(([x, y]) => [x! + element.x, y! + element.y] as const);
  if (!outline.length) return "";
  const curves = outline.map((point, index) => `${at(point)} ${at(middle(point, outline[(index + 1) % outline.length]!))}`);
  return `M ${at(outline[0]!)} Q ${curves.join(" ")} Z`;
}

/** A line through every point, curved when the element is rounded. */
export function linearPath(element: BoardElement) {
  const points = (element.points ?? []).map(([x, y]) => [x + element.x, y + element.y] as const);
  if (points.length < 2) return "";
  if (!element.roundness || points.length === 2) return `M ${points.map(at).join(" L ")}`;
  let path = `M ${at(points[0]!)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const before = points[Math.max(0, i - 1)]!;
    const from = points[i]!;
    const to = points[i + 1]!;
    const after = points[Math.min(points.length - 1, i + 2)]!;
    const leave: BoardPoint = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6];
    const arrive: BoardPoint = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6];
    path += ` C ${at(leave)} ${at(arrive)} ${at(to)}`;
  }
  return path;
}

export function diamondPath(element: BoardElement) {
  const { x, y, width, height } = elementBounds(element);
  const corners: BoardPoint[] = [[x + width / 2, y], [x + width, y + height / 2], [x + width / 2, y + height], [x, y + height / 2]];
  if (!element.roundness) return `M ${corners.map(at).join(" L ")} Z`;
  // Round each corner over a quarter of the edges that meet there.
  const toward = (from: BoardPoint, to: BoardPoint): BoardPoint => [from[0] + (to[0] - from[0]) / 5, from[1] + (to[1] - from[1]) / 5];
  const parts = corners.map((corner, index) => {
    const previous = corners[(index + 3) % 4]!;
    const next = corners[(index + 1) % 4]!;
    return `${index ? "L" : "M"} ${at(toward(corner, previous))} Q ${at(corner)} ${at(toward(corner, next))}`;
  });
  return `${parts.join(" ")} Z`;
}

/** Excalidraw's corner radius: a quarter of the short side, up to a fixed cap. */
export function cornerRadius(element: BoardElement) {
  if (!element.roundness) return 0;
  const side = Math.min(element.width, element.height);
  return element.roundness.type === 3 ? Math.min(element.roundness.value ?? 32, side * 0.25) : side * 0.25;
}

export type Arrowhead = { path: string; filled: boolean };

/** The mark at one end of a line, or null when that end is plain. */
export function arrowhead(element: BoardElement, end: "start" | "end"): Arrowhead | null {
  const kind = end === "start" ? element.startArrowhead : element.endArrowhead;
  const points = element.points;
  if (!kind || !points || points.length < 2) return null;
  const tip = end === "start" ? points[0]! : points[points.length - 1]!;
  const neighbor = end === "start" ? points[1]! : points[points.length - 2]!;
  const length = Math.hypot(tip[0] - neighbor[0], tip[1] - neighbor[1]);
  if (!length) return null;
  const [ux, uy] = [(tip[0] - neighbor[0]) / length, (tip[1] - neighbor[1]) / length];
  const x = tip[0] + element.x;
  const y = tip[1] + element.y;
  const triangle = kind.startsWith("triangle") || kind.startsWith("diamond");
  const size = Math.min(triangle ? 15 : 30, length / 2);
  const wing = (degrees: number): BoardPoint => {
    const radians = (degrees * Math.PI) / 180;
    return [
      x - size * (ux * Math.cos(radians) - uy * Math.sin(radians)),
      y - size * (uy * Math.cos(radians) + ux * Math.sin(radians)),
    ];
  };
  const filled = !kind.endsWith("outline");
  if (triangle) return { path: `M ${at(wing(-25))} L ${at([x, y])} L ${at(wing(25))} Z`, filled };
  if (kind === "dot" || kind.startsWith("circle")) {
    const r = round(Math.min(7.5, size / 2));
    return { path: `M ${at([x - r, y])} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`, filled };
  }
  if (kind === "bar") {
    const half = Math.min(10, size);
    return { path: `M ${at([x - uy * half, y + ux * half])} L ${at([x + uy * half, y - ux * half])}`, filled: false };
  }
  return { path: `M ${at(wing(-20))} L ${at([x, y])} L ${at(wing(20))}`, filled: false };
}

export function rotationTransform(element: BoardElement) {
  if (!element.angle) return undefined;
  const [x, y] = boundsCenter(elementBounds(element));
  return `rotate(${round((element.angle * 180) / Math.PI)} ${round(x)} ${round(y)})`;
}
