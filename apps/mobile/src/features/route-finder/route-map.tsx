import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import Svg, { Circle, G, Path, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { Maximize2, Minimize2 } from "lucide-react-native";
import { Button } from "@/components/ui";
import { FLOOR_PLANS } from "@/features/route-finder/floor-plans";
import { useTheme } from "@/lib/theme";
import { fonts, radii, spacing } from "@/lib/tokens";
import type { Floor, Point } from "~/apps/shared/route-finder/building-data";
import { FLOOR_MAPS, mapLabelsFor } from "~/apps/shared/route-finder/floor-maps";

const PLAN_UNITS_PER_PX = 3;
// The closest view still shows about this much of the plan, so a short walk
// keeps the rooms around it in the picture.
const MIN_VIEW_WIDTH = 260;
const VIEW_PADDING = 55;

type Box = { x: number; y: number; w: number; h: number };

/** The part of the plan around the route, shaped for a phone. */
function routeBox(points: readonly (readonly [number, number])[], map: { w: number; h: number }): Box {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  let w = Math.max(MIN_VIEW_WIDTH, Math.max(...xs) - Math.min(...xs) + VIEW_PADDING * 2);
  let h = Math.max(...ys) - Math.min(...ys) + VIEW_PADDING * 2;
  if (h < w * 0.65) h = w * 0.65;
  if (h > w * 1.25) w = h / 1.25;
  const place = (min: number, max: number, size: number, limit: number) => {
    const start = (min + max) / 2 - size / 2;
    return size >= limit ? (limit - size) / 2 : Math.min(Math.max(start, 0), limit - size);
  };
  return {
    x: place(Math.min(...xs), Math.max(...xs), w, map.w),
    y: place(Math.min(...ys), Math.max(...ys), h, map.h),
    w,
    h,
  };
}

/** One leg of a route on its floor's plan. Pinch to zoom, or switch to the whole floor. */
export function RouteMap({
  floor,
  points,
  labels,
}: {
  floor: Floor;
  points: readonly Point[];
  labels: readonly [string, string];
}) {
  const { color, cardBorder } = useTheme();
  const [width, setWidth] = useState(0);
  const [wholeFloor, setWholeFloor] = useState(false);
  const map = FLOOR_MAPS[floor];
  const plan = FLOOR_PLANS[floor];
  const path = useMemo(
    () => points.map(([x, y]) => [x * map.scale + map.dx, y * map.scale + map.dy] as const),
    [points, map],
  );
  const box = wholeFloor ? { x: 0, y: 0, w: map.w, h: map.h } : routeBox(path, map);
  // Screen points per plan pixel. Sizes below are plan pixels with a floor in
  // screen points, so the route and labels stay readable at every scale.
  const scale = width / box.w || 1;
  const height = box.h * scale;
  const size = (planPx: number, minPt: number) => Math.max(planPx, minPt / scale);
  const floorColor = color("muted");
  const lineColor = color("mutedForeground");
  const routeColor = color("primary");
  const markerColors = [color("foreground"), routeColor];

  const roomLabels = mapLabelsFor(floor)
    .filter((label) => label.narrow !== "hide" || map.w * scale >= 560)
    .map((label) => ({
      ...label,
      fontSize: Math.min(size(label.size, label.kind ? 8 : 9), label.fit ?? Infinity),
    }))
    // Text too small to read only adds clutter to the whole-floor view.
    .filter((label) => label.fontSize * scale >= 5);

  const last = path[path.length - 1];
  const previous = path[path.length - 2];
  const angle = Math.atan2(last[1] - previous[1], last[0] - previous[0]);
  const arrow = size(12, 10);
  const arrowPoints = [
    last,
    [last[0] - arrow * Math.cos(angle - 0.4), last[1] - arrow * Math.sin(angle - 0.4)],
    [last[0] - arrow * Math.cos(angle + 0.4), last[1] - arrow * Math.sin(angle + 0.4)],
  ];

  const labelBoxes = roomLabels.map((label) => {
    const lines = label.lines ?? [label.text];
    const w = Math.max(...lines.map((line) => line.length)) * label.fontSize * 0.6;
    const h = lines.length * label.fontSize * 1.15;
    return [label.x - w / 2, label.y - h / 2, label.x + w / 2, label.y + h / 2] as const;
  });
  const markerRadius = size(7, 6);
  const markers = [path[0], last].map(([x, y], index) => {
    const text = labels[index];
    const fontSize = size(9, 11);
    const w = text.length * fontSize * 0.6 + fontSize * 0.9;
    const h = fontSize * 1.6;
    const gap = markerRadius + fontSize * 0.3;
    // Right, left, above or below the marker: whichever hides the fewest rooms.
    const spots = [
      [x + gap, y - h / 2],
      [x - gap - w, y - h / 2],
      [x - w / 2, y - gap - h],
      [x - w / 2, y + gap],
    ].map(([left, top]) => [
      Math.min(Math.max(left, box.x), box.x + box.w - w),
      Math.min(Math.max(top, box.y), box.y + box.h - h),
    ]);
    const cost = ([left, top]: number[]) => {
      const onMarker =
        left < x + markerRadius && left + w > x - markerRadius && top < y + markerRadius && top + h > y - markerRadius;
      return labelBoxes.reduce(
        (sum, [x1, y1, x2, y2]) =>
          sum + Math.max(0, Math.min(left + w, x2) - Math.max(left, x1)) * Math.max(0, Math.min(top + h, y2) - Math.max(top, y1)),
        onMarker ? 1e9 : 0,
      );
    };
    const [left, top] = spots.reduce((best, spot) => (cost(spot) < cost(best) ? spot : best));
    return { x, y, text, fontSize, left, top, w, h };
  });

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Floor ${floor} map, route from ${labels[0]} to ${labels[1]}`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ height: height || 220, borderRadius: radii.lg, overflow: "hidden", borderWidth: cardBorder, borderColor: color("border"), backgroundColor: color("card") }}
      >
        {width > 0 ? (
          <ScrollView
            key={wholeFloor ? "floor" : "route"}
            maximumZoomScale={5}
            minimumZoomScale={1}
            bouncesZoom
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ width, height }}
          >
            <Svg width={width} height={height} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}>
              <G scale={1 / PLAN_UNITS_PER_PX}>
                <Path d={plan.shape} fill={floorColor} />
                {plan.lines.map((line) => (
                  <Path key={line.width} d={line.d} fill="none" stroke={lineColor} strokeWidth={line.width} strokeLinecap="square" />
                ))}
              </G>
              {roomLabels.map((label) =>
                (label.lines ?? [label.text]).map((line, index, all) => {
                  const text = {
                    x: label.x,
                    y: label.y + (index - (all.length - 1) / 2) * label.fontSize * 1.12 + label.fontSize * 0.35,
                    fontSize: label.fontSize,
                    fontFamily: label.bold ? fonts.bold : fonts.semibold,
                    // The map would otherwise join letters such as "st" into one shape.
                    fontVariantLigatures: "none" as const,
                    textAnchor: "middle" as const,
                  };
                  return (
                    <G key={`${label.text}-${index}`}>
                      <SvgText {...text} fill={floorColor} stroke={floorColor} strokeWidth={label.fontSize * 0.3} strokeLinejoin="round">
                        {line}
                      </SvgText>
                      <SvgText {...text} fill={label.kind ? lineColor : color("foreground")}>
                        {line}
                      </SvgText>
                    </G>
                  );
                }),
              )}
              <Polyline
                points={path.map((point) => point.join(",")).join(" ")}
                fill="none"
                stroke={routeColor}
                strokeWidth={size(3.5, 3)}
                strokeDasharray={[size(9, 7), size(5, 5)]}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Polygon points={arrowPoints.map((point) => point.join(",")).join(" ")} fill={routeColor} />
              {markers.map((marker, index) => (
                <G key={index}>
                  <Circle cx={marker.x} cy={marker.y} r={markerRadius} fill={markerColors[index]} stroke={floorColor} strokeWidth={size(2, 1.5)} />
                  <Rect x={marker.left} y={marker.top} width={marker.w} height={marker.h} rx={marker.fontSize * 0.4} fill={markerColors[index]} />
                  <SvgText
                    x={marker.left + marker.w / 2}
                    y={marker.top + marker.h / 2 + marker.fontSize * 0.35}
                    fontSize={marker.fontSize}
                    fontFamily={fonts.bold}
                    fontVariantLigatures="none"
                    textAnchor="middle"
                    fill={color(index ? "primaryForeground" : "background")}
                  >
                    {marker.text}
                  </SvgText>
                </G>
              ))}
            </Svg>
          </ScrollView>
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Button
          title={wholeFloor ? "Zoom to route" : "Show whole floor"}
          icon={wholeFloor ? Minimize2 : Maximize2}
          size="sm"
          variant="ghost"
          onPress={() => setWholeFloor((current) => !current)}
        />
      </View>
    </View>
  );
}
