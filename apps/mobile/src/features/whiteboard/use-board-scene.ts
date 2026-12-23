import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConvexError } from "convex/values";
import { useMutation } from "@/lib/convex-react";
import { useToast } from "@/components/ui";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { useWhiteboardRemoteChanges } from "~/apps/shared/chat/use-whiteboard-remote-changes";
import { WHITEBOARD_ELEMENT_TYPES } from "~/apps/shared/chat/whiteboard-limits";
import { chunkWhiteboardElements, pendingWhiteboardElements } from "~/apps/shared/chat/whiteboard-sync";
import { newNonce, parseElement, revise, sortElements, type BoardElement } from "./elements";

export type BoardSyncState = "saved" | "saving" | "error";

/** Local edits are sent at most this often. */
const FLUSH_INTERVAL_MS = 250;
const SUPPORTED_TYPES = new Set<string>(WHITEBOARD_ELEMENT_TYPES);
const MAX_UNDO_STEPS = 100;

/** One undoable edit: what each touched shape should go back to. */
type UndoStep = BoardElement[];

export function boardErrorMessage(error: unknown) {
  return error instanceof ConvexError && typeof error.data === "string" ? error.data : "Check your connection and try again.";
}

/**
 * The live contents of one board: applies everyone's changes as they arrive,
 * sends local ones, and keeps this person's undo history.
 */
export function useBoardScene(boardId: Id<"clubWhiteboards">, readOnly: boolean) {
  const { showToast } = useToast();
  const saveElements = useMutation(api.clubs.whiteboards.saveElements);
  const scene = useRef(new Map<string, BoardElement>());
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [syncState, setSyncState] = useState<BoardSyncState>("saved");
  const [saveCount, setSaveCount] = useState(0);

  // Latest version of every shape this phone has sent or received.
  const synced = useRef(new Map<string, number>());
  // Shapes refused because the board was full; retried once something is erased.
  const heldForSpace = useRef(new Set<string>());
  const ownNonces = useRef(new Set<number>());
  const undoSteps = useRef<UndoStep[]>([]);
  const redoSteps = useRef<UndoStep[]>([]);
  const [historySize, setHistorySize] = useState({ undo: 0, redo: 0 });
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);

  const publish = useCallback(() => {
    setElements(sortElements(scene.current.values()).filter((element) => !element.isDeleted));
  }, []);

  const applyRemote = useCallback(
    (changes: Array<{ data: string }>) => {
      for (const { data } of changes) {
        const remote = parseElement(data);
        if (!remote) continue;
        const local = scene.current.get(remote.id);
        // Excalidraw's rule: the newer version wins, then the lower nonce.
        const localWins =
          !!local &&
          (local.version > remote.version ||
            (local.version === remote.version && local.versionNonce < remote.versionNonce));
        if (localWins) continue;
        scene.current.set(remote.id, remote);
        synced.current.set(remote.id, Math.max(remote.version, synced.current.get(remote.id) ?? 0));
      }
      publish();
    },
    [publish],
  );
  const loaded = useWhiteboardRemoteChanges(boardId, true, applyRemote);

  const send = useCallback(async () => {
    const pending = pendingWhiteboardElements(Array.from(scene.current.values()), {}, synced.current, SUPPORTED_TYPES);
    if (pending.length === 0) return;
    if (readOnly) {
      // Archived while these edits waited. They stay pending in case it is restored.
      setSyncState("error");
      showToast({
        title: "Your latest changes were not saved",
        body: "This whiteboard was archived. Restore it to keep editing.",
        tone: "warning",
      });
      return;
    }
    if (heldForSpace.current.size > 0 && pending.some((element) => element.isDeleted)) {
      const included = new Set(pending.map(({ id }) => id));
      for (const id of heldForSpace.current) {
        const held = scene.current.get(id);
        if (held && !included.has(id)) pending.push(held);
      }
      heldForSpace.current.clear();
    }

    setSyncState("saving");
    const previous = pending.map(({ id }) => [id, synced.current.get(id)] as const);
    for (const { id, version } of pending) synced.current.set(id, version);
    try {
      const results = await Promise.all(
        chunkWhiteboardElements(pending.map((element) => JSON.stringify(element))).map((chunk) =>
          saveElements({ boardId, elements: chunk }),
        ),
      );
      const rejected = results.flatMap((result) => result.rejected);
      const wasFull = heldForSpace.current.size > 0;
      for (const { id } of pending) heldForSpace.current.delete(id);
      for (const { elementId, kind } of rejected) if (kind === "full") heldForSpace.current.add(elementId);
      const invalid = rejected.find(({ kind }) => kind === "invalid");
      if (invalid) showToast({ title: "Some shapes could not be saved", body: invalid.reason, tone: "warning" });
      if (heldForSpace.current.size > 0 && !wasFull) {
        showToast({ title: "This whiteboard is full", body: "Erase something to save your newest shapes.", tone: "warning" });
      }
      setSyncState(rejected.length > 0 || heldForSpace.current.size > 0 ? "error" : "saved");
      setSaveCount((count) => count + 1);
    } catch (error) {
      // Forget the optimistic versions so the next edit sends these again.
      for (const [id, version] of previous) {
        if (version === undefined) synced.current.delete(id);
        else synced.current.set(id, version);
      }
      setSyncState("error");
      showToast({ title: "Whiteboard changes not saved", body: boardErrorMessage(error), tone: "warning" });
    }
  }, [boardId, readOnly, saveElements, showToast]);

  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  /** Resolves once every local edit has been sent, or has failed to send. */
  const flush = useCallback(async () => {
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    await inFlight.current;
    const run = sendRef.current();
    inFlight.current = run;
    await run;
    if (inFlight.current === run) inFlight.current = null;
  }, []);

  // Send anything left when the board closes.
  useEffect(() => () => void flush(), [flush]);

  const write = useCallback(
    (next: readonly BoardElement[]) => {
      for (const element of next) {
        scene.current.set(element.id, element);
        ownNonces.current.add(element.versionNonce);
      }
      publish();
      flushTimer.current ??= setTimeout(() => void flush(), FLUSH_INTERVAL_MS);
    },
    [flush, publish],
  );

  const syncHistorySize = useCallback(() => {
    setHistorySize({ undo: undoSteps.current.length, redo: redoSteps.current.length });
  }, []);

  /** Adds new shapes or new versions of existing ones as one undoable edit. */
  const commit = useCallback(
    (next: readonly BoardElement[]) => {
      if (next.length === 0) return;
      undoSteps.current.push(next.map((element) => scene.current.get(element.id) ?? { ...element, isDeleted: true }));
      if (undoSteps.current.length > MAX_UNDO_STEPS) undoSteps.current.shift();
      redoSteps.current = [];
      write(next);
      syncHistorySize();
    },
    [syncHistorySize, write],
  );

  const step = useCallback(
    (from: UndoStep[], to: UndoStep[]) => {
      const targets = from.pop();
      if (!targets) return;
      const inverse: BoardElement[] = [];
      const next: BoardElement[] = [];
      for (const target of targets) {
        const current = scene.current.get(target.id);
        // Someone else changed this shape since; undoing would discard their work.
        if (!current || !ownNonces.current.has(current.versionNonce)) continue;
        inverse.push(current);
        next.push(revise({ ...target, version: current.version }, { versionNonce: newNonce() }));
      }
      if (next.length > 0) {
        to.push(inverse);
        write(next);
      }
      syncHistorySize();
    },
    [syncHistorySize, write],
  );

  const undo = useCallback(() => step(undoSteps.current, redoSteps.current), [step]);
  const redo = useCallback(() => step(redoSteps.current, undoSteps.current), [step]);

  return useMemo(
    () => ({ elements, loaded, syncState, saveCount, commit, undo, redo, canUndo: historySize.undo > 0, canRedo: historySize.redo > 0, flush }),
    [commit, elements, flush, historySize, loaded, redo, saveCount, syncState, undo],
  );
}
