---
tags: [architecture, convex, frontend, audit]
---

# Convex and TanStack DB in the admin panel and other views

December 15, 2026 · [Source revision 20b64d39](https://github.com/FCSIA/ia-app/tree/20b64d397bb8398e3f2d8c77569f76e11c1ed16d) · v0.8.53

**Keep Convex and TanStack Table.** The web app uses TanStack Table 8.21.3 through the Fluid [DataTable](../../apps/web/src/components/ui/data-table.tsx). Neither client uses TanStack DB. The workspace manifests, lockfile and application source have no DB, React DB, Convex collection adapter or TanStack Query integration. Both clients use Convex 1.51.0.

## What changed after the audit

The findings below describe the linked baseline. The implementation keeps Convex authoritative and uses local state for drafts, selection and pending commands. No new client database or offline write queue was added.

| Area | Behavior after the fixes |
| --- | --- |
| [Users](../../apps/web/src/app/admin/_components/users/users-section.tsx) | Selection follows eligible live rows and the current viewer. Changes invalidate confirmation. One deletion accepts up to 30 IDs. Commands lock their targets and enforce action-specific access. A single role change applies to the current set. Whole-set replacement compares the original roles. Plain and filtered text search share substring matching, including email, for authorized staff. Sparse pages retain navigation. |
| [Reports and Feedback](../../apps/convex/src/moderation/reports.ts) | Queues page independently by time and status. Summaries omit image payloads and response history. Feedback search checks response bodies on the server. Current clients submit the status the reviewer saw. Legacy callers can still omit it. |
| [Schedule](../../apps/web/src/app/schedule/_components/ScheduleWorkspaceProvider.tsx) | First saves default to private on both clients. Saves compare the base revision in the mutation. Editors preserve conflicting drafts for a choice. Web keeps edits made during save and mobile locks editing during submission. |
| [Offline reads](../../apps/mobile/src/lib/offline-cache.ts) | Home, My Week and Flex pass require a live verified account. Snapshots expire at the next school midnight or 24 hours, whichever comes first. A live null invalidates storage. A cold offline start without verified identity cannot recover a previous user's data. A saved pass cannot establish check-in readiness. |
| [Navigation](../../apps/shared/convex-react.ts) and [Audit](../../apps/web/src/app/admin/_components/audit/audit-pagination.ts) | Both clients release navigation watches on viewer changes. Search and cursor reads bypass idle retention. Audit distinguishes loaded rows from totals and issues at most three additional page requests per Next action, even when scans return no matches. |
| [Courses and notifications](../../apps/web/src/app/sparse-pages.test.tsx) | Course browsing combines department and pathway. Both lists let users continue after zero matches. Notifications search only the loaded history and label it accordingly. |
| [Analytics](../../apps/convex/src/analytics/analytics.test.ts) and [Wrapped](../../apps/convex/src/wrapped/snapshots.ts) | The 30, 90 and 180 day push windows end today. Usage windows end yesterday. Wrapped compares each eligible student with their snapshot for the selected year and waits for all status pages before showing totals. Missing includes outdated snapshots. |
| [Calendar](../../apps/convex/src/events/calendar.ts) | Entries lasting at most two days have a bounded start-time window. Longer entries and legacy rows use a separate overlap check that can scan older starts. Accepted invitations track moves of the underlying reminder. Future entries no longer consume the requested range's allowance. |
| [Student export](../../apps/shared/student-roster-export.ts) | The client requests pages on demand and rejects a broken continuation. Every page rechecks access and the original viewer. Accounts created after the first page are excluded. Later edits and deletions can affect unread pages, so this is not a point-in-time snapshot. |

### Release and verification

Coordinate the backend and client releases. Older clients that omit `expectedRevision` on a schedule save or `expectedRoles` on a whole-set role replacement must update to perform those writes. The legacy Wrapped status and roster export endpoints keep their old result shapes and fail explicitly above their 5,000-row limits.

After the new fields, indexes and writers are available, run the following migrations on an authorized deployment. Check completion for each migration before retiring legacy reads.

- [Calendar migrations](../../apps/convex/src/events/migrations.ts) include `events/migrations:backfillCalendarEntries`, `events/migrations:backfillExternalCalendarEvents` and `events/migrations:backfillCalendarInvites`. More than 2,000 unindexed accepted invitations for a recipient produces an explicit indexing error. An accepted invitation whose entry no longer exists becomes declined.
- [Queue migration](../../apps/convex/src/moderation/reports.ts) uses `moderation/reports:backfillReportQueues` to classify old reports and populate feedback counts.
- [Attendance migration](../../apps/convex/src/flexFriday/migrations.ts) uses `flexFriday/migrations:backfillAttendanceFridayDates` to index existing marks by the original Friday. Until it finishes, queries still read each student's undated rows. Marks with a missing Friday remain undated and do not earn credit.

[Calendar tests](../../apps/convex/src/calendar.test.ts) and [queue tests](../../apps/convex/src/moderation/reportQueues.test.ts) exercise each backfill twice against in-memory legacy fixtures and compare the visible results. Local checks do not establish completion on a shared deployment.

### Attendance read cost

The [shared credit reader](../../apps/convex/src/flexFriday/_credits.ts) now ranges over student ID and Friday date for the roster, student credits and Wrapped. It reads older undated marks in a separate index range during the migration. This adds one empty lookup per student after the backfill and avoids scanning other years.

The [regression test](../../apps/convex/src/users/rosterAttendance.test.ts) measures Convex test transaction reads during roster hydration for 50 students sharing 12 Fridays in each of four school years. The same 12 credits per student survive a partial backfill and a rerun.

| Fixture state | Attendance rows | Shared Fridays | Documents read |
| --- | ---: | ---: | ---: |
| All marks undated | 2,400 | 48 | 2,448 |
| All marks indexed | 600 | 12 | 612 |

The 75% reduction applies to documents read in this fixture. Production latency, transferred bytes and billing remain unmeasured.

## Original findings at 20b64d39

The strongest case for change is correctness. A live row can leave a page while remaining selected for deletion. Two staff edits can overwrite each other. A queue can appear empty while unresolved work exists. Each failure survives a direct port of the current queries and commands to a local database.

The tangled code clusters in three places. **Users** coordinates a search draft, URL, deferred query, cursor stack, retained page, selection and several commands. **Lists** disagree on whether an empty page means the search is over. **Caches** have different rules for how long previous results survive and who may see them. Start by specifying these behaviors, then extract the parts that have the same rules.

## Evidence and scope

I traced all eight [web admin destinations](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/lib/admin-sections.ts), sampled the corresponding mobile workflows, and followed data through schedules, courses, notifications, calendar, announcements and chat. This is a source and local behavior audit. It does not establish production incidence, latency or a complete authorization review.

- **Reproduced** means a synthetic test observed the behavior at this revision. Nine Convex tests used in-memory fixtures and mocked identity. Four web tests exercised React or the subscription cache, and one tested the mobile hook with mocked storage and connectivity. The probes characterize current behavior. The scenarios below describe what to test when repairing it.
- **Source** means the relevant branches were traced without executing the complete interaction. No production data, shared deployment, browser session or physical device was used.
- Separately, 132 existing tests passed across the selected backend, web and mobile suites. These included audit cursor splits, roster credits, feedback review, analytics, calendar invites, chat retries, announcements, inbox reconciliation, table selection, schedule date changes and mobile prewarming.

## Highest priority

### 1. A user can remain selected after leaving the live page · Reproduced

Select A, then replace the page with B under the same search, filters, page number and size. The actual Users section retained A and kept **Delete 1 selected** enabled. The test supplied reactive rows through a stub and stopped before deletion. [Selection and submission](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/users/users-section.tsx#L292) use the stored IDs. The confirmation shows only a count. A rename or status change can move a still-valid account outside the displayed results. [Server checks](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/admin.ts#L902) enforce authority and existence, but cannot infer which rows the administrator can still see.

Reconcile page-local selection with current eligible IDs. Invalidate an open confirmation if its targets change. Require a fresh review for changes, including a viewer change. The table also offers 50 rows per page and permits selecting more than 30. A 31-ID request was rejected by the server. Share the limit and explain it before confirmation. Preserve the server guard and avoid silently splitting a destructive operation.

### 2. Two valid permission changes can undo each other · Reproduced

Start with Teacher. From that same snapshot, one admin adds Sponsor and another adds Support Staff. Both saves succeeded. Only Teacher and Support Staff remained. The [web menu](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/users/user-permissions-popover.tsx#L59) constructs a replacement array. [Mobile](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/src/features/admin/user-management-screen.tsx#L81) copies a row into a sheet draft. [assignRoles](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/admin.ts#L974) checks privileges and [replaces the set](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/_lib.ts#L438). Serial execution cannot recover the second caller's original intent.

Send an explicit grant or revoke for single toggles. For whole-set editors, compare the expected role set or revision inside the mutation and return a conflict on mismatch. Keep tier checks, audit, counters and session revocation together. [Feedback review](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/moderation/reports.ts#L457) already demonstrates a narrower expected-status check.

### 3. Reports and Feedback can hide pending work · Reproduced in both directions

Insert one pending feedback item followed by 200 newer moderation items. The feedback list was empty while direct lookup still returned the item. Reverse the kinds and the moderation list was empty. [loadReports](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/moderation/reports.ts#L240) takes 200 before separating queues. [Feedback](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/feedback-section.tsx#L148) and [Reports](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/moderation-section.tsx#L319) search and count the subset. Mobile's status filter narrows the starting range but still mixes kinds within that range.

Index by queue and time, with status where needed. Return a cursor, distinguish loaded counts from totals, and test a match beyond 200 within a single queue too. Keep authorization on each query. Return lightweight summaries and fetch response history and images on demand. If response text must remain searchable, provide server search before removing it from the list.

### 4. Mobile snapshots lack account and date boundaries · Hook reproduced, impact conditional

With storage retained across remounts, [useOfflineValue](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/src/lib/offline-cache.ts#L29) returned the prior schedule while the next live value was undefined, even online. A live null also fell back to storage. [Normal sign-out](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/src/lib/sign-out.ts) clears the offline prefix. The probe deliberately simulated surviving storage and does not demonstrate a real account disclosure.

[My Week](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/src/features/calendar/MyWeekView.tsx#L44), [Flex pass](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/app/flex-friday/pass.tsx#L15) and [Home](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/app/%28tabs%29/dashboard.tsx#L171) use fixed keys. Home's key also omits the school date. The pass combines two cached lists with a separately resolved name and can say “Ready for check-in” beside a stale banner. Scope entries by verified account, date or term, and schema version. Reset synchronously on key changes, ignore late reads, expire old data and treat authoritative absence separately from loading. Test expiry, account switching and delayed storage completion before adding more persistence.

### 5. A real schedule change can discard a dirty draft · Reproduced

Edit a class and visibility locally. Change the selected date while a fresh copy of the same schedule ID arrives with a different saved lunch period. Both unsaved edits disappeared and the draft became clean. The [provider](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/schedule/_components/ScheduleWorkspaceProvider.tsx#L107) correctly preserves edits across equivalent copies. The [save mutation](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/schedule/dashboard.ts#L176) replaces entries without a base revision.

Track base, draft and incoming versions. Preserve a dirty draft on divergence and ask for a resolution before replacing it. Test edits during an in-flight save. Also align first-save privacy defaults. Web starts private while [mobile](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/src/features/calendar/MyWeekView.tsx#L84) enables sharing with friends for a new schedule. That difference is source evidence, independent of the draft test.

## Additional failures and their smallest fixes

| View | What happened | Change to test |
| --- | --- | --- |
| [Users commands](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_hooks/use-admin-users.ts#L130) · Reproduced | Start activation and deactivation on two rows. Completion of the first cleared the shared pending flag while the other promise was outstanding. Several unrelated buttons consume that flag. | Track pending operations by target and command, or enforce exclusion at the command boundary. Test both completion orders and rejection. |
| [Users permissions](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/users/users-section.tsx#L309) · Source | Support staff can enter Users. Web hides their student password reset behind `canManageUser`, yet offers activation for inactive accounts and role edits for ordinary targets. The server permits the former and rejects the latter two. | Use the [shared reset predicate](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/shared/roles.ts#L180) as mobile does. Align per-action eligibility with server tier checks, including equal-tier targets. Test the actor × target matrix. |
| [Users search](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_hooks/use-admin-users.ts#L54) · Reproduced | A word present only in a student's email returned nothing. Adding Status = Active made the student appear. Plain search uses [indexed name and ID text](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/_lib.ts#L172). [Structured search](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/_roster.ts#L138) includes email and uses substring matching. | Define the same searchable fields and matching rules for both paths. Test that adding a filter cannot introduce new matches. Preserve email access boundaries when designing any index. |
| [Analytics → Notifications](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/analytics/analytics-section.tsx#L296) · Reproduced | Last 180 days ends yesterday. Push health extends the end through today without shifting the start. The [inclusive validator](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/analytics/dashboard.ts#L31) accepted 180 dates and rejected 181. | Share one inclusive range helper. If push health includes today, move its start and chart label forward a day. Test every preset. |
| [Wrapped](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/wrapped/snapshots.ts#L399) · Reproduced | Generate a snapshot for A, deactivate A, then add eligible B. Status reported one eligible, one generated and zero missing. [Generate missing](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/wrapped-snapshots-section.tsx#L60) is then disabled. | Count eligible users lacking a current snapshot by identity. Independent totals also have separate 5,000-row limits. Keep the existing batched generator. |
| [Courses](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/courses/catalog.ts#L119) · Reproduced | Without text search, department overrides pathway. A mixed department returned 40 wrong-pathway rows. With grade filtering, the first 40 candidates yielded zero matches and a valid cursor. Row 41 matched. [Web](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/courses/page.tsx#L162) hides continuation when empty. | Apply both predicates and keep continuation reachable through sparse pages. Compare search and browse for every combination. |
| [Notifications](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/notifications/page.tsx#L385) · Source | Local search over the first 50 can yield zero matches. That hides Load more even if row 51 matches. The unfiltered count also labels loaded rows as total. | Drive continuation from cursor status. Label loaded-only search or implement history search. [Announcements](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/announcements/page.tsx#L648) already offers continuation on zero local matches. |
| [Calendar](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/events/calendar.ts#L113) · Reproduced | An empty interval failed with 1,001 later school entries. The end-time scan caps rows before excluding future starts. Shortening the requested end cannot help. Accepted invites also hit a cap before date filtering. | Index overlap candidates by a suitable time bucket or enforce a documented span bound with an explicit long-event path. Test future-only, spanning, shared and imported events. |
| [Student roster export](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_hooks/use-admin-schedule-import.ts#L41) · Source | Mounting the import screen subscribes to names, IDs and emails before any export request. [Export](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/admin.ts#L710) stops at 5,000 with no truncation signal. | Fetch only on explicit export, page to completion with a defined snapshot policy, and detect incomplete output. Never persist generated credentials in a collection. |

## Which complexity earns its keep?

**Keep the audit log's server-side search.** [The query](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/audit/events.ts#L187) merges ordered indexes, handles historical aliases, filters before expensive context reads and budgets each scan at 100 candidate rows or about 2 MiB. Those are scan budgets, not a bound on all related reads. [The pager](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_components/audit/audit-table.tsx#L286) bridges 50-item requests to 20-row display pages, including empty batches. [Counts](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/audit/events.ts#L274) distinguish exact totals from candidate ranges. Preserve those semantics. Extract and test the next-page transition separately from the table. A single Next can chain many scans for a rare match. Measure requests per click and support cancellation or an explicit scan budget.

**Separate subscription lifetime from data ownership.** [Web](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/lib/convex-react.ts#L63) and [mobile](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/mobile/src/lib/convex-react.ts#L61) have nearly identical watch, reference-count, expiry and eviction code. These are live subscriptions. Convex still owns the values. A fake-clock web probe released 45 distinct roster searches. Forty watches remained at 299,999 ms and zero at 300,000 ms. This measures retention only. It says nothing about network bytes or billing. Paginated hooks bypass this mechanism, but Users calls ordinary `useQuery` with a cursor, so those pages qualify.

Share one tested lifetime policy. Keep high-reuse navigation reads warm. Give typed searches, detail lookups and exports a shorter or zero idle lifetime. Test sign-out and direct identity changes. React's `useDeferredValue` does not cap request frequency. [Roster hydration](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/users/_roster.ts#L61) memoizes Fridays within a request, yet [attendance lookup](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/flexFriday/_credits.ts#L23) collects a student's history before excluding other years. Measure that read amplification before considering per-year summaries.

**Keep feature rules local.** [CSV revision guards](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/admin/_hooks/use-roster-csv-file.ts) prevent an obsolete file read replacing a new preview. [Chat](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/shared/chat/optimistic-message.ts) already shares optimistic timeline and thread updates, with [server retry identity](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/convex/src/clubs/channels.ts#L808). Calendar rescheduling checks the expected start. Preserve these domain rules. Share the repeated report mutation handling and test stale-status rejection. Avoid a universal hook that treats bounded tables, sparse history, exports and editable drafts alike.

## Corrections to the Convex versus TanStack DB report

1. **Distinguish committed results from optimistic edits.** [Convex React](https://docs.convex.dev/client/react/overview) updates subscribed results consistently after a commit. Manual edits apply to the [optimistic interval](https://docs.convex.dev/client/react/optimistic-updates). One native handler can cover several cached queries. [TanStack DB](https://tanstack.com/db/latest/docs/overview) incrementally updates live queries over shared collection rows. It cannot infer relationships among unrelated server projections, keep arbitrary server counts optimistic, or resolve two conflicting decisions.
2. **Optimism has prerequisites.** The [Convex adapter](https://tanstack.com/db/latest/docs/collections/convex-collection) accepts the existing React client. Writes through a collection need handlers, stable keys and reconciliation. Direct Convex mutations do not become optimistic by installing the adapter. Optimistic inserts need a key the server returns. Several separately dispatched mutations remain separate transactions. Test cross-collection consistency before relying on it.
3. **The paginated adapter defaults to 10,000 rows.** Eager pagination subscribes through exhaustion. Oversized initial results fail. Later growth can leave the last accepted snapshot visible with an error. On-demand mode caps the retained prefix and requires a fixed numeric leading order. Offset and ties can fetch extra rows. Server filters still belong in query arguments. This cannot directly express surname order, search relevance, or an arbitrary audit predicate. Even with numeric timestamps, test stream cursors, splits and equal timestamps. [Pagination contract](https://tanstack.com/db/latest/docs/collections/convex-collection)
4. **Separate offline reads from durable writes.** The app already has limited mobile snapshots. [Offline transactions](https://tanstack.com/db/latest/docs/guides/offline-transactions) require a separate outbox, durable storage, stable mutation identities, idempotent server handling and retry policy. A visible optimistic edit is no proof of durability. Revalidate authorization at replay. Keep administrative deletion, role changes and password resets online.
5. **Update the sample and remove the timings.** The [1.0 RC migration guide](https://tanstack.com/db/latest/docs/guides/migrate-to-1-0-rc) removes the dependency-array form. A structured query captures the filter value directly.

   ```tsx
   const { data: tasks } = useLiveQuery({
     query: (q) => q.from({ task: taskCollection })
       .where(({ task }) => eq(task.completed, completed)),
   })
   ```

The report's 100/3/1 ms examples give no evidence about this app. A server aggregate with 100 output rows says little about rows scanned. Incremental local computation says little about the size of a replacement source snapshot. The [November measurements](../reference/production-performance-2026-11-02.md) covered a small sample of server executions, including the older `listPage` audit path. They do not measure today's `listFilteredPage` or end-to-end interaction time.

## When to reconsider

If profiling the corrected views shows expensive repeated local joins, try a **read-only, memory-only course planner** combining a complete, authorized catalog with a schedule draft. Verify completeness first. Today's [schedule catalog](https://github.com/FCSIA/ia-app/blob/20b64d397bb8398e3f2d8c77569f76e11c1ed16d/apps/web/src/app/schedule/_components/ScheduleWorkspaceProvider.tsx#L102) requests at most 200 courses. The strongest existing multi-view write case is chat, but its paging, permissions, attachments and delivery rules make it a poor first experiment.

Compare Convex plus ordinary derived arrays and Table against the same Convex payload plus DB. Replay cold open, repeat navigation, filter changes, one-row updates, reconnect and account change on desktop and a lower-end phone. Record p50/p95 input-to-paint and time to correct results separately, plus JS time, heap, initial and update bytes, active watches and backend reads. Check row IDs, order, counts and access boundaries after every step. Adopt only if a measured interaction problem improves materially without unacceptable cold-load, memory, correctness or privacy costs. If reads or rendering dominate, address those directly.

See also [Client state ownership](client-state-ownership.md).
