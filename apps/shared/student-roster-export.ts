import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { api } from "../convex/src/_generated/api";

type ExportQuery = typeof api.users.admin.exportStudentsPage;
type ExportPage = FunctionReturnType<ExportQuery>;

export async function readStudentRoster(
  loadPage: (args: FunctionArgs<ExportQuery>) => Promise<ExportPage>,
  signal?: AbortSignal,
) {
  const students: ExportPage["page"] = [];
  const cursors = new Set<string>();
  let snapshot: ExportPage["snapshot"] | undefined;
  let cursor: string | null = null;
  for (;;) {
    if (signal?.aborted) throw new Error("The roster export was canceled.");
    const result = await loadPage({ paginationOpts: { cursor, numItems: 200 }, snapshot });
    if (signal?.aborted) throw new Error("The roster export was canceled.");
    if (result.pageStatus === "SplitRequired") {
      throw new Error("The roster export received an incomplete page. Start the export again.");
    }
    if (snapshot && (result.snapshot.viewerId !== snapshot.viewerId ||
        result.snapshot.through !== snapshot.through)) {
      throw new Error("The roster export changed before it completed. Start the export again.");
    }
    snapshot = result.snapshot;
    students.push(...result.page);
    if (result.isDone) break;
    cursor = result.continueCursor;
    if (!cursor || cursors.has(cursor)) {
      throw new Error("The roster export stopped before all pages were read.");
    }
    cursors.add(cursor);
  }

  return students.sort((left, right) =>
    left.lastName.localeCompare(right.lastName) ||
    left.firstName.localeCompare(right.firstName) ||
    left.uniqueId.localeCompare(right.uniqueId));
}
