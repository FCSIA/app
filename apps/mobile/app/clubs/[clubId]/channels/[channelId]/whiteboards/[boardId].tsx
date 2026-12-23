import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { History, Maximize, MoreHorizontal, PencilRuler } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppDetailHeader } from "@/components/screen";
import { Button, Empty, IconButton, ScreenLoader, Txt } from "@/components/ui";
import { useBoardActions, type BoardSummary } from "@/features/whiteboard/board-actions";
import { BoardCanvas, type BoardTool } from "@/features/whiteboard/board-canvas";
import { BoardHistorySheet } from "@/features/whiteboard/board-history-sheet";
import { BoardMenuSheet } from "@/features/whiteboard/board-menu-sheet";
import { BoardTextSheet, type TextSize } from "@/features/whiteboard/board-text-sheet";
import { BoardThumbnailWriter } from "@/features/whiteboard/board-thumbnail";
import { BoardToolbar } from "@/features/whiteboard/board-toolbar";
import {
  BOARD_COLORS,
  erasedElements,
  fillFor,
  revise,
  sceneBounds,
  TEXT_SIZE,
  textContent,
  textElement,
  topIndex,
  type BoardElement,
  type BoardPoint,
  type BoardStyle,
} from "@/features/whiteboard/elements";
import { useBoardPresence } from "@/features/whiteboard/use-board-presence";
import { useBoardScene, type BoardSyncState } from "@/features/whiteboard/use-board-scene";
import { fitViewport, type Viewport, type ViewSize } from "@/features/whiteboard/viewport";
import { useQuery } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

const FIT_PADDING = 32;

export default function WhiteboardScreen() {
  const { color } = useTheme();
  const params = useLocalSearchParams<{ clubId: string; channelId: string; boardId: string }>();
  const board = useQuery(api.clubs.whiteboards.get, { boardId: params.boardId as Id<"clubWhiteboards"> });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color("background") }}>
      {/* Drawing from the left edge must not swipe the board away. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      {board === undefined ? (
        <ScreenLoader />
      ) : board === null || board.channelId !== params.channelId ? (
        <View style={{ flex: 1, justifyContent: "center", padding: spacing.lg }}>
          <Empty
            icon={PencilRuler}
            title="This whiteboard isn’t available"
            body="It doesn’t exist, or you don’t have access to it."
            action={<Button title="Go back" onPress={() => router.back()} />}
          />
        </View>
      ) : (
        <OpenBoard key={board._id} clubId={params.clubId} board={board} />
      )}
    </SafeAreaView>
  );
}

const SYNC_LABEL: Record<BoardSyncState, string> = { saved: "Saved", saving: "Saving…", error: "Not saved" };

type OpenText = { at: BoardPoint; element: BoardElement | null };

function OpenBoard({
  clubId,
  board,
}: {
  clubId: string;
  board: BoardSummary & { channelId: Id<"clubChannels">; createdAt: number };
}) {
  const { color } = useTheme();
  const archived = board.archivedAt !== null;
  const scene = useBoardScene(board._id, archived);
  const { others, reportPointer } = useBoardPresence(board._id);
  const actions = useBoardActions(clubId, board.channelId);

  const [tool, setTool] = useState<BoardTool>("freedraw");
  const [style, setStyle] = useState<BoardStyle>({ strokeColor: BOARD_COLORS[0].value, strokeWidth: 2, filled: false });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [text, setText] = useState<OpenText | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const selected = scene.elements.find(({ id }) => id === selectedId);

  const [size, setSize] = useState<ViewSize | null>(null);
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const fit = () => {
    if (size) setViewport(fitViewport(sceneBounds(scene.elements), size, FIT_PADDING));
  };
  // Open on the drawing, wherever on the endless board it was made.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !size || !scene.loaded) return;
    placed.current = true;
    setViewport(fitViewport(sceneBounds(scene.elements), size, FIT_PADDING));
  }, [scene.elements, scene.loaded, size]);

  const changeTool = (next: BoardTool) => {
    setTool(next);
    setSelectedId(null);
  };
  const changeStyle = (next: BoardStyle) => {
    setStyle(next);
    if (!selected) return;
    const canFill = selected.type === "rectangle" || selected.type === "ellipse" || selected.type === "diamond";
    scene.commit([
      revise(selected, {
        strokeColor: next.strokeColor,
        strokeWidth: next.strokeWidth,
        ...(canFill ? { fillStyle: "solid", backgroundColor: next.filled ? fillFor(next.strokeColor) : "transparent" } : {}),
      }),
    ]);
  };
  const erase = (element: BoardElement) => {
    scene.commit(erasedElements(scene.elements, element).map((erased) => revise(erased, { isDeleted: true })));
    setSelectedId(null);
  };
  const saveText = (value: string, measured: TextSize) => {
    if (!text) return;
    setText(null);
    if (text.element) {
      if (value) scene.commit([revise(text.element, { ...textContent(value), ...measured })]);
      else erase(text.element);
    } else if (value) {
      const element = textElement(value, text.at, measured, style, topIndex(scene.elements));
      scene.commit([element]);
      setTool("move");
      setSelectedId(element.id);
    }
  };

  const people = others.length === 0 ? null : others.length === 1 ? `${others[0]!.name} is here` : `${others.length} others here`;
  return (
    <>
      <View style={{ paddingHorizontal: spacing.sm, borderBottomWidth: 1, borderBottomColor: color("border") }}>
        <AppDetailHeader
          title={board.title}
          subtitle={[archived ? "Archived" : SYNC_LABEL[scene.syncState], people].filter(Boolean).join(" · ")}
          action={
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <IconButton icon={History} label="Version history" size="xs" variant="ghost" onPress={() => setHistoryOpen(true)} />
              <IconButton icon={MoreHorizontal} label="Whiteboard actions" size="xs" variant="ghost" onPress={() => setMenuOpen(true)} />
            </View>
          }
        />
      </View>
      {archived ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
          <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
            This board is archived, so it can only be viewed.
          </Txt>
          <Button title="Restore" size="sm" variant="secondary" onPress={() => void actions.archive(board, false)} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <BoardCanvas
          elements={scene.elements}
          viewport={viewport}
          onViewportChange={setViewport}
          onResize={setSize}
          tool={tool}
          style={style}
          readOnly={archived || !scene.loaded}
          selectedId={selectedId}
          onSelect={(id) => setSelectedId(tool === "move" ? id : null)}
          onCommit={scene.commit}
          onText={(at, element) => setText({ at, element })}
          onPointer={reportPointer}
          cursors={others}
        />
        <View style={{ position: "absolute", right: spacing.sm, top: spacing.sm, borderRadius: radii.pill, opacity: 0.9 }}>
          <IconButton icon={Maximize} label="Fit drawing on screen" size="sm" onPress={fit} />
        </View>
        {!scene.loaded || scene.elements.length === 0 ? (
          <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", padding: spacing.xl }}>
            <Txt variant="caption" style={{ color: "#6b7280", textAlign: "center" }}>
              {scene.loaded ? "Draw with one finger.\nMove and zoom with two." : "Loading whiteboard…"}
            </Txt>
          </View>
        ) : null}
      </View>
      {archived ? null : (
        <BoardToolbar
          tool={tool}
          onToolChange={changeTool}
          style={style}
          onStyleChange={changeStyle}
          canUndo={scene.canUndo}
          canRedo={scene.canRedo}
          onUndo={scene.undo}
          onRedo={scene.redo}
          onDelete={selected ? () => erase(selected) : undefined}
        />
      )}
      <BoardThumbnailWriter boardId={board._id} elements={scene.elements} saveCount={scene.saveCount} />
      <BoardTextSheet
        initialText={text ? (text.element?.originalText ?? text.element?.text ?? "") : null}
        fontSize={text?.element?.fontSize ?? TEXT_SIZE}
        lineHeight={text?.element?.lineHeight ?? 1.15}
        onClose={() => setText(null)}
        onSave={saveText}
      />
      <BoardHistorySheet open={historyOpen} onClose={() => setHistoryOpen(false)} board={board} flush={scene.flush} />
      <BoardMenuSheet
        board={menuOpen ? board : null}
        onClose={() => setMenuOpen(false)}
        onRename={(target, title) => void actions.rename(target, title)}
        onDuplicate={(target) => void scene.flush().then(() => actions.duplicate(target, true))}
        onArchive={(target, next) =>
          // Send the last strokes before the board becomes read-only.
          void scene.flush().then(async () => {
            if ((await actions.archive(target, next)) && next) router.back();
          })
        }
        onShare={(target) => void actions.share(target)}
      />
    </>
  );
}
