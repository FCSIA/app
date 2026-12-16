import type { PaginationOptions } from "convex/server";
import { CliError } from "../core/errors";

export async function readReportPages<T>(
  limit: number,
  load: (paginationOpts: PaginationOptions) => Promise<{ page: T[]; continueCursor: string; isDone: boolean }>,
) {
  const items: T[] = [];
  let cursor: string | null = null;
  for (;;) {
    const result = await load({ cursor, numItems: limit - items.length });
    items.push(...result.page);
    if (result.isDone || items.length >= limit) return { items, hasMore: !result.isDone };
    if (!result.continueCursor || result.continueCursor === cursor) {
      throw new CliError("platform", "invalid_report_cursor", "The report queue stopped before completing.");
    }
    cursor = result.continueCursor;
  }
}
