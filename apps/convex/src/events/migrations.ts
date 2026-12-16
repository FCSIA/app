import { calendarSpan } from "./calendarRange";
import { Migrations } from "@convex-dev/migrations";
import { components } from "../_generated/api";
import type { DataModel } from "../_generated/dataModel";

const migrations = new Migrations<DataModel>(components.migrations);

/**
 * Remove `events.isInactive` and `events.deactivatedAt`. Nothing reads them:
 * an event's lifecycle is `status` alone. The staged validator also drops the
 * DRAFT and APPROVED statuses, which no application code ever writes, so this
 * migration does not rewrite them; if a stored row ever had one, the staged
 * validation reports it as failed instead of validated.
 *
 *   cd apps/convex && npx convex run events/migrations:dropUnusedLifecycleFields
 */
export const dropUnusedLifecycleFields = migrations.define({
  table: "events",
  batchSize: 200,
  migrateOne: (_ctx, event) => {
    if (event.isInactive === undefined && event.deactivatedAt === undefined) return;
    return { isInactive: undefined, deactivatedAt: undefined };
  },
});

export const backfillCalendarEntries = migrations.define({
  table: "calendarEntries",
  batchSize: 100,
  migrateOne: (_ctx, row) => {
    if (row.shortSpan === undefined) return calendarSpan(row);
  },
});

export const backfillExternalCalendarEvents = migrations.define({
  table: "externalCalendarEvents",
  batchSize: 100,
  migrateOne: (_ctx, row) => {
    if (row.shortSpan === undefined) return calendarSpan(row);
  },
});

export const backfillCalendarInvites = migrations.define({
  table: "calendarInvites",
  batchSize: 100,
  migrateOne: async (ctx, invite) => {
    if (invite.status !== "ACCEPTED" || invite.shortSpan !== undefined) return;
    const entry = await ctx.db.get(invite.calendarEntryId);
    if (entry) return calendarSpan(entry);
    return { status: "DECLINED" as const };
  },
});
