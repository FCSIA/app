import { useState } from "react";
import { View } from "react-native";
import { Archive, ArchiveRestore, Copy, Pencil, Share } from "lucide-react-native";
import { Button, CompactList, CompactListItem, Sheet, TextField } from "@/components/ui";
import { spacing } from "@/lib/tokens";
import { MAX_WHITEBOARD_TITLE_CHARACTERS } from "~/apps/shared/chat/whiteboard-limits";
import type { BoardSummary } from "./board-actions";

/** The name a new board gets, which nobody wants to edit letter by letter. */
const DEFAULT_TITLE = "Untitled whiteboard";

type BoardMenuSheetProps = {
  board: BoardSummary | null;
  onClose: () => void;
  onRename: (board: BoardSummary, title: string) => void;
  onDuplicate: (board: BoardSummary) => void;
  onArchive: (board: BoardSummary, archived: boolean) => void;
  onShare: (board: BoardSummary) => void;
};

/** Everything that can be done to a board, with renaming in place. */
export function BoardMenuSheet({ board, onClose, onRename, onDuplicate, onArchive, onShare }: BoardMenuSheetProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const close = () => {
    setDraft(null);
    onClose();
  };
  const run = (action: (board: BoardSummary) => void) => () => {
    if (!board) return;
    close();
    action(board);
  };
  const save = run((target) => {
    const title = draft?.trim();
    if (title && title !== target.title) onRename(target, title);
  });

  return (
    <Sheet open={!!board} onClose={close} title={draft === null ? board?.title : "Rename whiteboard"}>
      {draft !== null ? (
        <View style={{ gap: spacing.md }}>
          <TextField
            autoFocus
            accessibilityLabel="Whiteboard name"
            placeholder="Whiteboard name"
            value={draft}
            maxLength={MAX_WHITEBOARD_TITLE_CHARACTERS}
            onChangeText={setDraft}
            returnKeyType="done"
            onSubmitEditing={save}
          />
          <Button title="Save" disabled={!draft.trim()} onPress={save} />
        </View>
      ) : board?.archivedAt === null ? (
        <CompactList>
          <CompactListItem icon={Pencil} title="Rename" onPress={() => setDraft(board.title === DEFAULT_TITLE ? "" : board.title)} />
          <CompactListItem icon={Copy} title="Duplicate" onPress={run(onDuplicate)} />
          <CompactListItem icon={Share} title="Share link" onPress={run(onShare)} />
          <CompactListItem icon={Archive} title="Archive" onPress={run((target) => onArchive(target, true))} />
        </CompactList>
      ) : (
        <CompactList>
          <CompactListItem icon={ArchiveRestore} title="Restore" onPress={run((target) => onArchive(target, false))} />
          <CompactListItem icon={Copy} title="Duplicate" onPress={run(onDuplicate)} />
        </CompactList>
      )}
    </Sheet>
  );
}
