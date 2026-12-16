import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const FLEX_CREDITS_REQUIRED_PER_YEAR = 12;
export const FLEX_CREDITS_REQUIRED_PER_SEMESTER = 6;

const MAX_ATTENDANCES = 2_000;

/**
 * A student's Flex attendance rows whose Friday falls inside `range`, each with
 * its Friday. A credit is a PRESENT row, so `presentOnly` skips reading the
 * Friday of the others.
 */
export async function flexAttendancesInRange(
  ctx: QueryCtx | MutationCtx,
  studentId: Id<"users">,
  range: { start: number; end: number },
  options: {
    presentOnly?: boolean;
    limit?: number;
    loadFriday?: (id: Id<"flexFridays">) => Promise<Doc<"flexFridays"> | null>;
  } = {},
) {
  // The two index ranges are disjoint, including during the backfill. Once
  // backfilled the second lookup returns no rows, regardless of history size.
  const limit = options.limit ?? MAX_ATTENDANCES;
  const [dated, legacy] = await Promise.all([
    ctx.db.query("flexAttendances")
      .withIndex("by_studentId_and_fridayDate", q => q.eq("studentId", studentId)
        .gte("fridayDate", range.start).lte("fridayDate", range.end))
      .take(limit + 1),
    ctx.db.query("flexAttendances")
      .withIndex("by_studentId_and_fridayDate", q => q.eq("studentId", studentId)
        .eq("fridayDate", undefined))
      .take(MAX_ATTENDANCES + 1),
  ]);
  if (legacy.length > MAX_ATTENDANCES) {
    throw new ConvexError("Flex attendance history needs to finish indexing.");
  }
  const overflow = () => new ConvexError("Too many Flex attendance records for this date range.");
  if (dated.length > limit) throw overflow();
  const rows = dated.concat(legacy);
  const inRange = await Promise.all(
    rows.map(async (attendance) => {
      if (options.presentOnly && attendance.status !== "PRESENT") return null;
      const friday = await (options.loadFriday?.(attendance.flexFridayId) ?? ctx.db.get(attendance.flexFridayId));
      if (!friday || friday.date < range.start || friday.date > range.end) return null;
      return { attendance, friday };
    }),
  );
  const matches = inRange.filter(
    (row): row is { attendance: Doc<"flexAttendances">; friday: Doc<"flexFridays"> } => row !== null,
  );
  if (matches.length > limit) throw overflow();
  return matches;
}

export function semesterRanges(startYear: number) {
  return [
    {
      key: "FALL" as const,
      label: `Fall ${startYear}`,
      start: new Date(startYear, 7, 1).getTime(),
      end: new Date(startYear, 11, 31, 23, 59, 59, 999).getTime(),
    },
    {
      key: "SPRING" as const,
      label: `Spring ${startYear + 1}`,
      start: new Date(startYear + 1, 0, 1).getTime(),
      end: new Date(startYear + 1, 4, 31, 23, 59, 59, 999).getTime(),
    },
  ] as const;
}
