---
tags: [database, migrations, convex]
---

# Data Evolution

[Home](../index.md)

The initial port favors clean Convex-native data over preserving old local demo
database IDs. Future schema changes should be planned as Convex-to-Convex data
evolution work.

## Widen, Migrate, Narrow

For breaking data changes:

1. Widen the schema to accept old and new shapes.
2. Deploy readers/writers that can handle both.
3. Backfill existing documents in bounded batches.
4. Narrow validators after old shapes are gone.

Do not run one giant mutation over a large table. Batch work and schedule
continuation when needed.

### Staging the narrow step

Since Convex 1.47, `defineTable(...).staged({...})` declares the narrowed
validator next to the widened one. The widened validator stays enforced while
Convex checks existing documents and new writes against the staged one, so the
narrowing can land with the widen release without blocking a deploy.
`npx convex deploy --dry-run` reports each staged table as validating,
validated, or failed. Run the backfill, and once a table reports validated,
move the staged fields into `defineTable` and drop `.staged()`.

To rehearse on real data first, create a throwaway deployment with
`npx convex deployment create dev/<name> --type dev --expiration "in 2 days"`,
import a prod snapshot into it, push, run the migration there, and check the
staged status before touching prod. Delete the local snapshot afterwards.

Staged now, each waiting on its migration in production:

| Table | Staged change | Migration |
| --- | --- | --- |
| `events` | drop `isInactive`, `deactivatedAt`, `DRAFT`, `APPROVED` | `events/migrations:dropUnusedLifecycleFields` |
| `notificationPreferences` | drop `enabled` (use `level`) | `notifications/migrations:foldPreferenceEnabledIntoLevel` |
| `auditEvents` | one typed variant per action (`audit/_spec.ts`): canonical record type, fixed category, per-action `meta` | `audit/migrations:typeAuditEvents` |

When a table reports validated, apply the staged change: move the staged
fields into `defineTable`, drop `.staged()`, and delete the finished migration
along with any code that still reads the removed field or status (for example
`preferenceIsOn` honoring a legacy `enabled: false`), since those no longer
typecheck against the narrowed schema.

Rolling back past the release that started these changes needs a backfill
first. Older releases require `events.isInactive` and
`notificationPreferences.enabled`, while this release stops writing them
immediately: every event created or preference changed afterwards lacks the
field, and so does every row the migrations touched. An older tag's
`npx convex deploy` is then rejected by schema validation. The same goes for
the fields this release adds to `moderationReports`, which older schemas do
not declare. Before deploying an older tag, set `isInactive: false` on every
event and `enabled: level !== "OFF"` on every preference, and unset
`githubIssueSyncQueuedAt` and `githubIssuePushingSince` on every report. The
later `githubIssueDecidedAt` field needs the same before deploying a tag
without it.

`auditEvents` adds top-level `source` and `impersonatedByUserId`, which the
migration also moves out of older rows' `meta`. Before deploying a tag from
before them, move both back into `meta` (`auditSource: "system"`,
`impersonatedByUserId`) and unset them.

## Running Backfills

The `events.by_clubId_and_status_and_startAt` index can ship in one deploy: production had
no events on Dec 26, 2026, so there is nothing to backfill.

Channel subtitles are retired in two steps. Deploy the readers and writers that
stop using `clubChannels.description`, then run `clubs/migrations:clearChannelDescriptions`
and wait for it to finish. Only after it completes, remove the optional
`description` field from `clubChannels` in `schema.ts` and deploy that narrowing.
The create and update mutations accept but ignore the legacy `description` argument
for installed clients; remove those arguments with the field once those clients
are no longer supported.
Do not run the migration as part of the code change.

Migrations live beside the domain they belong to (`src/announcements/migrations.ts`,
`src/clubs/migrations.ts`, `src/flexFriday/migrations.ts`,
`src/schedule/migrations.ts`) and run from the CLI:

```bash
direnv exec . pnpm --filter cvx exec convex run announcements/migrations:backfillCommentCount
```

```bash
direnv exec . pnpm --filter cvx exec convex run clubs/migrations:backfillClubCounts
```

```bash
direnv exec . pnpm --filter cvx exec convex run flexFriday/migrations:backfillFlexSessionCount
```

`convex.json` lives in `apps/convex`, so a root-level `npx convex run` cannot
find the project, and `direnv exec .` is what supplies this repository's Node
version and deployment selection.

Readers fall back to the old shape until a backfill finishes, so a deploy is
never blocked on one. `announcements.commentCount` counts comments the slow way
when the field is missing, `clubs.memberCount` / `clubs.channelCount` read every
membership and channel row, and `flexFridays.sessionCount` reads every session
row; running the backfills is what retires those scans.

Denormalized counters only stay honest if every writer moves them. Route the
writes through the domain's own helper — `adjustCommentCount` for announcements,
`adjustClubCounts` and `recountClub` for clubs, `adjustFlexSessionCount` for Flex
Fridays — rather than patching the field at a call site, and call it before the
insert or delete it accounts for, so the one-time fallback count describes the
state the delta applies to.

## Backfill Candidates

- notification counters,
- audit search fields,
- wrapped summary snapshots,
- storage metadata cleanup,
- future school-year rollover data.

## Tooling Direction

Use Convex-native batched mutations first. If the app needs durable, repeatable
data jobs, evaluate `@convex-dev/migrations`, Workpool, or Workflow in the
specific domain plan.

## Related

- [Seed and reset](../backend/seed-and-reset.md)
- [Schema map](schema-map.md)
