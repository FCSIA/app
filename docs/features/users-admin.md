---
tags: [feature, users, admin]
---

# Users and Admin

[Home](../index.md)

User management is handled through Convex functions and the Users page under Admin.

## What It Does

- Lists students and staff for admin workflows.
- Creates and links app users to Better Auth users.
- Imports and exports student rows by CSV, bulk-updates student grade and pathway fields by CSV, and imports administrator accounts by CSV.
- Uses one roster reader (`apps/shared/roster/`) on web, phone and the CLI. One bad row
  holds back the whole file, so a partly imported roster never happens.
- Activates, deactivates, bulk-deletes, assigns roles, and resets passwords.
- Lets each user set or clear an optional preferred display name in Profile & Settings on web and native.
- Stores dashboard widget order and optional desktop column positions for each user.

Each admin page has its own URL and title. Open permitted destinations under
**Admin** in the main sidebar or in **More** on mobile web. On narrow screens, the Users page shows compact person rows. Open a row to access the actions permitted for that person; search, filters, and pagination remain available.

The Users table opens with all users. The toolbar has searchable filters for grade, pathways, role, account
status, password reset, and Flex Friday progress. Select multiple values in
one filter to match any of them. Different filters apply together. Search by
name, school ID, or email, or open Search help for field-specific queries.
Filters and search terms are shareable through the URL.

Use **Columns** to reveal attendance and account fields, and the column header
menu to freeze columns while scrolling. Flex Friday totals cover the current
school year and use the same credit rules as the student dashboard. Staff
accounts have no Flex Friday totals.

## Profile settings

`/profile` uses one identity/navigation card beside unframed account, notification,
appearance, moderation, and release-note sections. The selected navigation label
provides context; panels avoid repeating it as a decorative title or subtitle.
Useful inner groups and quiet separators remain. The identity block has no
divider above its navigation. The document reserves a stable scrollbar gutter
so changing panel height does not move the centered layout horizontally.

## Source Files

- Backend: `apps/convex/src/users/`
- Auth helpers: `apps/convex/lib/currentUser.ts`
- Web auth helpers: `apps/web/src/lib/auth.ts`
- Admin UI: `apps/web/src/app/admin/`

## Convex Surface

- `api.users.me.me`
- `api.users.me.updateDashboardLayout`
- `api.users.me.updatePreferredName`
- `api.users.auth.changePassword`
- `api.users.admin.list`
- `api.users.admin.createUser`
- `api.users.admin.importStudents`
- `api.users.admin.updateStudents`
- `api.users.admin.importAdministrators`
- `api.users.admin.exportStudentsPage`
- `api.users.admin.activate`
- `api.users.admin.deactivate`
- `api.users.admin.deleteUsers`
- `api.users.admin.assignRoles`
- `api.users.admin.resetPassword`
- `api.users.safety.listBlocked`, `block`, `unblock` (iPhone app)
- `api.users.safety.myDeletionRequest`, `requestDeletion`, `cancelDeletionRequest`
- `api.users.safety.listDeletionRequests` (super admins)

## Data Model

The `users` table stores app profile data, role arrays, grade/pathway metadata,
active state, and Better Auth linkage via `authUserId`.

Dashboard preferences keep `dashboardLayout` as the mobile reading order and
`dashboardColumns` as two optional desktop columns. Legacy flat preferences retain
their alternating split. Fresh defaults balance once after widget heights settle;
manual moves remain in their chosen columns. In the two-column edit view,
**Balance layout** enables when rearranging can meaningfully shorten the page,
with a brief animation and Undo. Done persists both preferences to the signed-in
user only, and keeps the editor open if saving fails. Older clients that save
only a flat order clear stale desktop positions.

`preferredName` is optional and represents the complete display name. The shared
`apps/shared/user-name.ts` helpers select it when present, otherwise the regular
first and last name. Greetings preserve the regular first-name fallback.
Profile names, chat authors (including existing and optimistic messages), mentions,
club directories, schedules, calendars, announcements, events, Flex Friday,
moderation, audit actors, and Wrapped use this rule on both clients.
Profile dialogs, hover previews, and the user's own profile also show the regular
name directly below the preferred name when they differ.

Saving trims and collapses whitespace, limits names to 80 characters, rejects
control characters, and updates the user search index in the same transaction.
Blank input removes the preference. Preferred names also pass the server-side
profanity and active school-rule filter: flagged text is masked before storage
and indexing, with a pending moderation report, audit event, and author notice.
Repeated nonempty changes are rate-limited; clearing remains available.
Both names remain searchable in global,
friend, admin, invitation, mention, and club directory searches. Regular roster
names and account identifiers remain available for CSV administration and login.
Notification text uses the display name when the notification is created;
previously delivered text is historical content.

## Permissions

Admin user-management mutations require admin-level roles. Bulk account deletion
is limited to super admins, cannot include the acting account, and removes the
linked Better Auth identity, sessions, profile record, and profile images.
Historical school and collaboration records remain for audit continuity. Normal
users can read their own public profile and change their own password.
They can also change their own preferred name; the mutation derives the account
from the authenticated identity and accepts no target user ID.

Administrator CSV import is restricted to `SUPER_ADMIN`. It accepts up to 200
rows with `first_name,last_name,administrator_id,email`, creates only `ADMIN`
accounts, requires a supplied email, skips existing IDs rather than overwriting
them, returns temporary credentials only to the initiating browser, and records
the batch count in the audit log. It cannot create `SUPER_ADMIN` accounts.

## Side Effects

Administrative changes write audit events so staff can review who changed user
state.

## Related

- [Auth and roles](../backend/auth-and-roles.md)
- [Audit log](audit-log.md)
- [Preferred-name test checklist](preferred-names-testing.md)
