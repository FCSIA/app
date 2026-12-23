import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronDown, ChevronRight, MoreHorizontal, PencilRuler, Plus } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { AppDetailHeader, Screen } from "@/components/screen";
import {
  Button,
  CompactList,
  CompactListItem,
  Empty,
  IconButton,
  PressableScale,
  Skeleton,
  Txt,
} from "@/components/ui";
import { useBoardActions, whiteboardsHref, type BoardSummary } from "@/features/whiteboard/board-actions";
import { BoardMenuSheet } from "@/features/whiteboard/board-menu-sheet";
import { usePresenceWindow } from "@/features/whiteboard/use-board-presence";
import { usePaginatedQuery, useQuery } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { relativeTime } from "@/lib/format";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

const ARCHIVE_PAGE_SIZE = 20;
/** Show a search field once a channel has more boards than fit at a glance. */
const SEARCH_THRESHOLD = 6;

type ListedBoard = BoardSummary & {
  updatedAt: number;
  updatedByName: string | null;
  activeViewerCount: number;
};

export default function WhiteboardsScreen() {
  const params = useLocalSearchParams<{ clubId: string; channelId: string }>();
  const clubId = params.clubId as Id<"clubs">;
  const channelId = params.channelId as Id<"clubChannels">;
  const context = useQuery(api.clubs.channels.getConversationContext, { clubId, channelId });
  const latest = useQuery(api.clubs.whiteboards.listForChannel, { channelId, activeSince: usePresenceWindow() });
  // Keep the list on screen while the next ten-second presence window loads.
  const [listing, setListing] = useState(latest);
  if (latest !== undefined && latest !== listing) setListing(latest);

  const actions = useBoardActions(clubId, channelId);
  const [creating, setCreating] = useState(false);
  const [menuBoard, setMenuBoard] = useState<BoardSummary | null>(null);
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const matches = (board: { title: string }) => !needle || board.title.toLowerCase().includes(needle);
  const open = (board: BoardSummary) => router.push(whiteboardsHref(clubId, channelId, board._id));
  const create = async () => {
    setCreating(true);
    await actions.create();
    setCreating(false);
  };
  const atLimit = !!listing && listing.boards.length >= listing.activeLimit;

  return (
    <Screen
      keyboardShouldPersistTaps="handled"
      navigation={
        <AppDetailHeader
          title="Whiteboards"
          search={listing && listing.boards.length + listing.archivedCount >= SEARCH_THRESHOLD ? { value: search, onChange: setSearch, placeholder: "Search whiteboards" } : undefined}
          action={
            listing?.boards.length ? (
              <Button title="New" icon={Plus} size="sm" loading={creating} disabled={atLimit} onPress={() => void create()} />
            ) : undefined
          }
        />
      }
    >
      <DataBoundary data={listing} emptyTitle="Whiteboards are off in this channel">
        {(loaded) => {
          const shown = loaded.boards.filter(matches);
          return (
            <View style={{ gap: spacing.lg }}>
              {atLimit ? (
                <Txt variant="caption" tone="muted">
                  {loaded.activeLimit} board limit reached. Archive one to add another.
                </Txt>
              ) : null}
              {loaded.boards.length === 0 ? (
                <Empty
                  phoenix
                  title={loaded.archivedCount > 0 ? "All whiteboards are archived" : "No whiteboards yet"}
                  body={`Draw together in ${context?.channel.name ?? "this channel"}.`}
                  action={<Button title="New whiteboard" icon={Plus} loading={creating} onPress={() => void create()} />}
                />
              ) : shown.length === 0 ? (
                <Txt>
                  No whiteboards match “{search}”.
                </Txt>
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
                  {shown.map((board) => (
                    <BoardCard key={board._id} board={board} onOpen={() => open(board)} onMenu={() => setMenuBoard(board)} />
                  ))}
                </View>
              )}
              {loaded.archivedCount > 0 ? (
                <ArchivedBoards channelId={channelId} count={loaded.archivedCount} matches={matches} onOpen={open} onMenu={setMenuBoard} />
              ) : null}
            </View>
          );
        }}
      </DataBoundary>
      <BoardMenuSheet
        board={menuBoard}
        onClose={() => setMenuBoard(null)}
        onRename={(board, title) => void actions.rename(board, title)}
        onDuplicate={(board) => void actions.duplicate(board)}
        onArchive={(board, archived) => void actions.archive(board, archived)}
        onShare={(board) => void actions.share(board)}
      />
    </Screen>
  );
}

function activityLine(board: ListedBoard) {
  const ago = relativeTime(board.updatedAt);
  return board.updatedByName ? `${ago} · ${board.updatedByName}` : `Created ${ago}`;
}

function BoardCard({ board, onOpen, onMenu }: { board: ListedBoard; onOpen: () => void; onMenu: () => void }) {
  const { color } = useTheme();
  const thumbnail = useQuery(api.clubs.whiteboards.getThumbnail, { boardId: board._id });
  const here = board.activeViewerCount;
  return (
    <View
      style={{
        // Two across on a phone, more on a wider screen.
        flexBasis: 150,
        flexGrow: 1,
        maxWidth: 260,
        borderRadius: radii.lg,
        overflow: "hidden",
        backgroundColor: color("card"),
      }}
    >
      <PressableScale accessibilityLabel={`Open ${board.title}, ${activityLine(board)}`} onPress={onOpen}>
        {thumbnail === undefined ? (
          <Skeleton style={{ width: "100%", aspectRatio: 16 / 9 }} />
        ) : thumbnail ? (
          <Image source={{ uri: thumbnail }} contentFit="contain" style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: "#ffffff" }} />
        ) : (
          <View style={{ width: "100%", aspectRatio: 16 / 9, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
            <PencilRuler size={22} color={color("mutedForeground")} strokeWidth={1.75} />
          </View>
        )}
        <View style={{ gap: layout.textGap, padding: spacing.md, paddingRight: 40 }}>
          <Txt variant="label" numberOfLines={1}>
            {board.title}
          </Txt>
          <Txt variant="caption" tone="muted" numberOfLines={1}>
            {here > 0 ? `${here} here now` : activityLine(board)}
          </Txt>
        </View>
      </PressableScale>
      <View style={{ position: "absolute", right: 4, bottom: 10 }}>
        <IconButton icon={MoreHorizontal} label={`Actions for ${board.title}`} size="xs" variant="ghost" onPress={onMenu} />
      </View>
    </View>
  );
}

/** Archives can be long, so they load only when opened, a page at a time. */
function ArchivedBoards({
  channelId,
  count,
  matches,
  onOpen,
  onMenu,
}: {
  channelId: Id<"clubChannels">;
  count: number;
  matches: (board: { title: string }) => boolean;
  onOpen: (board: BoardSummary) => void;
  onMenu: (board: BoardSummary) => void;
}) {
  const [open, setOpen] = useState(false);
  const { results, status, loadMore } = usePaginatedQuery(
    api.clubs.whiteboards.listArchived,
    open ? { channelId } : "skip",
    { initialNumItems: ARCHIVE_PAGE_SIZE },
  );
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ alignSelf: "flex-start" }}>
        <Button
          title={`Archived (${count})`}
          icon={open ? ChevronDown : ChevronRight}
          variant="ghost"
          size="sm"
          onPress={() => setOpen((current) => !current)}
        />
      </View>
      {open && status === "LoadingFirstPage" ? <Skeleton style={{ height: 48 }} /> : null}
      {open ? (
        <CompactList separation="full">
          {results.filter(matches).map((board) => (
            <CompactListItem
              key={board._id}
              icon={PencilRuler}
              title={board.title}
              detail={`Archived ${relativeTime(board.archivedAt ?? board.updatedAt)}`}
              onPress={() => onOpen(board)}
              trailing={<IconButton icon={MoreHorizontal} label={`Actions for ${board.title}`} size="xs" variant="ghost" onPress={() => onMenu(board)} />}
            />
          ))}
        </CompactList>
      ) : null}
      {status === "CanLoadMore" || status === "LoadingMore" ? (
        <Button title="Show more archived" variant="ghost" size="sm" loading={status === "LoadingMore"} onPress={() => loadMore(ARCHIVE_PAGE_SIZE)} />
      ) : null}
    </View>
  );
}
