# FP-64 design: Vi, Keeper of Lost Things, the twelfth Specter

FP-64 adds Vi as an additive twelfth hero on baseline `main` at `116c7ee` (which includes PR #283 with the approved Vi art, staged, and the planner handoff). Vi is a selectable appearance, like the other eleven: no binding, XP, task or approval behaviour changes. Because the roster is a closed list in the contracts, the store CHECK, the fixtures and the avatar-pack test, enabling Vi is one atomic PR (PR 3). Two smaller PRs go before it (spec folder, readiness seam) and one after it (effects). Three static PNGs exist (portrait, sprite, thumbnail). Everything else Vi's brief describes needs art that has not been made; the capability matrix and the missing-asset checklist below say exactly what ships and what does not. The planning project holds the long per-file code; this folder keeps the decisions and the map.

## Shape of the work

| Component | PR 1 spec | PR 2 seam | PR 3 enablement | PR 4 effects |
|---|---|---|---|---|
| specter-identity | none | none | roster entry, validator, portrait and scene pins, `heroes.v2` / `specter.v4` / `specters.v4`, retire five old majors, wire builders and routes, backend tests, 59 contract cases | none |
| work-ledger | none | none | migration 0013, `HERO_IDS`, migration test, store docs | none |
| experience | none | per-hero Ultimate readiness, neutral "Not available yet" copy | types and parsers, Vi rows, basic Vi idle/attack/cast keyframes, copy without counts, fixtures, unit and e2e updates, anchor check | Quill Dart, Slipstream lift and bank, stable ground shadow |
| crew-integration | none | none | `specters-vi.pack.json`, pack index, `HERO_COLOURS`, fixture test expectations | none |
| delivery | spec ids, this folder, three index links | none | asset move and provenance rows, current-invariant docs, listing text, avatar-pack test, e2e counts, package and release proof | none |

## Decisions

The rows marked [ESC] are design forks that the planning procedure would normally put to the owner. They were decided by the orchestrator under the owner's no-human-in-the-loop instruction, for review.

| # | Decision | Choice | Reason |
|---|---|---|---|
| OD-1 [ESC] | Contract change path for a twelfth `heroId` | New majors: `heroes.v2` (12 items), `specter.v4`, `specters.v4`. Every route that emits a specter body moves to v4. `heroes.v1`, `specter.v2/v3`, `specters.v2/v3` become RETIRED; files and cases stay. | The reviewed reasons in `contracts/guard-exemptions.json` say a twelfth hero needs a new migration and a new contract; `VERSIONING.md` rule 6; FP-23 added `specter.v3` instead of editing v2. |
| OD-2 | Shape of `specter.v4` / `specters.v4` | The v3 shape with the 12-id enum. Plain routes and the portrait route answer the same v4 body as the assignment view. | Minimal shape change; no route emits a retired major. |
| OD-3 | Per-hero Ultimate readiness | Data presence: `implementedFor(heroId)` is true when an Ultimate timing row exists. The ultimate maps are typed over `UltimateHeroId = Exclude<HeroId,'vi'>`. The resolver takes an optional `heroId`. | One source of truth; the other eleven are unchanged. |
| OD-4 [ESC] | Vi Ultimate below level 5 | Keep the current precedence: "Unlocks at level 5" below level 5, then not implemented. The note reads "Not available yet" and no longer names Exalted for the Ultimate slot. | This is how Exalted already behaves; no change for the eleven. |
| OD-5 | `ULTIMATE_HEROES`, manifest, sheets | Stay at 11. Vi has no `ui/ultimates/vi-*.webp`, manifest entry, timing or name row. | Adding Vi would require five missing files. |
| OD-6 | Vi anchor | Measured candidate `[0.4990, 0.9082]` (alpha >= 16 bbox centre x, bottom y). A browser check confirms it before PR 3 merges. | Measured from the approved sprite. |
| OD-7 [ESC] | Vi on-screen size | Accept the art as framed (the figure is about 6% shorter). No per-hero scale field. | Preserve the approved pixels and composition. |
| OD-8 | Stable shadow during Slipstream | Vi-only ground shadow: an ellipse on `.sa-hero--vi::after` (the unanimated root). Vi's `img` drop-shadow is removed so one shadow shows. | The other eleven stay untouched. |
| OD-9 | Mirroring | The sprite is never mirrored; only the effect layer follows `--sa-fx-flip`. | `docs/migration/actors.md` and existing 2D convention. |
| OD-10 [ESC] | Random pick after upgrade | Accept the least-held rule: the next random pick on an upgraded install is Vi until counts even out. A test documents it. | Existing `choose_hero` behaviour. |
| OD-11 | Migration | `0013_hero_vi.sql`: an 0011-style table rebuild with `'vi'` appended to the CHECK. It copies every row unchanged (including `assigned_by`) and recreates all triggers and `asset_keep`. No schema fixture. | The CHECK cannot be altered in place in SQLite. |
| OD-12 | Test helper lap length | `specter_fakes.assign_unassigned` cycles all 12; tests are updated. | Keeps helpers aligned with the roster. |
| OD-13 | Fixtures | Fixtures follow `heroes.json` (12). A twelfth `HERO_COLOURS` entry is added. | The fixtures import the roster. |
| OD-14 | Asset move | PR 3 `git mv`s the three staged PNGs to `art/vi.png` and `scene/hero-vi-{sprite,thumbnail}.png` and rewrites the three provenance rows. No tracked copy stays under `docs/characters/vi/assets/`. | Staged copies would ship in the tarball. |
| OD-15 | PR #283 | Marked ready and merged first, pinned to its tested head, once CI is green. | It carries the source docs the plan cites. |
| OD-16 | Spec ids and folder | `.kiro/specs/fp-64-vi-twelfth-hero/`; prefixes `FP64-REQ`, `FP64-WL`, `FP64-CI`, `FP64-DEL`, `FP-64-AC`. | Matches the grammar of `check-spec-ids.mjs`. |
| OD-17 | Tunable presentation values (labelled proposals) | Idle 1,700 ms; attack 560 / impact 300; cast 1,000 / impact 640; strike `rgb(160, 130, 230)`. | Starting values, to be tuned in the browser. |
| OD-18 | `app.json` highlight text | Add Vi to `highlights[0]`. Permissions, version and grants unchanged. | `store-listing.test.mjs` asserts every hero name is in it. |
| OD-19 | Spike | Spike source is untouched; `devNav` `all` picks Vi up through `HERO_ANCHORS`. Only spike tests and counts change. No change to the production entry or `MIGRATION_STATUS.md`. | The spike enumerates the anchors table. |
| OD-20 [ESC] | Avatar pack | Ship `avatar-packs/packs/specters-vi.pack.json` in PR 3, built from the vell template and the moved `art/vi.png`, accent `#C4B5FD`, a vector working tail of three feather motes plus one silver `#CBD5E1` arc. Index, both READMEs, provenance and the submission summary are updated. No generator script is committed; the builder stays out of the repo. | The avatar-pack test requires one pack per hero. |
| OD-21 | PR sequence | PR 1 spec folder and ids (docs only). PR 2 experience readiness seam. PR 3 atomic cross-component enablement. PR 4 experience effects. Vi Ultimate sheets (FP-64-F1) and Exalted are future work, not planned here. | `heroes.json`, `HERO_IDS`, parsers, fixtures and the pack test must change together, so PR 3 cannot be split by component. |

Delivery-owned decisions:

| # | Decision | Choice | Reason |
|---|---|---|---|
| D-1 | Provenance rows for the moved files | Edit the path cell of the three existing rows in the Vi section; hashes, bytes and pixels stay. | `check-provenance.mjs` couples a row to a file by backticked path and sha256 only. |
| D-2 | Staged copies | Deleted by `git mv` in PR 3. | `RELEASE_EXCLUDED` does not list `docs/characters`. |
| D-3 | Guard against future docs rasters | No new guard. | It would edit `check-provenance.mjs`, which other open work also edits. |
| D-4 | `ULTIMATE_HEROES` | Stays 11. | See OD-5. |
| D-5 | `app.json` | Highlight text only, in the same PR as `heroes.json`. | The listing test checks it; relaxing the test would weaken a guard. |
| D-6 | Avatar-pack test | Count goes 11 to 12; no Vi exemption. | An exemption would weaken the per-hero loop. |
| D-7 | Dated and history documents | Untouched: migrations 0007/0011 comments, existing exemption reasons, the FP-10/11, 16, 21 and 31 spec folders, `evidence-checklist.md` dated rows, `MIGRATION_STATUS.md`, `kiro-use.md`, `demo-script.md`. | They describe what was true at their date. |
| D-8 | FP-64 spec ids | Register the five prefixes, 1-99, open. | Unregistered ids are ignored by the check, so they would be unchecked. |
| D-9 | UI bundle cap | Restated in `ui/src/build-output.test.ts` only if a PR measures above 420,000 characters. | No pre-emptive raise without a measurement. |
| D-10 | Spike e2e counts | `threejs-actors.spec.ts` goes to twelve, subject to a PR 3 re-run. | `actorheroes=all` enumerates `HERO_ANCHORS`. |
| D-11 | Vi Ultimate e2e | Vi leaves the Ultimate-plays loop and gets its own "not available" assertion; Vi joins the stage-containment loop for Attack and Cast only. | Vi has no sheets. |
| D-12 | `docs/characters/vi/README.md` and `asset-manifest.json` | README status text is rewritten; the manifest keeps `stagingPath` as a record of the import. | The README's "import pending" claim is false after PR 3. |

## Capability matrix for Vi

"Implemented support after FP-64" means after PR 4 merges unless a PR is named.

| Capability | Approved design intent | Existing source asset | Implemented support after FP-64 | Missing asset |
|---|---|---|---|---|
| Portrait | Profile portrait, 256 x 256 RGBA | `docs/characters/vi/assets/vi-portrait.png` (staged) | Pinned, served and shown (PR 3) | none |
| Sprite | Full-body battlefield sprite, 512 x 512 RGBA | `hero-vi-sprite.png` (staged) | Pinned and served on the scene-asset route (PR 3) | none |
| Thumbnail | Roster thumbnail, 96 x 96 RGBA | `hero-vi-thumbnail.png` (staged) | Pinned and served (PR 3) | none |
| Roster entry | Twelfth hero after bur, short approved profile | Text in the character brief | `heroes.json`, validator, contracts, store CHECK (PR 3) | none |
| Idle motion | Slight head tilt, brief hover | Static sprite only | Basic idle, attack and cast keyframes on the whole sprite (PR 3); no articulated wings | Wing layers and body animation sheets |
| Quill Dart (Attack) | Ink-violet feather strikes the target and bursts into three feathers | None needed; vector effect | CSS effect layer (PR 4) | none |
| Slipstream (Cast) | Short lift, bank, glide and settle with a wake | None needed; vector effect | Lift and bank on the image, wake layer and stable ground shadow (PR 4) | none |
| Murder of Echoes (Ultimate, level 5) | Crow echoes gather, converge on one impact, wheel home | None | Not implemented; the control reads "Not available yet" (PR 2, PR 3) | Five sheets, manifest entry, timing and name rows |
| Exalted (Ultimate, level 10) | Translucent crow outline with a silver-ring motif | None | Not implemented | Exalted art |
| Avatar pack | Importable Kiro Crew appearance pack | Moved `art/vi.png` | `specters-vi.pack.json` and index entry (PR 3) | none |
| 3D model | Soft rounded matte 3D-like look in the 2D art | None (no rigged model exists) | Not implemented | Rigged model |

## Missing-asset checklist

None of the following is delivered by FP-64. Together they are future work FP-64-F1; no PR here is planned for them.

- [ ] Vi Ultimate sheets: five WebP sheets at 512 x 384 per frame, with 8, 6, 12, 10 and 8 frames, one per phase.
- [ ] Manifest entry in `ui/ultimates/manifest.json`, plus the timing row and the name row for Vi.
- [ ] Exalted art for Murder of Echoes: The Unforgotten Sky.
- [ ] Wing layers and body animation sheets, for articulated wing motion beyond the whole-sprite lift and bank.
- [ ] Audio.
- [ ] A rigged 3D model.

## Affected files and owners

Component and PR for every file group the five changesets touch. Paths are relative to the repository root; tests that only update a count are listed with their source file.

| File or group | Component | PR |
|---|---|---|
| `spec/ids.md`, `spec/index.md`, `.kiro/specs/README.md`, `docs/architecture/component-index.md` | delivery | 1 |
| `.kiro/specs/fp-64-vi-twelfth-hero/{requirements,design,tasks}.md` (new) | delivery | 1 |
| `ui/src/arena/{ultimateTiming,ultimateManifest,abilityEligibility,exchangePlanner,AbilityRow,SpecterInspector,copy,usePracticeExchange}.ts(x)`, `ui/src/arena/frame/sceneFrame.ts`, `ui/src/specters/{HeroProfile,PracticeControls,usePracticeShowcase}.ts(x)` and their tests | experience | 2 |
| `backend/specter_arena/specters/heroes.json`, `heroes.py` | specter-identity | 3 |
| `backend/specter_arena/specters/{bundled,scene_art}.py` | specter-identity | 3 |
| `backend/specter_arena/specters/service.py`, `backend/specter_arena/specter_routes.py` | specter-identity | 3 |
| `backend/specter_arena/specters/art/vi.png`, `scene/hero-vi-sprite.png`, `scene/hero-vi-thumbnail.png` (moved from `docs/characters/vi/assets/`) | specter-identity (move), delivery (provenance rows) | 3 |
| `contracts/schemas/{heroes.v2,specter.v4,specters.v4}.schema.json` (new), 59 case files and three `cases.json` (new), `contracts/OWNERS.md`, `contracts/guard-exemptions.json` | specter-identity | 3 |
| `backend/tests/{test_heroes,test_heroes_contract,test_specter_bundled,test_specter_boot,test_specter_service,test_specter_assignment_service,test_specter_wire,test_specter_routes,test_specter_assignment_routes,test_specter_scene_art,test_contract_producers}.py` | specter-identity | 3 |
| `backend/specter_arena/store/migrations/0013_hero_vi.sql` (new), `backend/specter_arena/store/specters.py` | work-ledger | 3 |
| `backend/tests/test_store_hero_vi_migration.py` (new), `test_store_heroes.py`, `test_store_hero_choice.py`, `specter_fakes.py` | work-ledger | 3 |
| `docs/release/data-and-recovery.md`, `docs/submission/architecture.md`, `docs/release/evidence-checklist.md` (new row only) | work-ledger | 3 |
| `ui/src/contracts/types.ts`, `ui/src/specters/{useSpecters,useHeroes,heroes,copy,SpecterDetail,testData}.ts(x)`, `ui/src/arena/{specterShape,testData}.ts`, `ui/src/observatory/BotDetail.tsx`, `ui/src/host/paths.ts` | experience | 3 |
| `ui/src/arena/heroCombat.ts`, `ui/src/arena/ultimateTiming.ts` (narrowing), `ui/src/arena/arena.css` (basic Vi motion) | experience | 3 |
| `ui/fixtures/specter-bodies.ts` | experience (v4 edits) and crew-integration (`HERO_COLOURS`) | 3 |
| `ui/src/specters/useSpecters.test.tsx`, `contracts.test.ts`, spike `actorSpec.test.ts` and `devNav.test.ts`, other listed unit tests | experience | 3 |
| `tests/e2e/specters.spec.ts`, `roster-profile.spec.ts`, `threejs-actors.spec.ts` | experience (changes) and delivery (counts) | 3 |
| `avatar-packs/packs/specters-vi.pack.json` (new), `avatar-packs/index.json` | crew-integration | 3 |
| `ui/fixtures/{specter-bodies,arena-scenarios,scene-bodies}.test.ts`, `ui/preview/SummonGallery.tsx` (comment) | crew-integration | 3 |
| `docs/provenance.md`, `docs/characters/vi/README.md`, `docs/submission/{provenance-summary,features}.md`, `docs/release/ability-levels-runbook.md`, `docs/release/oa-5-runbook.md` | delivery | 3 |
| `app.json` (`highlights[0]` only), `scripts/__tests__/{store-listing,avatar-packs}.test.mjs`, `avatar-packs/README.md` | delivery | 3 |
| `ui/src/arena/HeroEffects.tsx`, `ui/src/arena/arena.css` (Quill Dart, Slipstream, shadow), `HeroEffects.test.tsx`, `css.test.ts`, `AnimatedSpecter.test.tsx` | experience | 4 |

Not changed by FP-64: the other eleven heroes' rows and art, bindings and XP code, `ULTIMATE_HEROES` and the 55 sheets, `scripts/check-provenance.mjs`, `scripts/package.mjs`, `scripts/check-schema.mjs`, the CI workflow, dependency manifests and lockfiles, `app.json` permissions and version, migrations 0001 to 0012, other features' spec folders, `docs/migration/MIGRATION_STATUS.md`, and spike production source.

## Risks and rollback

- Migration 0013 is a table rebuild and is not reversible after a Vi assignment is stored. Rolling back PR 3 on an installed store means restoring the pre-migrate backup (`pre-migrate-v12-to-v13`) that `open_store` writes before migrating. A v12 build refuses to open a v13 store, and anything saved after the upgrade is lost on restore.
- PR 1, PR 2 and PR 4 roll back with `git revert` of the merge commit. PR 3 reverts in git, with the data caveat above.
- The first random pick after upgrade is Vi until counts even out (OD-10).
- Vi's anchor is a measured candidate. PR 3 does not merge until a browser check confirms the foot point within 1 px at 44 px (OD-6).
- Vi's art is accepted as framed, about 6% shorter than its neighbours (OD-7).
- `spec/ids.md`, `spec/index.md`, `docs/provenance.md` and `contracts/OWNERS.md` are single-writer files shared with other open work. Rebase with direct edits and grep for conflict markers before pushing.
- Browser checks, installed-Crew checks and the avatar-pack import are reported apart from CI and stay pending until run.
