---
tags: [reference, security, dependencies]
---

# Dependency audit reassessment, December 8, 2026

Contributor Validation [48107908927](https://github.com/FCSIA/app/actions/runs/48107908927)
failed its Security audit on main; every other job passed. No dependency had
changed. Newly indexed advisories produced 37 findings across the 2,313 locked
package instances, including development dependencies.

## Upgrades: 15 findings closed

- cross-spawn 7.0.6 to **7.1.1**. This closes three Windows injection advisories:
  [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m),
  [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) and
  [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f).
- DOMPurify 3.4.17 to **3.5.0**, under the mermaid package that the club
  whiteboard's Excalidraw loads. This closes two template-mode
  bypasses, [GHSA-hrxw-jjj6-2g2j](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j)
  and [GHSA-qm7q-q8h9-jg8q](https://github.com/advisories/GHSA-qm7q-q8h9-jg8q).
  It is the only upgrade in this review that ships to browsers.
- glob 7.2.3, 10.5.0 and 13.0.6 to **14.0.6** everywhere. This closes
  [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) and
  [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c),
  which have no fix before 14.
  - rimraf moves to **6.1.4**, so flat-cache no longer pulls glob 7.
  - The override crosses a major version for Expo (which asks for `^13`), for
    `@vercel/nft`, and for `@next/eslint-plugin-next` (`10.3.10`). Their calls
    (`glob`, `globSync`, `globStream`, `sync`) and flat-cache's `rimraf.sync`
    all still exist in 14 and 6.
- minimatch 9.0.9 and 10.2.6 to **11.0.12**. This closes
  [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
  - minimatch 11 removed `makeRe()`, `regexp` and `AST`. No forced consumer calls
    them; the forced consumers are `@expo/fingerprint`, typescript-eslint,
    `@vercel/python-analysis` and `@ts-morph/common`.
  - Legacy 3.1.5 stays.
- node-forge 1.4.3 to **1.4.4**, closing
  [GHSA-w73w-hhm4-q25p](https://github.com/advisories/GHSA-w73w-hhm4-q25p).
- Terser 5.51.2 to **5.51.3**, closing
  [GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44).
- ws 8.22.0 to **8.23.0**, closing
  [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr).
- tar 7.5.22 to **7.5.24**, which closes one of its 23 findings.

The glob and minimatch source patches are deleted, along with their November
exceptions ([GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4)
and [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)).
The scan returns identical findings with and without those two exceptions. OSV
ignores an advisory globally, so keeping either would hide a future regression.

Checked on a clean install: the dependency policy tests, lint, unit tests, the
production build and the Convex tests.

## Open: 22 tar advisories

Every remaining advisory is fixed only in tar 8. Version 8 is a new API, with no
Node streams, no callbacks and no `sync` option, so forcing it on the current
callers would break them.

Three installed packages load tar, all through the Vercel CLI 65.2.0
devDependency:

- `@mapbox/node-pre-gyp`, through `@vercel/nft`. It uses tar only in its
  `install`, `package` and `testpackage` commands, and no package here runs
  them.
- `@vercel/fun`, which unpacks runtimes for `vercel dev`.
- `@vercel/container`.

The deploy job uploads a tgz of this repository for a remote build. It does not
extract an archive.

Vercel CLI 68.9.0 does not remove tar 7. Its `@vercel/cli-support` package
still depends on `@vercel/fun` 1.3.6 (tar 7.5.22) and `@vercel/container`
33.0.0 (tar 7.5.11).

No exception is added. On December 8 the owner chose to wait for Vercel to move
its CLI to tar 8 rather than accept these advisories. Until then, the Security
audit fails, and so does the production deploy that depends on it. Check
`@vercel/fun`, `@vercel/container` and `@mapbox/node-pre-gyp` for a tar 8
release, then upgrade the Vercel CLI.

On December 11, the release workflow moved to Vercel's deployment API. Removing
the CLI removes `tar`, the Sandbox CLI, and the latter's two OSV exceptions.
The full audit also flagged older transitive copies of `convex-helpers` and
`css-what`. They now resolve to `convex-helpers` 0.1.137 and `css-what` 8.1.0.
