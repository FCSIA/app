import { memo, type Ref } from "react";
import { View } from "react-native";
import Svg, { Ellipse, G, Path, Rect, Text } from "react-native-svg";
import { elementBounds, sceneBounds, TEXT_SIZE, type BoardElement } from "./elements";
import { arrowhead, cornerRadius, diamondPath, freedrawPath, linearPath, rotationTransform } from "./paths";
import { fitViewport, type Viewport } from "./viewport";

const FRAME_COLOR = "#bbbbbb";
const MONOSPACE_FONTS = new Set([3, 8]);

function dash(element: BoardElement) {
  if (element.strokeStyle === "dashed") return [8, 8 + element.strokeWidth];
  if (element.strokeStyle === "dotted") return [1.5, 6 + element.strokeWidth];
  return undefined;
}

function BoardText({ element }: { element: BoardElement }) {
  const fontSize = element.fontSize ?? TEXT_SIZE;
  const lineHeight = fontSize * (element.lineHeight ?? 1.25);
  const [x, anchor] =
    element.textAlign === "center"
      ? ([element.x + element.width / 2, "middle"] as const)
      : element.textAlign === "right"
        ? ([element.x + element.width, "end"] as const)
        : ([element.x, "start"] as const);
  // Center each line's letters in its line box, as the website does.
  const baseline = fontSize * 0.9 + (lineHeight - fontSize * 1.12) / 2;
  return (element.text ?? "").split("\n").map((line, index) => (
    <Text
      key={index}
      x={x}
      y={element.y + index * lineHeight + baseline}
      fontSize={fontSize}
      fontFamily={MONOSPACE_FONTS.has(element.fontFamily ?? 0) ? "Menlo" : "Helvetica"}
      fill={element.strokeColor}
      textAnchor={anchor}
    >
      {line}
    </Text>
  ));
}

function ShapeInk({ element }: { element: BoardElement }) {
  const stroke = {
    stroke: element.strokeColor === "transparent" ? "none" : element.strokeColor,
    strokeWidth: element.strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    strokeDasharray: dash(element),
  } as const;
  const filled = element.backgroundColor !== "transparent";
  const fill = {
    fill: filled ? element.backgroundColor : "none",
    // Hatched fills read as a tint of their color.
    fillOpacity: element.fillStyle === "solid" ? 1 : 0.4,
  };
  const { x, y, width, height } = elementBounds(element);

  switch (element.type) {
    case "freedraw":
      return <Path d={freedrawPath(element)} fill={element.strokeColor} />;
    case "text":
      return <BoardText element={element} />;
    case "rectangle":
      return <Rect x={x} y={y} width={width} height={height} rx={cornerRadius(element)} {...fill} {...stroke} />;
    case "ellipse":
      return <Ellipse cx={x + width / 2} cy={y + height / 2} rx={width / 2} ry={height / 2} {...fill} {...stroke} />;
    case "diamond":
      return <Path d={diamondPath(element)} {...fill} {...stroke} />;
    case "frame":
      return (
        <>
          <Rect x={x} y={y} width={width} height={height} rx={8} fill="none" stroke={FRAME_COLOR} strokeWidth={2} />
          <Text x={x} y={y - 6} fontSize={14} fontFamily="Helvetica" fill="#7a7a7a">
            {element.name ?? "Frame"}
          </Text>
        </>
      );
    default: {
      const heads = [arrowhead(element, "start"), arrowhead(element, "end")];
      return (
        <>
          <Path d={linearPath(element)} {...fill} {...stroke} />
          {heads.map((head, index) =>
            head ? (
              <Path key={index} d={head.path} {...stroke} strokeDasharray={undefined} fill={head.filled ? element.strokeColor : "none"} />
            ) : null,
          )}
        </>
      );
    }
  }
}

/** One stored shape. Rendered again only when its version changes. */
export const BoardShape = memo(function BoardShape({ element, faded = false }: { element: BoardElement; faded?: boolean }) {
  return (
    <G transform={rotationTransform(element)} opacity={(faded ? 0.25 : 1) * (element.opacity / 100)}>
      <ShapeInk element={element} />
    </G>
  );
});

export function viewportTransform({ x, y, zoom }: Viewport) {
  return `scale(${zoom}) translate(${x} ${y})`;
}

/** The whole board as a still picture, sized to fit. */
export function BoardPicture({
  elements,
  width,
  height,
  label,
  svgRef,
}: {
  elements: readonly BoardElement[];
  width: number;
  height: number;
  label?: string;
  svgRef?: Ref<Svg>;
}) {
  return (
    <View accessible={!!label} accessibilityRole="image" accessibilityLabel={label} style={{ width, height, backgroundColor: "#ffffff" }}>
      <Svg ref={svgRef} width={width} height={height}>
        <Rect width={width} height={height} fill="#ffffff" />
        <G transform={viewportTransform(fitViewport(sceneBounds(elements), { width, height }, 12))}>
          {elements.map((element) => (
            <BoardShape key={element.id} element={element} />
          ))}
        </G>
      </Svg>
    </View>
  );
}
