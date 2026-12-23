import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { cursorActiveSince } from "~/apps/shared/chat/whiteboard-sync";
import type { BoardPoint } from "./elements";

const CURSOR_SEND_INTERVAL_MS = 150;
/** People who are only watching announce themselves this often. */
const HEARTBEAT_MS = 10_000;

/** The oldest activity that still counts as being here, advanced every ten seconds. */
export function usePresenceWindow() {
  const [activeSince, setActiveSince] = useState(() => cursorActiveSince(Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setActiveSince(cursorActiveSince(Date.now())), HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, []);
  return activeSince;
}

/** Shares this person's finger with the board and lists everyone else on it. */
export function useBoardPresence(boardId: Id<"clubWhiteboards">) {
  const activeSince = usePresenceWindow();
  const latest = useQuery(api.clubs.whiteboards.listCursors, { boardId, activeSince });
  // Keep showing people while the next ten-second window loads.
  const [others, setOthers] = useState(latest ?? []);
  if (latest !== undefined && latest !== others) setOthers(latest);

  const updateCursor = useMutation(api.clubs.whiteboards.updateCursor);
  const leave = useMutation(api.clubs.whiteboards.leave);
  const position = useRef<{ x: number; y: number; button: "up" | "down" } | null>(null);
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback(() => {
    timer.current = null;
    lastSent.current = Date.now();
    void updateCursor({ boardId, ...(position.current ?? { button: "up" as const }) }).catch(() => {});
  }, [boardId, updateCursor]);

  const reportPointer = useCallback(
    ([x, y]: BoardPoint, button: "up" | "down") => {
      position.current = { x, y, button };
      timer.current ??= setTimeout(send, Math.max(0, CURSOR_SEND_INTERVAL_MS - (Date.now() - lastSent.current)));
    },
    [send],
  );

  useEffect(() => {
    send();
    const heartbeat = setInterval(() => {
      if (Date.now() - lastSent.current >= HEARTBEAT_MS) send();
    }, HEARTBEAT_MS / 2);
    return () => {
      clearInterval(heartbeat);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      void leave({ boardId }).catch(() => {});
    };
  }, [boardId, leave, send]);

  return { others, reportPointer };
}
