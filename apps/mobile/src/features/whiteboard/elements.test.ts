import { describe, expect, it } from "vitest";
import {
  attachedElements,
  drawnElement,
  elementAt,
  elementBounds,
  erasedElements,
  resizeElement,
  revise,
  sceneBounds,
  sortElements,
  textElement,
  topIndex,
  type BoardElement,
} from "./elements";
import { arrowhead, diamondPath, freedrawPath, linearPath } from "./paths";
import { fitViewport, pinchViewport, toBoard, toScreen } from "./viewport";

const style = { strokeColor: "#1e1e1e", strokeWidth: 2, filled: false };
const rectangle = (index = "a0", filled = false) =>
  drawnElement("rectangle", [[100, 80], [0, 0]], { ...style, filled }, index);

describe("drawing", () => {
  it("normalizes a shape dragged up and to the left", () => {
    expect(rectangle()).toMatchObject({ x: 0, y: 0, width: 100, height: 80, version: 1 });
  });

  it("stores a pen stroke relative to its first point", () => {
    const stroke = drawnElement("freedraw", [[10, 10], [5, 30], [20, 20]], style, "a0");
    expect(stroke.points).toEqual([[0, 0], [-5, 20], [10, 10]]);
    expect(elementBounds(stroke)).toEqual({ x: 5, y: 10, width: 15, height: 20 });
  });

  it("draws every shape as a path without broken numbers", () => {
    const path = [[0, 0], [40, 10], [60, 50]] as const;
    const arrow = drawnElement("arrow", path, style, "a0");
    const paths = [
      freedrawPath(drawnElement("freedraw", path, style, "a0")),
      freedrawPath(drawnElement("freedraw", [[3, 3], [3.0001, 3.0001]], style, "a0")),
      linearPath(arrow),
      linearPath({ ...arrow, points: path, roundness: { type: 2 } }),
      diamondPath(drawnElement("diamond", path, style, "a0")),
      arrowhead(arrow, "end")!.path,
      ...["triangle", "dot", "bar"].map((endArrowhead) => arrowhead({ ...arrow, endArrowhead }, "end")!.path),
    ];
    for (const drawn of paths) expect(drawn).toMatch(/^M [-\d. LQCaZM]+$/);
    expect(arrowhead(arrow, "start")).toBeNull();
  });
});

describe("order", () => {
  it("puts each new shape above the last", () => {
    const elements: BoardElement[] = [];
    for (let i = 0; i < 80; i += 1) elements.push(rectangle(topIndex(elements)));
    expect(sortElements([...elements].reverse()).map(({ id }) => id)).toEqual(elements.map(({ id }) => id));
  });
});

describe("touch", () => {
  it("finds the outline of an empty shape, and its inside only when asked", () => {
    const shape = rectangle();
    expect(elementAt([shape], [100, 40], 5, false)).toBe(shape);
    expect(elementAt([shape], [50, 40], 5, false)).toBeNull();
    expect(elementAt([shape], [50, 40], 5, true)).toBe(shape);
    expect(elementAt([{ ...shape, locked: true }], [100, 40], 5, true)).toBeNull();
  });

  it("prefers a line under an empty shape to the shape's inside", () => {
    const line = drawnElement("line", [[20, 40], [80, 40]], style, "a0");
    expect(elementAt([line, rectangle("a1")], [50, 42], 5, true)).toBe(line);
  });

  it("follows rotation", () => {
    const bar = { ...drawnElement("rectangle", [[0, 45], [100, 55]], { ...style, filled: true }, "a0"), angle: Math.PI / 2 };
    expect(elementAt([bar], [50, 95], 2, false)).toBe(bar);
    expect(elementAt([bar], [95, 50], 2, false)).toBeNull();
    const bounds = sceneBounds([bar])!;
    expect(bounds.height).toBeGreaterThan(bounds.width);
  });
});

describe("related shapes", () => {
  const box = rectangle();
  const label = { ...textElement("Hi", [10, 10], { width: 20, height: 20 }, style, "a1"), containerId: box.id };
  const grouped = { ...rectangle("a2"), groupIds: ["g"] };
  const partner = { ...rectangle("a3"), groupIds: ["g"] };

  it("moves a shape with its label and its group", () => {
    const all = [box, label, grouped, partner];
    expect(attachedElements(all, box)).toEqual([box, label]);
    expect(attachedElements(all, label)).toEqual([box, label]);
    expect(attachedElements(all, grouped)).toEqual([grouped, partner]);
  });

  it("erases a shape with its label, but a label alone", () => {
    expect(erasedElements([box, label], box)).toEqual([box, label]);
    expect(erasedElements([box, label], label)).toEqual([label]);
  });
});

describe("changes", () => {
  it("always produces a newer version", () => {
    const shape = rectangle();
    expect(revise(shape, { x: 5 })).toMatchObject({ id: shape.id, x: 5, version: 2 });
  });

  it("keeps the top-left corner still while resizing a stroke", () => {
    const stroke = drawnElement("freedraw", [[10, 10], [5, 30], [20, 20]], style, "a0");
    const resized = { ...stroke, ...resizeElement(stroke, 30, 40) };
    expect(elementBounds(resized)).toEqual({ x: 5, y: 10, width: 30, height: 40 });
  });

  it("scales text by its width", () => {
    const text = textElement("Hello", [0, 0], { width: 50, height: 20 }, style, "a0");
    expect(resizeElement(text, 100, 999)).toEqual({ width: 100, height: 40, fontSize: 48 });
  });
});

describe("viewport", () => {
  it("converts to the board and back", () => {
    const viewport = { x: 12, y: -7, zoom: 1.5 };
    expect(toScreen(viewport, toBoard(viewport, [30, 60]))).toEqual([30, 60]);
  });

  it("keeps the pinched point under the fingers", () => {
    const start = { x: 0, y: 0, zoom: 1 };
    const next = pinchViewport(start, [50, 50], [80, 40], 2);
    expect(toScreen(next, toBoard(start, [50, 50]))).toEqual([80, 40]);
    expect(pinchViewport(start, [0, 0], [0, 0], 1000).zoom).toBe(5);
  });

  it("centers a drawing without enlarging it", () => {
    const viewport = fitViewport({ x: 100, y: 100, width: 50, height: 50 }, { width: 300, height: 300 }, 20);
    expect(viewport.zoom).toBe(1);
    expect(toScreen(viewport, [125, 125])).toEqual([150, 150]);
    expect(fitViewport({ x: 0, y: 0, width: 1000, height: 10 }, { width: 300, height: 300 }, 50).zoom).toBe(0.2);
  });
});
