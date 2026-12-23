import { memo, useRef, useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, G, Path, Rect, Text } from "react-native-svg";
import type { FunctionReturnType } from "convex/server";
import type { api } from "~/apps/convex/src/_generated/api";
import { cursorColor } from "~/apps/shared/chat/whiteboard-sync";
import { BoardShape, viewportTransform } from "./board-shapes";
import {
  attachedElements,
  drawnElement,
  elementAt,
  elementBounds,
  erasedElements,
  resizeElement,
  revise,
  topIndex,
  type BoardElement,
  type BoardPoint,
  type BoardStyle,
  type DrawnType,
} from "./elements";
import { pinchViewport, toBoard, toScreen, type Viewport, type ViewSize } from "./viewport";

export type BoardTool = "move" | "text" | "eraser" | DrawnType;

/** How far a finger may drift and still count as a tap. */
const TAP_SLOP = 6;
/** How close to a line a fingertip has to land, in screen points. */
const TOUCH_REACH = 12;
const HANDLE_REACH = 24;
const SELECTION_COLOR = "#f95b01";

type Gesture =
  | { kind: "draw"; type: DrawnType; path: BoardPoint[] }
  | { kind: "erase"; ids: Set<string> }
  | { kind: "tap"; element: BoardElement | null }
  | { kind: "drag"; elements: BoardElement[] }
  | { kind: "resize"; element: BoardElement }
  | { kind: "pan"; viewport: Viewport }
  | { kind: "pinch"; viewport: Viewport; center: BoardPoint; distance: number }
  /** Waiting for every finger to lift after a pinch. */
  | { kind: "done" };

type BoardCanvasProps = {
  elements: BoardElement[];
  viewport: Viewport;
  onViewportChange: (viewport: Viewport) => void;
  onResize: (size: ViewSize) => void;
  tool: BoardTool;
  style: BoardStyle;
  readOnly: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onCommit: (elements: BoardElement[]) => void;
  onText: (at: BoardPoint, existing: BoardElement | null) => void;
  onPointer: (at: BoardPoint, button: "up" | "down") => void;
  cursors: FunctionReturnType<typeof api.clubs.whiteboards.listCursors>;
};

const SettledShapes = memo(function SettledShapes({
  elements,
  lifted,
  viewport,
}: {
  elements: BoardElement[];
  /** Shapes being moved, resized, or erased, which the layer above draws. */
  lifted: ReadonlySet<string>;
  viewport: Viewport;
}) {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <G transform={viewportTransform(viewport)}>
        {elements.map((element) => (lifted.has(element.id) ? null : <BoardShape key={element.id} element={element} />))}
      </G>
    </Svg>
  );
});

const NOTHING_LIFTED: ReadonlySet<string> = new Set();

function touchPoints(event: GestureResponderEvent): BoardPoint[] {
  return event.nativeEvent.touches.map(({ locationX, locationY }) => [locationX, locationY]);
}

function pinchOf([first, second]: BoardPoint[]): { center: BoardPoint; distance: number } {
  return {
    center: [(first![0] + second![0]) / 2, (first![1] + second![1]) / 2],
    distance: Math.max(1, Math.hypot(first![0] - second![0], first![1] - second![1])),
  };
}

/** The drawing surface: one finger uses the tool, two fingers move and zoom. */
export function BoardCanvas({
  elements,
  viewport,
  onViewportChange,
  onResize,
  tool,
  style,
  readOnly,
  selectedId,
  onSelect,
  onCommit,
  onText,
  onPointer,
  cursors,
}: BoardCanvasProps) {
  const gesture = useRef<Gesture | null>(null);
  const start = useRef<BoardPoint>([0, 0]);
  const [draft, setDraft] = useState<BoardElement[]>([]);
  const [lifted, setLifted] = useState(NOTHING_LIFTED);
  const erasing = gesture.current?.kind === "erase";
  const selected = elements.find(({ id }) => id === selectedId) ?? null;

  const clearDraft = () => {
    setDraft([]);
    setLifted(NOTHING_LIFTED);
  };
  const lift = (next: BoardElement[]) => {
    setDraft(next);
    setLifted(new Set(next.map(({ id }) => id)));
  };
  const hit = (point: BoardPoint, includeInterior: boolean) =>
    elementAt(elements, point, TOUCH_REACH / viewport.zoom, includeInterior);

  const eraseAt = (current: Extract<Gesture, { kind: "erase" }>, point: BoardPoint) => {
    const target = hit(point, false);
    if (!target || current.ids.has(target.id)) return;
    for (const { id } of erasedElements(elements, target)) current.ids.add(id);
    lift(elements.filter(({ id }) => current.ids.has(id)));
  };

  const shapeFor = (current: Extract<Gesture, { kind: "draw" }>) =>
    drawnElement(current.type, current.path, style, topIndex(elements));

  const begin = (screen: BoardPoint) => {
    const point = toBoard(viewport, screen);
    start.current = screen;
    if (readOnly) {
      gesture.current = { kind: "pan", viewport };
      return;
    }
    onPointer(point, "down");
    if (tool === "eraser") {
      const current: Gesture = { kind: "erase", ids: new Set() };
      gesture.current = current;
      eraseAt(current, point);
    } else if (tool === "text") {
      gesture.current = { kind: "tap", element: hit(point, false) };
    } else if (tool === "move") {
      if (selected && !selected.angle) {
        const bounds = elementBounds(selected);
        const corner = toScreen(viewport, [bounds.x + bounds.width, bounds.y + bounds.height]);
        if (Math.hypot(corner[0] - screen[0], corner[1] - screen[1]) <= HANDLE_REACH) {
          gesture.current = { kind: "resize", element: selected };
          return;
        }
      }
      gesture.current = { kind: "tap", element: hit(point, true) };
    } else {
      const current: Gesture = { kind: "draw", type: tool, path: [point] };
      gesture.current = current;
      if (tool === "freedraw") setDraft([shapeFor(current)]);
    }
  };

  const handleStart = (event: GestureResponderEvent) => {
    const touches = touchPoints(event);
    if (touches.length === 1 && !gesture.current) begin(touches[0]!);
    else if (touches.length === 2 && gesture.current?.kind !== "done") {
      // A second finger means "move the board", so drop whatever the first began.
      clearDraft();
      gesture.current = { kind: "pinch", viewport, ...pinchOf(touches) };
    }
  };

  const handleMove = (event: GestureResponderEvent) => {
    const touches = touchPoints(event);
    let current = gesture.current;
    if (!current || touches.length === 0) return;
    if (current.kind === "pinch") {
      if (touches.length < 2) return;
      const { center, distance } = pinchOf(touches);
      onViewportChange(pinchViewport(current.viewport, current.center, center, distance / current.distance));
      return;
    }
    const screen = touches[0]!;
    const point = toBoard(viewport, screen);
    const [dx, dy] = [screen[0] - start.current[0], screen[1] - start.current[1]];
    if (!readOnly && current.kind !== "pan") onPointer(point, "down");

    if (current.kind === "tap") {
      if (Math.hypot(dx, dy) < TAP_SLOP) return;
      const target = tool === "move" ? current.element : null;
      current = target
        ? { kind: "drag", elements: attachedElements(elements, target) }
        : { kind: "pan", viewport };
      gesture.current = current;
      if (target) onSelect(target.id);
    }
    switch (current.kind) {
      case "pan":
        onViewportChange(pinchViewport(current.viewport, start.current, screen, 1));
        break;
      case "draw": {
        if (current.type === "freedraw") {
          const [lastX, lastY] = current.path[current.path.length - 1]!;
          if (Math.hypot(point[0] - lastX, point[1] - lastY) * viewport.zoom < 1.5) return;
          current.path.push(point);
        } else current.path = [current.path[0]!, point];
        setDraft([shapeFor(current)]);
        break;
      }
      case "erase":
        eraseAt(current, point);
        break;
      case "drag":
        lift(current.elements.map((element) => ({ ...element, x: element.x + dx / viewport.zoom, y: element.y + dy / viewport.zoom })));
        break;
      case "resize": {
        const bounds = elementBounds(current.element);
        const changes = resizeElement(current.element, bounds.width + dx / viewport.zoom, bounds.height + dy / viewport.zoom);
        lift([{ ...current.element, ...changes }]);
        break;
      }
    }
  };

  const handleEnd = (event: GestureResponderEvent) => {
    const current = gesture.current;
    const remaining = event.nativeEvent.touches.length;
    if (!current) return;
    if (remaining > 0) {
      if (current.kind === "pinch") gesture.current = { kind: "done" };
      return;
    }
    gesture.current = null;
    if (!readOnly) onPointer(toBoard(viewport, [event.nativeEvent.locationX, event.nativeEvent.locationY]), "up");

    if (current.kind === "draw") {
      if (current.type === "freedraw") {
        // A tap with the pen leaves a dot, which needs a second point to have a direction.
        const [x, y] = current.path[0]!;
        if (current.path.length === 1) current.path.push([x + 0.0001, y + 0.0001]);
        onCommit([shapeFor(current)]);
      } else {
        const shape = shapeFor(current);
        if (Math.hypot(shape.width, shape.height) * viewport.zoom >= TAP_SLOP) {
          onCommit([shape]);
          onSelect(shape.id);
        }
      }
    } else if (current.kind === "erase") {
      onCommit(elements.filter(({ id }) => current.ids.has(id)).map((element) => revise(element, { isDeleted: true })));
    } else if (current.kind === "drag" || current.kind === "resize") {
      const originals = new Map(elements.map((element) => [element.id, element]));
      onCommit(
        draft.flatMap((element) => {
          const original = originals.get(element.id);
          if (!original) return [];
          const { x, y, width, height, points, fontSize } = element;
          return [revise(original, { x, y, width, height, ...(points ? { points } : {}), ...(fontSize ? { fontSize } : {}) })];
        }),
      );
    } else if (current.kind === "tap") {
      if (tool === "text" || (current.element?.type === "text" && current.element.id === selectedId)) {
        onText(toBoard(viewport, start.current), current.element?.type === "text" ? current.element : null);
      } else onSelect(current.element?.id ?? null);
    }
    clearDraft();
  };

  const outlined = draft.find(({ id }) => id === selectedId) ?? selected;
  return (
    <View
      accessible
      accessibilityLabel={`Whiteboard, ${elements.length === 1 ? "1 item" : `${elements.length} items`}`}
      accessibilityHint={readOnly ? "Move with one finger. Pinch to zoom." : "Draw with one finger. Move and zoom with two."}
      onLayout={({ nativeEvent: { layout } }) => onResize({ width: layout.width, height: layout.height })}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderStart={handleStart}
      onResponderMove={handleMove}
      onResponderEnd={handleEnd}
      onResponderTerminate={() => {
        gesture.current = null;
        clearDraft();
      }}
      style={{ flex: 1, backgroundColor: "#ffffff", overflow: "hidden" }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <SettledShapes elements={elements} lifted={lifted} viewport={viewport} />
        <Svg style={StyleSheet.absoluteFill}>
          <G transform={viewportTransform(viewport)}>
            {draft.map((element) => (
              <BoardShape key={element.id} element={element} faded={erasing} />
            ))}
          </G>
          {outlined && !readOnly && !erasing ? <SelectionOutline element={outlined} viewport={viewport} /> : null}
          {cursors.map((cursor) =>
            cursor.x === null || cursor.y === null ? null : (
              <RemoteCursor key={cursor.userId} name={cursor.name} color={cursorColor(cursor.userId)} at={toScreen(viewport, [cursor.x, cursor.y])} />
            ),
          )}
        </Svg>
      </View>
    </View>
  );
}

function SelectionOutline({ element, viewport }: { element: BoardElement; viewport: Viewport }) {
  const bounds = elementBounds(element);
  const [x, y] = toScreen(viewport, [bounds.x, bounds.y]);
  const width = bounds.width * viewport.zoom;
  const height = bounds.height * viewport.zoom;
  const pad = 5;
  const degrees = (element.angle * 180) / Math.PI;
  return (
    <G transform={element.angle ? `rotate(${degrees} ${x + width / 2} ${y + height / 2})` : undefined}>
      <Rect
        x={x - pad}
        y={y - pad}
        width={width + pad * 2}
        height={height + pad * 2}
        rx={4}
        fill="none"
        stroke={SELECTION_COLOR}
        strokeWidth={1.5}
      />
      {element.angle ? null : (
        <Circle cx={x + width + pad} cy={y + height + pad} r={7} fill="#ffffff" stroke={SELECTION_COLOR} strokeWidth={2} />
      )}
    </G>
  );
}

function RemoteCursor({ name, color, at: [x, y] }: { name: string; color: string; at: BoardPoint }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Path d="M 0 0 L 4.5 14 L 7.5 8 L 14 6 Z" fill={color} stroke="#ffffff" strokeWidth={1} />
      <Text x={12} y={22} fontSize={11} fontFamily="Helvetica" fontWeight="bold" fill={color}>
        {name}
      </Text>
    </G>
  );
}
