import { useCallback, useMemo } from "react";
import { Share } from "react-native";
import { router } from "expo-router";
import { useMutation } from "@/lib/convex-react";
import { useToast } from "@/components/ui";
import { webOrigin } from "@/lib/env";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { clubChannelHref } from "~/apps/shared/routes";
import { boardErrorMessage } from "./use-board-scene";

export type BoardSummary = { _id: Id<"clubWhiteboards">; title: string; archivedAt: number | null };

export function whiteboardsHref(clubId: string, channelId: string, boardId?: string) {
  const path = `/clubs/${clubId}/channels/${channelId}/whiteboards` as const;
  return boardId ? (`${path}/${boardId}` as const) : path;
}

/** Create, rename, copy, archive, and share boards, each reporting its own failure. */
export function useBoardActions(clubId: string, channelId: Id<"clubChannels">) {
  const { showToast } = useToast();
  const createBoard = useMutation(api.clubs.whiteboards.create);
  const renameBoard = useMutation(api.clubs.whiteboards.rename);
  const setArchived = useMutation(api.clubs.whiteboards.setArchived);

  const attempt = useCallback(
    async (failure: string, operation: () => Promise<unknown>) => {
      try {
        await operation();
        return true;
      } catch (error) {
        showToast({ title: failure, body: boardErrorMessage(error), tone: "warning" });
        return false;
      }
    },
    [showToast],
  );

  return useMemo(
    () => ({
      create: () =>
        attempt("Whiteboard not created", async () => {
          router.push(whiteboardsHref(clubId, channelId, await createBoard({ channelId })));
        }),
      rename: (board: BoardSummary, title: string) =>
        attempt("Whiteboard not renamed", () => renameBoard({ boardId: board._id, title })),
      /** Opens the copy. `replace` when another board is open, so Back returns to the list. */
      duplicate: (board: BoardSummary, replace = false) =>
        attempt("Whiteboard not duplicated", async () => {
          const copyId = await createBoard({ channelId, title: `${board.title} (copy)`, duplicatedFromBoardId: board._id });
          showToast({ title: `Duplicated “${board.title}”`, tone: "success" });
          const href = whiteboardsHref(clubId, channelId, copyId);
          if (replace) router.replace(href);
          else router.push(href);
        }),
      archive: (board: BoardSummary, archived: boolean) =>
        attempt(archived ? "Whiteboard not archived" : "Whiteboard not restored", async () => {
          await setArchived({ boardId: board._id, archived });
          showToast({ title: archived ? `Archived “${board.title}”` : `Restored “${board.title}”`, tone: "success" });
        }),
      share: (board: BoardSummary) =>
        attempt("Link not shared", () =>
          Share.share({ title: board.title, url: `${webOrigin}${clubChannelHref(clubId, channelId, { whiteboardId: board._id })}` }),
        ),
    }),
    [attempt, channelId, clubId, createBoard, renameBoard, setArchived, showToast],
  );
}
