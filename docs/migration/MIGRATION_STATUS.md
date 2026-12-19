# FP-37 Roadmap status, T00 to T27

**Date:** 2026-12-14. **Repo:** `burlabs/specter-arena`, `main` = `b37753c2822e85ccba9729c959258107c71dff5b` (read live; the clone is clean).
**Use:** this is the migration status file. Each batch updates only its own row. The four verification columns are separate on purpose. A cell is `-` until its own evidence exists.

## Status vocabulary

- **implemented** = the batch's stated goal is met by code on `main`.
- **partial** = some of the batch's requirements are met by shipped code, the goal is not.
- **missing** = nothing on `main` meets the goal. A 2D feature that is the parity *source* for a later 3D batch does not make the 3D batch partial.

Four verification columns (`MIGRATION_STATUS.md` format). Each is `-` (not started), `done` or `fail`, and **each needs its own evidence line**. Green CI is not browser or Crew evidence.

| Column | Meaning |
|---|---|
| Impl | implementation merged to `main` |
| Auto | the repo's automated checks passed on the merged head (lint, typecheck, test, coverage, build, fixtures, provenance, e2e-smoke) |
| Browser | rendered screenshots (cropped under 2000 px) from the FIXTURE preview or Playwright, read back by a tool |
| Crew | checked by the owner in the installed Kiro Crew host (an agent cannot drive the dashboard) |

## Counts

| Status | Count | Batches |
|---|---|---|
| implemented | 3 | T00, T02, T06 |
| partial | 4 | T01, T05, T07, T24 |
| missing | 21 | T03, T04, T08, T09, T10, T11, T12, T13, T14, T15, T16, T17, T18, T19, T20, T21, T22, T23, T25, T26, T27 |

Total 28. T00 and T02 are "implemented" with their Impl and Auto cells `done`. T01 stays "partial": FP-37-F2 (https://github.com/burlabs/specter-arena/pull/260) raised the map from 36.5% to 76.4% of the Arena content box at 1440x900, short of the about-80% target. The Browser and Crew cells for FP-37 stay `-`; the owner skipped the installed-Crew check on 2026-12-17.

## The table

Dependencies are the T prompt's own "Prerequisite" line. Proposed FP numbers are a **sequence table only, not committed sessions** (the program tracker has FP-37 as the latest row; FP-38 and later are unreserved). "Asset contracts" refers to IDs in `research/asset-contracts.md`.

| T | Title | Status and evidence | Depends on | Proposed FP | Asset contracts | Impl | Auto | Browser | Crew |
|---|---|---|---|---|---|---|---|---|---|
| T00 | Existing-project baseline | **implemented.** `MIGRATION_BASELINE.md`, `MIGRATION_STATUS.md` and the `AGENTS.md` section are on `main`, merged by FP-37 PR 1 (https://github.com/burlabs/specter-arena/pull/251) | none | **FP-37** (PR 1) | none | done: https://github.com/burlabs/specter-arena/pull/251 merged as 712f883358609fb78d448372dec306519cdb482f | done: `ci` run https://github.com/burlabs/specter-arena/actions/runs/49910434525 on `main` f4d3e34d3c103d3428f383ed483d8b3c4ac40b95, all jobs success (lint, typecheck, test, coverage, build, fixtures, provenance, e2e-smoke) | - (not applicable: docs only) | - (skipped by owner 2026-12-17; https://github.com/burlabs/specter-arena/issues/258) |
| T01 | Arena-first shell, quiet operational footer | **partial.** Merged by FP-37 PR 1 (https://github.com/burlabs/specter-arena/pull/251): Arena is the first and default tab; one compact header and toolbar; collector sentence, notes and legend moved into a collapsed native "Operational details" footer; Specter tray with a List control; inspector closed until selection and closed by Escape; critical states kept visible. Map area: 36.5% of the Arena content box at 1440x900 on `main` f4d3e34 (inspector closed, FIXTURE preview, `.sa-arena-viewport` 1012.8x570.0 over `.specter-arena-root` 1384x1143.0). FP-37-F2 (https://github.com/burlabs/specter-arena/pull/260, issue https://github.com/burlabs/specter-arena/issues/257) makes the viewport fill its column and the window height, overlays the overview on a token-free corner, and moves the zoom controls and mode bar into existing rows: 76.4% at 1440x900 (1316x662 over 1384x823.6), 70.7% at 1280x720, 29.2% at 390x844, 48.2% with the inspector open. Still short of the changeset 1.11 target of about 80%: the 68 px tray column and about 160 px of header, tab, toolbar and footer rows remain, and closing the gap would need the tray over the map or the footer below the fold, which is a design decision. e2e F2-1 pins the ratio floors (74%, 68%, 27%) | T00 | **FP-37** (PR 1) | none (hero thumbnails EXISTING) | done: https://github.com/burlabs/specter-arena/pull/251 merged as 712f883358609fb78d448372dec306519cdb482f | done: `ci` run https://github.com/burlabs/specter-arena/actions/runs/49910434525 on `main` f4d3e34d3c103d3428f383ed483d8b3c4ac40b95, all jobs success (lint, typecheck, test, coverage, build, fixtures, provenance, e2e-smoke) | - (screenshots were captured locally from the FIXTURE preview but are not committed: raster allowlist; the ratio is recorded in text above) | - (skipped by owner 2026-12-17; https://github.com/burlabs/specter-arena/issues/258) |
| T02 | Compact inspectors, above-Specter XP | **implemented.** FP-37 PR 2 (https://github.com/burlabs/specter-arena/pull/252, short Specter and Task first screens, lazy collapsed sections, ability row) and PR 3 (https://github.com/burlabs/specter-arena/pull/253) are merged to `main`. PR 3 puts a small `+N XP` above the task's own recipient Specter, resolved through the task's `bindingId` to the drawn Specter (`PresentationCueLayer.tsx`, `useArenaScene.ts`, `recapCues.ts`), draws it static under reduced motion, and shows a quiet level-up accent only when the same Specter's level was ready before and is ready and higher after (`levelUps.ts`, `useLevelUps.ts`); `xp.truncated` reaches the scene model so a bot missing after a capped XP walk reads as unavailable, never as a level-up (`sceneModel.ts`, `ObservatoryPage.tsx`). Dedup and first-load baseline rules in `celebrations.ts` are unchanged. FP-37-F1 (https://github.com/burlabs/specter-arena/pull/261, closes https://github.com/burlabs/specter-arena/issues/256) cues a short-turn 3 XP credit the same way: the closed task stream leaves short turns out, so `useShortTurnCues.ts` reads them from the per-bot `xp-summary.v2` already polled (`creditedTaskCount` up by k and `totalXp` up by exactly 3k), with the same first-load, hidden-tab and gap gating | T01 | **FP-37** (PR 2 inspectors, PR 3 cue and level-up) | none | done: https://github.com/burlabs/specter-arena/pull/252 merged as 9e15f74463e8603ef2a7f0b7195b4eb7441b3900; https://github.com/burlabs/specter-arena/pull/253 merged as f4d3e34d3c103d3428f383ed483d8b3c4ac40b95 | done: `ci` run https://github.com/burlabs/specter-arena/actions/runs/49910434525 on `main` f4d3e34d3c103d3428f383ed483d8b3c4ac40b95, all jobs success (lint, typecheck, test, coverage, build, fixtures, provenance, e2e-smoke) | - (screenshots are not committed: raster allowlist) | - (skipped by owner 2026-12-17; https://github.com/burlabs/specter-arena/issues/258) |
| T03 | Showcase merged into hero-first Roster | **missing.** `Specters` is still a top-level section (`ObservatoryPage.tsx:37-44,293-308`); the showcase lives in `SpectersView.tsx:35-237`; BotDetail has a Specter tab but not a hero stage (`BotDetail.tsx:17-25`) | T02 | FP-39 | none | - | - | - | - |
| T04 | Level-gated abilities and safe rotation | **missing.** Every working Specter with a timing row rotates attack/attack/cast/attack/attack/ultimate regardless of level (`exchangePlanner.ts:11-12,124-135,180-188`); `Pair` carries no level (`:35-41`); no `exalted` kind (`:29`). Level thresholds exist backend-side (`xp_policy.py:46-48`: L2 100 XP, L5 700, L10 3200) | T03 | FP-40 | none (Exalted art arrives T20+) | - | - | - | - |
| T05 | Scene data separated from the renderer | **partial.** The data side is already pure: `sceneModel.ts` is a projection keyed by `bindingId` and task id with no Three.js. Missing: the `ArenaSceneFrame` contract, the renderer seam, the mode-aware clock, the presentation generation token; `BattlefieldScene.tsx` (493 lines) still owns placement and camera | T04 | FP-41 | none | - | - | - | - |
| T06 | Three.js canvas and asset-loading spike | **implemented (spike only).** FP-38 (https://github.com/burlabs/specter-arena/pull/249, merged as 7e561e5) added exact-pinned `three` 0.187.0 behind `npm run build:spike`; the default build has no three. Before FP-38: no `three` anywhere (`package.json` has no `dependencies` block; devDependencies list has no three, `package.json:25-50`). Constraints found: bundle cap 380,000 chars with 1,232 headroom (`build-output.test.ts:9`); one-file `ui/dist` guard (`:38-40`); host refuses `.glb/.gltf/.bin/.ktx2/.wasm` (`routes_static.py:436-437`, Crew 0.15.0) | T05 per the T prompt; this plan recommends a **stub** seam so the spike is not serialised behind T03 to T05 (see FP-38 kickoff section 2) | **FP-38** | AC-SPK-GLB-01, AC-SPK-TEX-01 | done: https://github.com/burlabs/specter-arena/pull/249 merged as 7e561e5 | - (owner-run steps pending) | - | pending owner: `docs/release/threejs-blockout-runbook.md` (FP-39) |
| T07 | One-lane 3D blockout and camera | **partial (FP-39 in progress).** PR 1 adds the world mapping and the fixed oblique orthographic camera as pure data and math in `ui/src/spike/blockout/` (spike build only): `worldConfig.ts` (100 x 56.28 world, `X=(u-0.5)*W`, `Z=(v-0.5)*D`, derived from `ARENA_LAYOUT`; pilot lane, river, bridge, jungle branch and four fixture markers) and `blockoutCamera.ts` (fit from projected bounds, pan, bounded zoom 1 to 4, ground-frustum outline). Geometry, minimap and browser evidence land in PR 2 | T06 gate passed (implementation merged; installed-Crew pending owner) | **FP-39** (ran ahead of T03 to T05, Eric 2026-12-18) | none (world data from `mapLayout.ts`, EXISTING) | - | - | - | pending owner |
| T08 | Walkable routes, obstacles, encounter reservations | **missing.** Existing placement checks bounds and spacing only, no collision (`heroPlacement.ts`; SOURCE_MAP) | T07 | FP-43 | none | - | - | - | - |
| T09 | Approved sprites in the 3D world, accessible selection | **missing.** Sprites, anchors and the scene-assets route exist (`heroes.ts:7-19`, `specter_routes.py:154-160`); no 3D actor adapter | T08 | FP-44 | AC-SPRITE-* (13, EXISTING) | - | - | - | - |
| T10 | One haunted tree with a barely perceptible creak | **missing** | T09 | FP-45 | AC-PROP-TREE-01 | - | - | - | - |
| T11 | Brush and rocks respecting the paths | **missing** | T10 approved or explicitly provisional | FP-46 | AC-PROP-BRUSH-01, AC-PROP-ROCK-01 | - | - | - | - |
| T12 | Flowing river and a real bridge crossing | **missing** | T11 | FP-47 | AC-MAT-WATER-01, AC-PROP-BRIDGE-01 | - | - | - | - |
| T13 | Fire crystals and restrained atmosphere | **missing** | T12 | FP-48 | AC-PROP-BRAZIER-01, AC-PROP-CRYSTAL-01, AC-FX-ATMO-01 | - | - | - | - |
| T14 | Attack, Cast and minion reactions in 3D | **missing.** The 2D implementation (`HeroEffects.tsx`, `StrikeLayer.tsx`, `heroCombat.ts`, `exchangePlanner.ts`) is the parity source only | T13 | FP-49 | AC-FX-ATK-*, AC-FX-CAST-*, AC-FX-MINION-HIT | - | - | - | - |
| T15 | Existing Ultimates and summoning as world effects | **missing.** The 55 sheets, manifest and summoning strip exist and work in 2D (`ui/ultimates/`, `ui/summoning/`, `ultimateAssets.ts`, `summoning.ts`); no 3D use. 22 sheets exceed 4096 px wide | T14 | FP-50 | AC-FX-ULT-* (55, EXISTING), AC-FX-SUMMON-01 (EXISTING) | - | - | - | - |
| T16 | Rigged Reeve and Patchling pilot | **missing.** The repo holds no 3D asset (`git ls-files` shows no `.glb`) | T15; production models for final approval | FP-51 | AC-MODEL-reeve, AC-MODEL-patchling | - | - | - | - |
| T17 | Rigged Vell, Stitch, Rattle | **missing** | T16 contract; waits on art, does not block T20 | FP-52 | AC-MODEL-vell, -stitch, -rattle | - | - | - | - |
| T18 | Rigged Poly, Ember, Shard | **missing** | T16 contract; independent of T17 art | FP-53 | AC-MODEL-poly, -ember, -shard | - | - | - | - |
| T19 | Rigged Tide, Lume, Moss, Bur, Patchbrute | **missing** | T16 contract; one import at a time | FP-54 | AC-MODEL-tide, -lume, -moss, -bur, -patchbrute | - | - | - | - |
| T20 | Level-10 choreography engine, Reeve pilot | **missing.** No Exalted kind or timing anywhere (`exchangePlanner.ts:29`, `ultimateTiming.ts`) | T15 and T04; T16 rig if supplied, sprite otherwise | FP-55 | AC-FX-EXALTED-reeve, AC-DATA-CHOREO-reeve | - | - | - | - |
| T21 | Exalted: Vell, Stitch, Rattle | **missing** | T20 pilot approved | FP-56 | AC-FX-EXALTED-vell/-stitch/-rattle | - | - | - | - |
| T22 | Exalted: Ember, Shard, Poly | **missing** | T20 pilot approved | FP-57 | AC-FX-EXALTED-ember/-shard/-poly | - | - | - | - |
| T23 | Exalted: Tide, Lume, Moss, Bur | **missing** | T20 pilot approved | FP-58 | AC-FX-EXALTED-tide/-lume/-moss/-bur | - | - | - | - |
| T24 | Recap playback, seeking, historical-level honesty | **partial (2D only).** Recap with scrubber, speeds and gap marks exists (`ArenaRecapView.tsx`, `RecapScrubBar.tsx`, `useRecapPlayer.ts`); historical level is honestly absent (`recapFrames.ts:106-107`: `xp: []`, `xpStatus: 'loading'`). Two leaks to fix: the rail and inspector still receive today's `xp` in recap (`ArenaRecapView.tsx:185,204`); recap combat is wall-clock and unseeded by frame (`useArenaExchanges` over synthetic frames). No 3D playback | T15; T20 to T23 when implemented | FP-59 | none new | - | - | - | - |
| T25 | Full three-lane, jungle environment | **missing** | T10 to T15 visual slice approved; T08 pathing verified | FP-60 | AC-PROP-TREE-02, AC-PROP-LANDMARK-SANCTUM, -CITADEL | - | - | - | - |
| T26 | Performance, accessibility, Crew delivery gate | **missing.** 2D guards exist only: `perfShape.test.tsx`, `pollBytes.test.tsx`, axe in e2e; nothing measures GPU, frame time or model size | T25; all enabled ability renderers | FP-61 | none new (packages all) | - | - | - | - |
| T27 | Final polish, regression, renderer cutover | **missing** | T26 critical gates passed; human visual approval of final assets | FP-62 | final inventory of all contracts | - | - | - | - |

## FP-39 numbering and decisions (2026-12-19)

Eric chose to do T07 next as FP-39, ahead of T03, T04 and T05, so the later proposed numbers shift by one: T03 FP-40, T04 FP-41, T05 FP-42. T08 to T27 keep their proposed numbers (FP-43 onward) and are unchanged by this renumbering. The Proposed FP column above still shows the original FP-37 proposal; read it with this shift.

Decisions taken autonomously while Eric was away (each: choice, reason):

- Pilot lane is the middle path (`paths[1]`): the roadmap says start with the middle path and central crossing.
- River is the line through the three crossings extended to the map edges: the painting carries no river geometry and the crossings are the only river evidence.
- Jungle branch runs from the lane point after the bridge to the east clearing: the only existing anchor on that side of the lane.
- Pure camera math in its own module, checked against a real three `OrthographicCamera`: one source of truth for the renderer, the minimap outline and the tests.
- No model file for T07: all geometry is procedural, so no `.glb.json` is added.
- The stub scene types in `spikeScene.ts` stay: T07 does not need T05's types.
- The installed-Crew check for T06 and T07 is one owner runbook (`docs/release/threejs-blockout-runbook.md`); it stays pending owner.

## Notes that affect sequencing

1. **T06 before T03 to T05.** The T prompts chain T03 -> T04 -> T05 -> T06. This plan proposes the spike (FP-38) right after FP-37 because it only needs a seam *stub*, it carries the only unresolved platform risks (dependency, bundle cap, host refuses `.glb`), and its failure changes every later batch. T03 to T05 can run in parallel with the Eric-side art sessions.
2. **T03 and the Hall of Legends.** Both edit `ObservatoryPage.tsx`. See `design/detailed-design.md` section "Coordination".
3. **Single-writer files.** `package.json`, `package-lock.json`, `ci.yml`, `uv.lock`, `requirements.txt` take one open PR at a time (`AGENTS.md`). FP-38 is the first PR that would touch the first two.
4. **Batching.** Eric allowed several issues per PR within one lane (program context section 3, 2026-11-15). T21 to T23 are the natural batch; T10 to T13 each stop for a visual approval, so they stay separate. This is a proposal only.
5. **Hall of Legends** has no T number and no FP number. Location unconfirmed; see `research/migration-baseline.md`.
