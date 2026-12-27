# IA App taste file (v1 draft)

One line per rule. Quote the id in findings. The owner hasn't reviewed this draft yet.

## People

Students, teachers, club sponsors and school administrators, through the school day,
on phones and computers. Admin pages are for staff who are not necessarily technical.
Quality bar: flagship, not MVP; readable density; restrained colour.

## Space and alignment

- **use-width**: On a wide screen, rows don't leave a large empty middle or side. The space carries something useful, or the content narrows or forms columns.
- **popup-fits**: A menu or popup is about as wide as its contents need.
- **even-insets**: Inside one container, facing sides have equal padding, and whatever sits in a corner is the same distance from both edges.
- **shared-margins**: Stacked things start and end on the same left and right lines, including the last control in a bar.
- **fit-width**: No sideways page scroll at 1366px and up; columns cut text before the table widens.
- **column-balance**: No column runs half empty while another cuts text.
- **one-line-rows**: List rows are one line; long content cuts short, never wraps.
- **one-line-strips**: On a phone, a strip that pairs short text with a control stays on one line; shorten the words before stacking.
- **scroll-cue**: Anything that scrolls sideways shows it with a fade or shadow at the cut edge.
- **badges-whole**: Badges are never cut; the column grows or the table scrolls.
- **sticky**: Header row, toolbar and pagination stay in view while a list scrolls; the header never covers a group label.
- **pagination-close**: Pagination sits within 8px of the frame's bottom edge.

## Surfaces

- **one-edge-owner**: Each edge has one owner: no border on a shadow, no seam where controls join.
- **no-nesting**: Nothing opened contains another surface or disclosure (accepted exception: the stored-JSON disclosure in an opened event).
- **one-surface-open**: An opened row continues the list's surface; no new background or border.
- **no-static-shadow**: Shadows only on floating things.
- **same-radius**: Joined, selected and hover shapes keep the control's radius.
- **top-edge**: Raised controls and code blocks have a 1px reflected top edge.
- **anchors-stable**: Opening a menu or panel never shifts the page.
- **menus-short**: Menus never scroll; a long list becomes a search.
- **popovers-contain**: Content stays inside its popover.
- **shared-picker**: Filters and their search all use the same picker, surface included.

## Type, colour and icons

- **one-family**: The app's font everywhere, previews included.
- **quiet-hierarchy**: Field names muted, values bright; at most three type roles in a detail.
- **same-size-parts**: Icons with the same job are one size, and borders in one view are one thickness.
- **stands-off-fill**: A filled area is clearly different from the page behind it, and text on a coloured fill is white or near it, not grey.
- **restrained-hues**: Action colours come from theme tones, muted on dark.
- **states-distinct**: Tags and badges stay distinct from hover and selection fills.
- **icons-distinguish**: An icon is only worth its space if it changes with meaning: at most two actions per icon.

## Content

- **earns-its-place**: Every word, icon and container earns its place; cut what a non-technical person wouldn't miss.
- **help-on-demand**: Explanations needed only now and then sit behind an info icon, not permanently on the page.
- **detail-later**: Technical detail lives in the opened item, not in the list.
- **say-once**: Each fact appears once per view; an opened item adds detail, never repeats the row.
- **records-differ**: In a mixed feed, each kind of record has its own shape.
- **audience-real**: Name the actual people or owner, never a category or the viewer.
- **label-meaning**: Column labels say the role ("Actor"), not just the type ("Person").
- **one-entry**: One way to reach each filter or action.
- **truthful-counts**: A count says exactly what it counts.

## Not visible in screenshots: don't report

- **pointer-on-target**: What you can click shows a pointer; the element that responds owns the hover.
- **no-hover-leak**: Pointing at a popup or separator lights nothing beneath it.
- **quiet-feedback**: Copying confirms in place, not with a toast.
- **eased-motion**: Opening and closing ease; nothing pops or lags.
- **history-works**: Moving between records keeps back and forward working.

## What the owner has praised elsewhere

Muted field names with bright values in filter buttons, the reflected top edge, one
continuous surface for an opened item, avatars for people, readable verbs.