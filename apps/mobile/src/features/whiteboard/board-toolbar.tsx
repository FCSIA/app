import { useState } from "react";
import { View } from "react-native";
import {
  Circle,
  Diamond,
  Eraser,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Redo2,
  Shapes,
  Square,
  Trash2,
  Type,
  Undo2,
  type LucideIcon,
} from "lucide-react-native";
import { PressableScale, Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import type { BoardTool } from "./board-canvas";
import { BOARD_COLORS, BOARD_WIDTHS, fillFor, type BoardStyle, type ShapeType } from "./elements";

const SHAPES: ReadonlyArray<{ type: ShapeType; label: string; icon: LucideIcon }> = [
  { type: "rectangle", label: "Rectangle", icon: Square },
  { type: "ellipse", label: "Circle", icon: Circle },
  { type: "diamond", label: "Diamond", icon: Diamond },
  { type: "arrow", label: "Arrow", icon: MoveUpRight },
  { type: "line", label: "Line", icon: Minus },
];

type Panel = "shapes" | "style" | null;

/** Drawing tools along the bottom, with a row above for shapes or colors. */
export function BoardToolbar({
  tool,
  onToolChange,
  style,
  onStyleChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onDelete,
}: {
  tool: BoardTool;
  onToolChange: (tool: BoardTool) => void;
  style: BoardStyle;
  onStyleChange: (style: BoardStyle) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Present while a shape is selected. */
  onDelete?: () => void;
}) {
  const { color } = useTheme();
  const [panel, setPanel] = useState<Panel>(null);
  const shape = SHAPES.find(({ type }) => type === tool);
  const pick = (next: BoardTool) => {
    onToolChange(next);
    setPanel(null);
  };
  const toggle = (next: Exclude<Panel, null>) => setPanel((current) => (current === next ? null : next));

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: color("border"), backgroundColor: color("background") }}>
      {panel ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.xs,
            paddingHorizontal: spacing.sm,
            paddingTop: spacing.sm,
          }}
        >
          {panel === "shapes" ? (
            SHAPES.map(({ type, label, icon }) => (
              <ToolButton key={type} icon={icon} label={label} caption selected={tool === type} onPress={() => pick(type)} />
            ))
          ) : (
            <StylePanel style={style} onChange={onStyleChange} />
          )}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around", padding: spacing.xs }}>
        <ToolButton icon={MousePointer2} label="Move and select" selected={tool === "move"} onPress={() => pick("move")} />
        <ToolButton icon={Pencil} label="Pen" selected={tool === "freedraw"} onPress={() => pick("freedraw")} />
        <ToolButton icon={shape?.icon ?? Shapes} label="Shapes" selected={!!shape} expanded={panel === "shapes"} onPress={() => toggle("shapes")} />
        <ToolButton icon={Type} label="Text" selected={tool === "text"} onPress={() => pick("text")} />
        <ToolButton icon={Eraser} label="Eraser" selected={tool === "eraser"} onPress={() => pick("eraser")} />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Color and thickness"
          accessibilityState={{ expanded: panel === "style" }}
          onPress={() => toggle("style")}
          style={{ flex: 1, height: 48, alignItems: "center", justifyContent: "center" }}
        >
          <Swatch value={style.strokeColor} selected={panel === "style"} />
        </PressableScale>
        <ToolButton icon={Undo2} label="Undo" disabled={!canUndo} onPress={onUndo} />
        {onDelete ? (
          <ToolButton icon={Trash2} label="Delete selected" onPress={onDelete} />
        ) : (
          <ToolButton icon={Redo2} label="Redo" disabled={!canRedo} onPress={onRedo} />
        )}
      </View>
    </View>
  );
}

function ToolButton({
  icon: Icon,
  label,
  caption = false,
  selected = false,
  expanded,
  disabled = false,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  /** Show the label under the icon. */
  caption?: boolean;
  selected?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { color } = useTheme();
  const tint = selected ? color("primaryForeground") : color("foreground");
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={{
        ...(caption ? { minWidth: 60 } : { flex: 1 }),
        height: 48,
        gap: 2,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: selected ? color("primary") : "transparent",
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <Icon size={20} color={tint} strokeWidth={2} />
      {caption ? (
        <Txt variant="caption" numberOfLines={1} style={{ color: tint, fontSize: 11, lineHeight: 13 }}>
          {label}
        </Txt>
      ) : null}
    </PressableScale>
  );
}

function Swatch({ value, selected }: { value: string; selected: boolean }) {
  const { color } = useTheme();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: radii.pill,
        borderWidth: 2,
        borderColor: selected ? color("primary") : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View style={{ width: 20, height: 20, borderRadius: radii.pill, backgroundColor: value, borderWidth: 1, borderColor: "#8b8f98" }} />
    </View>
  );
}

function StylePanel({ style, onChange }: { style: BoardStyle; onChange: (style: BoardStyle) => void }) {
  const { color } = useTheme();
  const option = (selected: boolean) => ({
    flex: 1,
    height: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderRadius: radii.pill,
    backgroundColor: selected ? color("secondary") : "transparent",
  });
  return (
    <>
      {BOARD_COLORS.map(({ value, label }) => (
        <PressableScale
          key={value}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: style.strokeColor === value }}
          onPress={() => onChange({ ...style, strokeColor: value })}
          style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Swatch value={value} selected={style.strokeColor === value} />
        </PressableScale>
      ))}
      <View style={{ width: 1, height: 24, backgroundColor: color("border") }} />
      {BOARD_WIDTHS.map(({ value, label }) => (
        <PressableScale
          key={value}
          accessibilityRole="button"
          accessibilityLabel={`${label} lines`}
          accessibilityState={{ selected: style.strokeWidth === value }}
          onPress={() => onChange({ ...style, strokeWidth: value })}
          style={option(style.strokeWidth === value)}
        >
          <View style={{ width: 18, height: value * 1.5 + 0.5, borderRadius: radii.pill, backgroundColor: color("foreground") }} />
        </PressableScale>
      ))}
      <PressableScale
        accessibilityRole="switch"
        accessibilityLabel="Fill shapes"
        accessibilityState={{ checked: style.filled }}
        onPress={() => onChange({ ...style, filled: !style.filled })}
        style={option(style.filled)}
      >
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 4,
            borderWidth: 2,
            borderColor: color("foreground"),
            backgroundColor: style.filled ? fillFor(style.strokeColor) : "transparent",
          }}
        />
      </PressableScale>
    </>
  );
}
