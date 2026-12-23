import { useEffect, useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { format, isToday, isYesterday } from "date-fns";
import { RotateCcw } from "lucide-react-native";
import { useConvex, useMutation, usePaginatedQuery } from "@/lib/convex-react";
import { Button, CompactList, CompactListItem, Sheet, Skeleton, Txt, useToast } from "@/components/ui";
import { radii, spacing } from "@/lib/tokens";
import { useClock } from "@/lib/clock";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { BoardPicture } from "./board-shapes";
import { parseElement, sortElements, type BoardElement } from "./elements";
import { boardErrorMessage } from "./use-board-scene";

const PAGE_SIZE = 20;

function when(timestamp: number, clock: string) {
  if (isToday(timestamp)) return `Today, ${format(timestamp, clock)}`;
  if (isYesterday(timestamp)) return `Yesterday, ${format(timestamp, clock)}`;
  return format(timestamp, `MMM d, ${clock}`);
}

function changeSummary(counts: { created: number; updated: number; deleted: number; restored: number }) {
  const text = [
    counts.created ? `added ${counts.created}` : null,
    counts.updated ? `changed ${counts.updated}` : null,
    counts.deleted ? `removed ${counts.deleted}` : null,
    counts.restored ? `brought back ${counts.restored}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return text ? text[0]!.toUpperCase() + text.slice(1) : "No visible changes";
}

type BoardHistorySheetProps = {
  open: boolean;
  onClose: () => void;
  board: { _id: Id<"clubWhiteboards">; title: string; createdAt: number; archivedAt: number | null };
  /** Sends unsaved strokes first, so the newest version includes them. */
  flush: () => Promise<void>;
};

/** Who changed the board and when, with a preview and restore for each version. */
export function BoardHistorySheet({ open, onClose, board, flush }: BoardHistorySheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="History" snapPoints={["88%"]} scrollable>
      {open ? <BoardHistory board={board} flush={flush} onRestored={onClose} /> : null}
    </Sheet>
  );
}

function BoardHistory({ board, flush, onRestored }: Pick<BoardHistorySheetProps, "board" | "flush"> & { onRestored: () => void }) {
  const convex = useConvex();
  const clock = useClock();
  const { showToast } = useToast();
  const { width: windowWidth } = useWindowDimensions();
  const restoreVersion = useMutation(api.clubs.whiteboards.restoreVersion);
  const { results, status, loadMore } = usePaginatedQuery(
    api.clubs.whiteboards.listRevisions,
    { boardId: board._id },
    { initialNumItems: PAGE_SIZE },
  );
  const versions = useMemo(() => {
    const rows = results.map((revision) => ({
      seq: revision.toSeq,
      at: revision.updatedAt,
      title: revision.actorName,
      detail: revision.kind === "RESTORE" ? "Restored an earlier version" : changeSummary(revision),
    }));
    if (status === "Exhausted") rows.push({ seq: 0, at: board.createdAt, title: "Empty board", detail: "Created" });
    return rows;
  }, [board.createdAt, results, status]);

  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);
  const selected = versions.find(({ seq }) => seq === selectedSeq) ?? versions[0];
  const isCurrent = selected === versions[0];
  const previewSeq = selected?.seq;

  // Fetched once per version: a live query would rebuild it after every stroke.
  const [preview, setPreview] = useState<{ seq: number; elements: BoardElement[] | null; truncated: boolean } | null>(null);
  useEffect(() => {
    if (previewSeq === undefined) return;
    let active = true;
    const show = (elements: BoardElement[] | null, truncated = false) => {
      if (active) setPreview({ seq: previewSeq, elements, truncated });
    };
    convex.query(api.clubs.whiteboards.getVersion, { boardId: board._id, atSeq: previewSeq }).then(
      (snapshot) =>
        show(
          snapshot && sortElements(snapshot.elements.flatMap((data) => parseElement(data) ?? [])).filter(({ isDeleted }) => !isDeleted),
          snapshot?.truncated,
        ),
      () => show(null),
    );
    return () => {
      active = false;
    };
  }, [board._id, convex, previewSeq]);

  const [restoring, setRestoring] = useState(false);
  const restore = async () => {
    if (!selected || isCurrent) return;
    setRestoring(true);
    try {
      await flush();
      const { changed } = await restoreVersion({ boardId: board._id, atSeq: selected.seq });
      showToast({ title: changed === 0 ? "Already matches that version" : "Version restored", tone: "success" });
      onRestored();
    } catch (error) {
      showToast({ title: "Version not restored", body: boardErrorMessage(error), tone: "warning" });
    } finally {
      setRestoring(false);
    }
  };

  const width = Math.min(windowWidth - spacing.lg * 2, 560);
  const height = Math.round(width * 0.6);
  const current = preview && preview.seq === previewSeq ? preview : null;
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ width, height, alignSelf: "center", borderRadius: radii.md, overflow: "hidden", backgroundColor: "#ffffff" }}>
        {!current ? (
          <Skeleton style={{ width, height }} />
        ) : current.elements?.length ? (
          <BoardPicture elements={current.elements} width={width} height={height} label={`${board.title}, ${selected ? when(selected.at, clock.pattern) : ""}`} />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Txt variant="caption" style={{ color: "#6b7280" }}>
              {current.elements ? "Empty board" : "This version could not be shown."}
            </Txt>
          </View>
        )}
      </View>
      {current?.truncated ? (
        <Txt variant="caption" tone="muted">
          This version is too large to preview completely.
        </Txt>
      ) : null}
      <Button
        title={isCurrent ? "Current version" : "Restore this version"}
        icon={isCurrent ? undefined : RotateCcw}
        disabled={!selected || isCurrent || board.archivedAt !== null}
        loading={restoring}
        onPress={() => void restore()}
      />
      <CompactList separation="full">
        {versions.map((version, index) => (
          <CompactListItem
            key={version.seq}
            title={version.title}
            detail={index === 0 ? `Current · ${version.detail}` : version.detail}
            state={version === selected ? "selected" : "default"}
            trailing={
              <Txt variant="caption" tone="muted">
                {when(version.at, clock.pattern)}
              </Txt>
            }
            onPress={() => setSelectedSeq(version.seq)}
          />
        ))}
      </CompactList>
      {status === "CanLoadMore" || status === "LoadingMore" ? (
        <Button title="Show older versions" variant="ghost" size="sm" loading={status === "LoadingMore"} onPress={() => loadMore(PAGE_SIZE)} />
      ) : null}
    </View>
  );
}
