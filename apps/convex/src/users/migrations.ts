import { Migrations } from "@convex-dev/migrations";
import { components } from "../_generated/api";
import type { DataModel } from "../_generated/dataModel";
import { syncRosterSearch } from "./_rosterSearch";

const migrations = new Migrations<DataModel>(components.migrations);

export const backfillRosterSearch = migrations.define({
  table: "users",
  batchSize: 50,
  migrateOne: async (ctx, user) => {
    if (!user.rosterSearchId) await syncRosterSearch(ctx, user);
  },
});
