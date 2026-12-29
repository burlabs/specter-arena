# Agent guide for FP-65, FP-66 and FP-67

**History. These features are merged.** Read `AGENTS.md` instead: the places, commands, rules and traps that still hold are there. Some numbers below have changed since.

Read this once, then only the section of your task in that spec's `context.md`. Together they replace exploring the repo.

Line numbers are from commit `fa0e2c6`. If one has moved, search for the symbol named beside it.

## Reading order

1. This file.
2. `tasks.md` of your spec: pick one task.
3. `context.md`, that task's section: files, shapes, tests, traps.
4. `requirements.md`: only the criteria your task lists.
5. `design.md`: only for UI tasks, or when `context.md` points there.

`mockups/` and `spec/ids-additions.md` come with the spec folder, not the repo.

Do not open `spec/`, `docs/release/`, other specs, `ui/src/spike/`, `ui/src/diagnostic/`, `backend/specter_arena/probe/` or `ui/src/arena/arena.css` in full (4,460 lines; search it for a class).

## Where things are

| Need | Place |
|---|---|
| Store, folds, migrations | `backend/specter_arena/store/` |
| Services and JSON bodies | `backend/specter_arena/work/` |
| Signed routes | `backend/specter_arena/work_routes.py` |
| Contracts | `contracts/schemas/`, `contracts/cases/<name>/v1/`, `contracts/OWNERS.md` |
| UI types for contracts | `ui/src/contracts/types.ts` |
| Host seam (requests, navigation, paths) | `ui/src/host/` |
| Arena | `ui/src/arena/` |
| Shared UI parts, polling | `ui/src/observatory/` |
| Fixtures for tests and preview | `ui/fixtures/` |
| End-to-end tests | `tests/e2e/` |

## Commands

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| One UI test | `npx vitest run --config ui/vite.config.ts <file>` |
| One backend test | `uv run --locked --project backend pytest backend/tests/<file>` |
| Before each push | `npm run lint && npm run typecheck && npm test && npm run check:schema && npm run check:fixtures` |
| Before the PR is ready | also `npm run coverage`, `npm run build`, `npm run test:e2e` |

`check-spec-ids.mjs` does nothing and still exits 0 when run through a symlinked path. It worked only if it prints a line ending in `ok`.

## Rules that fail CI

| Rule | Enforced by |
|---|---|
| Files directly in `ui/src/arena/` may not contain `localStorage`, `sessionStorage`, `fetch(`, `Math.random`, `requestAnimationFrame` or "waiting on you" | `arena/sourceGuards.test.ts` |
| The same files may not contain the separate word "post" in any case, block comments and class names included. "posts" passes. Say "patrol" or "card". | same |
| `useHostNavigate` appears in `HandoffRow.tsx` only. A new user must be added to that test's list. | same |
| Files in `ENGINE` read no clock and no storage; time is an argument | `arena/recapGuards.test.ts` |
| `arena.css`: selectors start `.specter-arena-root `, classes start `sa-`, only `@media` and `@keyframes`, keyframes start `sa-arena-`. The one reduced-motion block stays last and is the only place for `!important`. | `arena/css.test.ts` |
| `recap.css`: no at-rules at all | `arena/recapCss.test.ts` |
| Built UI under 432,000 characters. It measured 424,044, so about 8,000 are free for all three features. Raise the cap once, in the first UI PR, with a comment in the style already there. | `ui/src/build-output.test.ts` |
| No raster art and no image file name in the bundle. Emblems are inline SVG. | same |
| `ui/src` never imports `ui/fixtures` | `check:fixtures` |
| Exactly 41 schemas. Each new one needs a producer test. | `backend/tests/test_contract_producers.py:62` |
| Every schema has an invalid case with the next `contractVersion` | `check:schema` |
| Line coverage of at least 90% | `npm run coverage` |

## Traps

- The fixture SDK answers an unknown path with a canned body (`ui/fixtures/app-sdk.ts`, `CANNED_RESPONSE`). A new route without a fixture therefore fails its parser in every existing Arena test. Add the fixture first.
- Backend times are epoch milliseconds. Crew's `*_ts` fields are epoch seconds.
- `usePolled` stops while the tab is hidden and polls again when it is shown. Use it; write no timers for reads.
- Never edit a merged migration. Its checksum is stored.
- `FROZEN` contracts do not change. Add a new contract instead.
- Do not add a dependency, a permission or a setting that the spec does not name.

## Work rules

Draft PRs only. Never merge, push to the default branch, change repo settings or call AWS. One open PR at a time may touch `package.json`, lock files, `ci.yml`, `ArenaLive.tsx` or `arena.css`. State in the PR what was not run.

## Done

- The criteria listed on the task each have a named test.
- The "before each push" command passes, with its output in the PR.
- The task box is ticked in `tasks.md`, and any line in `context.md` that proved wrong is corrected in the same PR.
