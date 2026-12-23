---
tags: [reference, security, dependencies]
---

# Dependency audit reassessment, December 23, 2026

The Security audit fails on unchanged main (`ad3ef96a`). No dependency changed;
11 newly indexed advisories, most published December 22, match the locked
packages. This review closes ten. One Better Auth advisory stays open for the
owner.

## Upgrades: 10 findings closed

- domutils 3.2.2 to **4.1.2**, closing
  [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf),
  [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj),
  [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr),
  [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762),
  [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) and
  [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w).
  - There is no fix in 3.x. css-select 5.2.2, the only consumer, throws
    `adapter.isTag is not a function` with domutils 4, so css-select also moves
    to **7.0.0**, which asks for `^4.0.2`.
  - react-native-svg asks for css-select `^5.1.0`, so this crosses a major. It
    uses the default export with its own adapter, and only to style SVG files
    that contain CSS. A regression test covers that call shape.
- es-toolkit 1.52.0 to **1.53.1** (through mermaid), closing
  [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877).
- hono 4.13.19 to **4.13.26**, closing
  [GHSA-fchq-xxfc-3c5m](https://github.com/advisories/GHSA-fchq-xxfc-3c5m).
- parse5 8.1.0 to **8.1.1** (through jsdom, tests only), closing
  [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84).
- postcss-selector-parser 7.1.7 to **7.1.8**, closing
  [GHSA-67xj-gfww-g738](https://github.com/advisories/GHSA-67xj-gfww-g738).

## Open: Better Auth phone number advisory

[GHSA-q747-mqgr-4gh7](https://github.com/advisories/GHSA-q747-mqgr-4gh7) affects
the phone number plugin and is fixed in better-auth 1.7.16. The app does not
enable that plugin on the server or in either client, and the existing policy
test rejects any new auth plugin.

The fix needs the coordinated 1.7 migration described in
[the November 10 review](security-exceptions-2026-11-10.md): a newer Convex
integration, new adapter exports, a regenerated auth schema and no session
cookie cache. It is not part of this change.

No exception is added, because accepting an advisory is the owner's decision.
Until the owner accepts it or the migration lands, the Security audit and CI
Gate stay red on this one finding.
