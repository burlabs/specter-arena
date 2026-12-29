# FP-64 requirements: Vi, Keeper of Lost Things, the twelfth Specter

One session, one design, four PRs (OD-21). PR 1 is this folder and the spec ids. PR 2 adds the per-hero Ultimate readiness seam with no behaviour change for the eleven. PR 3 enables Vi atomically: migration, roster, contracts, assets, UI maps, avatar pack, fixtures, listing text, docs and tests. PR 4 adds the Quill Dart and Slipstream presentation. Vi's signature Ultimate (Murder of Echoes) needs new sheets and Exalted is separate work; both are out of scope (FP-64-F1, future). Vi is a selectable hero appearance, not a bot: no binding, XP, task or approval semantics change.

The criteria and requirements are grouped by component. Id ranges: specter-identity AC01-19 and `FP64-REQ-01` to `FP64-REQ-19`; work-ledger AC20-29 and `FP64-WL-*`; experience AC30-59 and `FP64-REQ-20` to `FP64-REQ-49`; crew-integration AC60-69 and `FP64-CI-*`; delivery AC70-84 and `FP64-DEL-*`. Each id is defined once. Tunable presentation values named in the criteria (timings, colours) are labelled proposals (OD-17).

## Acceptance criteria

### Specter-identity (PR 3)

- **FP-64-AC01:** Vi is hero 12 after bur; eleven existing ids, order, text, art, hashes and asset ids unchanged
- **FP-64-AC02:** Validator accepts exactly 12 and rejects 11, 13, duplicate ids or names, bad keys
- **FP-64-AC03:** Vi's text is the approved short profile within the limits; no lore field exists
- **FP-64-AC04:** Portrait pinned by exact hash, id `ast_3a6229407c9be9b531ad33ad`, RGBA 256x256
- **FP-64-AC05:** Sprite and thumbnail pinned by exact hash, served on the existing scene route
- **FP-64-AC06:** PNGs moved byte for byte; no tracked duplicate; provenance rows repointed
- **FP-64-AC07:** `heroes.v2`, `specter.v4`, `specters.v4` frozen with rows, exemptions and cases incl. next-major
- **FP-64-AC08:** `heroes.v1`, `specter.v2/v3`, `specters.v2/v3` RETIRED, nothing emits them
- **FP-64-AC09:** Every specter route answers v4, `/api/heroes` answers v2
- **FP-64-AC10:** Existing assignments, ordinals, avatars, `assignedBy` read back unchanged
- **FP-64-AC11:** `vi` assignable and unknown ids rejected; first random pick after upgrade is Vi
- **FP-64-AC12:** Missing or tampered Vi art fails closed per existing rules
- **FP-64-AC13:** Gallery bound holds (12 + 100 < 200); Vi last among bundled
- **FP-64-AC14:** Backend suite updated and green; registry counts 41 and nine retired
- **FP-64-AC15:** UI parsers and types accept exactly the new shapes
- **FP-64-AC16:** `heroes.json`, `HERO_IDS`, SQL CHECK and schema enums list the same twelve ids in order
- **FP-64-AC17:** No lore, ability or animation field in any backend contract
- **FP-64-AC18:** Rollback documented as restore-from-backup
- **FP-64-AC19:** No new route, permission, remote fetch or dependency

### Work-ledger (PR 3)

- **FP-64-AC20:** A v12 store with every existing assignment migrates to v13 and every `hero_assignment` and `avatar_revision` row (all columns, `assigned_by` and `revision_id` included) is identical afterwards
- **FP-64-AC21:** `hero_id` accepts `vi` and still rejects any other id; `vi` ordinals run 1, 2, …
- **FP-64-AC22:** The 7 hero/avatar triggers and `asset_keep` exist after 0013 and `asset_keep` SQL equals its pre-migration text; both tables stay append-only
- **FP-64-AC23:** A failure inside 0013 leaves the store at v12 with unchanged rows and no `*_new` tables
- **FP-64-AC24:** `open_store` on a v12 store writes one `pre-migrate-v12-to-v*.db` backup (still v12) and reports ready at v13
- **FP-64-AC25:** `HERO_IDS` equals `heroes.json` order with `vi` last; the CHECK text of 0013 equals `HERO_IDS`; 0007 and 0011 equal `HERO_IDS[:11]`
- **FP-64-AC26:** The first random pick after upgrade offers only `vi`; a picked hero is unaffected
- **FP-64-AC27:** Row counts of every table other than the two hero tables are unchanged by 0013, and no XP, task, recap, lifecycle or export source file is modified
- **FP-64-AC28:** Full backend suite is green; `npm run check:schema` reports 13 migrations
- **FP-64-AC29:** `data-and-recovery.md`, `architecture.md` and `evidence-checklist.md` describe 0013 and store version 13, including the backup-restore rollback

### Experience (PR 2: AC30-35, AC57; PR 3: AC36-48, AC56, AC59; PR 4: AC49-55, AC58)

- **FP-64-AC30:** `implementedFor(id).ultimate` is true for each of the 11 ids and false for an id with no `ULTIMATE_TIMING` row, `implementedFor(null)` and `(undefined)` equal `IMPLEMENTED_ABILITIES`
- **FP-64-AC31:** `exchangePlanner.ts`, `sceneFrame.ts`, `AbilityRow` (via `SpecterInspector`), `HeroProfile` and both practice hooks pass the hero; a grep for `resolveAbilities(` in non-test code shows no call that has a hero available and omits it
- **FP-64-AC32:** `usePracticeShowcase('newcomer')` reports `ultimate:not-implemented` and a disabled Ultimate button with no "loading" paragraph; `usePracticeShowcase('vell')` is unchanged
- **FP-64-AC33:** `INSPECTOR.exaltedNotAvailable` no longer exists; `INSPECTOR.notAvailableYet === 'Not available yet'`; the existing `AbilityRow`, `HeroProfile` and `ability-levels` text assertions pass unedited
- **FP-64-AC34:** for each of `HERO_IDS` (PR 2 state) the statuses at levels 1, 2, 5, 10 in live, recap and practice mode equal the pre-PR value; the unchanged existing suites pass
- **FP-64-AC35:** `UltimateHeroId` and `ULTIMATE_HERO_IDS` are used by both ultimate maps and every test that iterates ultimate heroes; after PR 3 `ULTIMATE_HERO_IDS` has 11 entries and omits `vi`; adding `vi` to a map without sheets fails type-check
- **FP-64-AC36:** `HERO_IDS` equals the `heroId` enum of `specter.v4.schema.json`; `HERO_IDS` minus `vi` equals the enum of `specter.v2` and `specter.v3`
- **FP-64-AC37:** `SPECTER_V4_KEYS`, `SPECTERS_V4_KEYS`, `HEROES_V2_KEYS`, `HEROES_V2_ITEM_KEYS` equal the property names of the schema files in both directions (`contracts.test.ts`)
- **FP-64-AC38:** `parseSpecters` accepts `contractVersion: 4` and refuses 3 and 2; `parseHeroes` accepts version 2 with exactly 12 items and refuses version 1 and 11 items; `assign('vi')` round-trips
- **FP-64-AC39:** with `vi` removed from each of `HERO_ANCHORS`, `HERO_IDLE_MS`, `HERO_COMBAT`, `STRIKE_RGB`, `npm run typecheck` fails (probe, then revert)
- **FP-64-AC40:** `HERO_ANCHORS.vi = [0.499, 0.9082]`, `HERO_IDLE_MS.vi = 1700`, `HERO_COMBAT.vi = {560, 1000, 300, 640}`, `STRIKE_RGB.vi = 'rgb(160, 130, 230)'`; the CSS durations equal the combat timings
- **FP-64-AC41:** `css.test.ts` passes with 12 heroes: idle keyframe plus rule, attack and cast keyframes plus rules for `vi`, no unused or undeclared keyframe, no hex, no `!important` outside the final media block
- **FP-64-AC42:** for Vi at level 5 or more: `AbilityRow`, `PracticeControls` (preview and bot), `sceneFrame` show `not-implemented`; at level 1-4, `locked`; `play('ultimate')` starts nothing; no request to `/ultimates/vi-*`; planner never yields an `ultimate` exchange and never a cast in its place; `ultimateWarmList` excludes Vi
- **FP-64-AC43:** `grep -rn "11 |eleven" ui/src --include=copy.ts` shows none for heroes; the two strings in `ui/src/specters/copy.ts` L76 and L82 no longer carry a count
- **FP-64-AC44:** `HERO_COLOURS` has 12 entries; `scene-bodies` serves `hero-vi-sprite` and `hero-vi-thumbnail`; fixture bodies are specter.v4 / specters.v4 / heroes.v2; the plain specter routes answer v4
- **FP-64-AC45:** every test listed in the changeset's "Existing Tests Impacted (PR 3)" passes; none is deleted or skipped; counts say 12
- **FP-64-AC46:** `specters.spec.ts` Ultimate-for-each-hero keeps 11 heroes; a Vi test shows a disabled Ultimate and no sheet request; the stay-inside-stage loop has 12 heroes and Vi runs Attack and Cast only; `roster-profile.spec.ts` counts 12; `threejs-actors.spec.ts` A2 and A7 use 12 Bots
- **FP-64-AC47:** `git diff --stat origin/main -- ui/src/spike` lists only `*.test.ts` files; `npm run build:spike` and `build:preview:spike` succeed
- **FP-64-AC48:** the visual checklist rows for 44, 64 and 96 px, fitted and zoomed, inspector open, show the foot point within 1 px of Vi's token foot point at 44 px and no jump on zoom or inspector open; evidence attached to PR 3
- **FP-64-AC49:** Vi attack mounts `.sa-fx-vi-quill` (trail, two feathers, burst, three flecks); feather arrival and burst start fall at 52-60% of 560 ms; each class is styled in `arena.css` (`HeroEffects.test.tsx`)
- **FP-64-AC50:** `sa-arena-vi-cast` is applied only to `.sa-hero--vi.sa-is-cast.sa-is-animated .sa-hero__img`; `0%,100%` is identity; no Vi rule animates `.sa-hero` or the token; the foot point after the cast equals the foot point before
- **FP-64-AC51:** `.sa-hero--vi::after` is un-animated, `z-index: -1`, centred on (49.9%, 90.8%); Vi's `img` has `filter: none`; during a cast the ellipse's rect is identical at 0, 400, 640 and 1000 ms (Playwright `getBoundingClientRect` samples)
- **FP-64-AC52:** with `reducedMotion: 'reduce'`, with the arena Pause pressed and with `document.visibilityState === 'hidden'`: `.sa-hero__fx` absent, class `sa-is-static`, no Vi animation running (`document.getAnimations()` has none on Vi nodes); no new JS timer or `animation` outside `.sa-is-animated` selectors
- **FP-64-AC53:** the stay-inside-stage e2e (1440 and 390 px) passes with Vi Attack and Cast; `EFFECT_EXTENT` is unchanged
- **FP-64-AC54:** target left: `--sa-fx-flip` is `-1`, both layers mirror, the `img` has no negative scale; target right: `1`; sprite never mirrored
- **FP-64-AC55:** the Vi shadow appears with the sprite during the entrance (animation `sa-arena-summon-reveal` on `::after`); flinch moves only the img; shadow stays
- **FP-64-AC56:** the checklist in the changeset has a result (pass, fail, or "pending") per cell in the PR description, apart from CI results and apart from installed-Crew results; no cell reported passed without a screenshot or DOM measurement
- **FP-64-AC57:** `npm run coverage` passes the repository threshold (90% per scope per research; the exact thresholds are in the `coverage` script) on each PR
- **FP-64-AC58:** `git diff origin/main -- ui/src/arena/arena.css ui/src/arena/HeroEffects.tsx` has no changed line that mentions a hero other than `vi` (reviewed with `git diff -U0` and a grep); the `numbered` helper move is the only non-Vi line
- **FP-64-AC59:** `npm run build` output (`ui/dist`) contains no `data:image/png` for hero art and no file from `ui/fixtures/`; `npm run check:fixtures` passes; `ui/src` has no import from `ui/fixtures`

### Crew-integration (PR 3)

- **FP-64-AC60:** `avatar-packs/packs/specters-vi.pack.json` exists, 382050 bytes, envelope id `specters-vi`, accent `#C4B5FD`, working tail of three feather motes plus one silver `#CBD5E1` arc
- **FP-64-AC61:** Each of the four states embeds exactly one PNG equal to `art/vi.png` (sha256 `3a6229407c9be9b531ad33adff030b9bccbe7bbdd54c658f203007f7efcd26fc`); no script, no remote URL
- **FP-64-AC62:** `index.json` has `packCount` 12 and a last entry `specters-vi` with `bytes` equal to the file size and `sourceBlobSha` `8f61e9af2f6185b64c015577bfc43edceae86edf`
- **FP-64-AC63:** `HERO_COLOURS` has 12 entries, the twelfth `[96, 84, 140]`; no fixture scenario serves a grey Vi
- **FP-64-AC64:** Fixture tests pin twelve names; wrap at 12; 13 bots give `[2,1,…,1]`; unassigned in the 7-bot case are `tide, lume, moss, bur, vi`
- **FP-64-AC65:** `SCENE_ASSET_KEYS_SERVED` has 29 keys in pinned order, Vi's sprite and thumbnail last
- **FP-64-AC66:** The preview serves Vi's real sprite, thumbnail and portrait through `registerRealArt` with no source change; `fixture-art-isolation` still passes
- **FP-64-AC67:** `app.json` permissions, `version`, `minKiroCrewVersion`, `backend/app.py` routes, `ui/fixtures/host-modules.ts` and `docs/compatibility/*` have no diff
- **FP-64-AC68:** The release tarball excludes `avatar-packs/`; no generator or builder file is in the diff
- **FP-64-AC69:** `build.py` run on `art/vi.png` reproduces the committed pack byte for byte

### Delivery (AC70 in PR 1; AC71-84 in PR 3)

- **FP-64-AC70:** `check-spec-ids.mjs` passes with the FP-64 prefixes registered, every FP-64 id defined once in this file and every reference resolving.
- **FP-64-AC71:** The three approved Vi PNGs are tracked only at `backend/specter_arena/specters/art/vi.png`, `scene/hero-vi-sprite.png` and `scene/hero-vi-thumbnail.png`, byte for byte (sha256 `3a6229407c9be9b531ad33adff030b9bccbe7bbdd54c658f203007f7efcd26fc`, `a78771731bf5c44fb308aba655089a772952e86fd5fdcfbd2b33133fc92444db`, `a8a508e7f53fdff740535265e318c69b15148ccf745bf4d5b317c1996b3c23fa`); nothing remains under `docs/characters/vi/assets/`.
- **FP-64-AC72:** `docs/provenance.md` has one row per moved file with the runtime path and the same sha256, bytes and pixels, the ChatGPT image-generation statement is intact, no allowlist or guard is weakened, and `npm run check:provenance` passes.
- **FP-64-AC73:** `ULTIMATE_HEROES`, `ui/ultimates/manifest.json`, the 55 sheets and `scripts/gen-ultimate-assets.py` are unchanged; no `ui/ultimates/vi-*` file exists.
- **FP-64-AC74:** Every current statement that the roster has eleven heroes reads twelve (listed in the design), every history or still-true statement is untouched, and `git diff` shows no edit to a migration, an existing exemption reason, another FP's spec folder or `MIGRATION_STATUS.md`.
- **FP-64-AC75:** `app.json` names Vi in `highlights[0]` and `store-listing.test.mjs` asserts twelve names; permissions, version and `minKiroCrewVersion` are unchanged.
- **FP-64-AC76:** `avatar-packs/` has `specters-vi.pack.json`, an index entry, README link and motion-theme lines, and `docs/provenance.md` has its pack row with the Vi portrait blob sha `8f61e9af2f6185b64c015577bfc43edceae86edf`; `avatar-packs.test.mjs` asserts twelve packs and has no Vi exemption.
- **FP-64-AC77:** `tests/e2e/specters.spec.ts` and `tests/e2e/roster-profile.spec.ts` count twelve heroes; the Ultimate-plays loop keeps its eleven heroes and Vi is asserted separately as not available; the FP-24 containment loop covers Vi Attack and Cast.
- **FP-64-AC78:** The release tarball and the `release` branch tree contain the three Vi runtime PNGs and nothing under `docs/characters/vi/assets/`; `ui/dist` holds only `index.mjs`; no `ui/src` file references a hero PNG.
- **FP-64-AC79:** No change touches `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `infra/package*.json`, `backend/uv.lock`, `requirements.txt`, `scripts/check-provenance.mjs`, `scripts/package.mjs`, `scripts/check-schema.mjs` or any permission.
- **FP-64-AC80:** Verification results are reported in three separate lists (automated, browser, installed Crew); a check that was not run is listed as pending.
- **FP-64-AC81:** `npm run check:schema` passes with the new-major `heroes`, `specter` and `specters` schemas, their cases, `OWNERS.md` rows and one reviewed exemption per new `heroId` enum.
- **FP-64-AC82:** `tests/e2e/threejs-actors.spec.ts` counts twelve actors for `actorheroes=all` and the spike build, `MIGRATION_STATUS.md` and the production entry are unchanged.
- **FP-64-AC83:** The UI bundle cap in `ui/src/build-output.test.ts` is restated only if the measured size exceeds it, with the measured number in the comment.
- **FP-64-AC84:** Each PR is reversible by `git revert` of its merge commit; the PR 3 rollback record names the migration, which is not reversible on a database that has since stored a Vi assignment.

## Requirements

Each row gives the id, the requirement, the acceptance check and the criteria it maps to.

### Specter-identity

| Id | Requirement | Acceptance check | Criteria |
|---|---|---|---|
| FP64-REQ-01 | `vi` is the twelfth entry of `heroes.json`; the eleven existing ids, order, text, art, hashes and asset ids do not change | `test_heroes.py` pinned lists; `test_specter_bundled.py` PINNED and A01 ids; `git diff` shows no edit to the eleven entries | FP-64-AC01 |
| FP64-REQ-02 | The validator accepts exactly 12 heroes and still rejects 11, 13, duplicates and bad keys | `test_heroes.py` | FP-64-AC02 |
| FP64-REQ-03 | Vi's text is the approved short profile and fits the validated limits (name 6, epithet 60, personality 220, appearance 200); long lore stays in docs | `test_heroes.py` Vi test; schema field lists unchanged | FP-64-AC03 |
| FP64-REQ-04 | Portrait pinned in `bundled.py` by exact hash; id `ast_3a6229407c9be9b531ad33ad`; the eleven existing ids unchanged | `test_specter_bundled.py` | FP-64-AC04 |
| FP64-REQ-05 | Sprite and thumbnail pinned in `scene_art.py` by exact hash and served on the existing route with existing failure behaviour | `test_specter_scene_art.py` | FP-64-AC05 |
| FP64-REQ-06 | The three PNGs are moved byte for byte to `art/vi.png`, `scene/hero-vi-sprite.png`, `scene/hero-vi-thumbnail.png`; no tracked copy under `docs/characters/vi/assets/`; provenance rows repointed | `shasum`, `git diff -M`, `check:provenance` | FP-64-AC06 |
| FP64-REQ-07 | `heroes.v2`, `specter.v4`, `specters.v4` exist as FROZEN contracts with owner rows, reviewed exemptions and cases | `check:schema`, case runners | FP-64-AC07 |
| FP64-REQ-08 | `heroes.v1`, `specter.v2/v3`, `specters.v2/v3` are RETIRED in the same PR and nothing emits them | `test_contract_producers.py` nine retired; route tests | FP-64-AC08 |
| FP64-REQ-09 | Every route that emits a specter(s) body answers v4; `GET /api/heroes` answers `heroes.v2` | route and wire tests | FP-64-AC09 |
| FP64-REQ-10 | Existing assignments, ordinals, avatars and `assignedBy` read back unchanged after the upgrade | work-ledger migration test plus an identity wire test over upgraded rows | FP-64-AC10 |
| FP64-REQ-11 | `choose_hero` and `assign_hero` accept `vi`, reject unknown ids; a random request after upgrade picks Vi (documented, OD-10) | assignment service tests; work-ledger random-pick test | FP-64-AC11 |
| FP64-REQ-12 | A missing or tampered Vi portrait fails closed for the whole bundled set; a missing scene file drops only its own key; both caught by tests | bundled tamper test; scene tamper test; none-skipped test | FP-64-AC12 |
| FP64-REQ-13 | Gallery stays under `MAX_LISTED_ASSETS` (12 bundled + 100 uploads = 112 < 200); Vi sorts last among bundled | `test_specter_service.py` gallery tests | FP-64-AC13 |
| FP64-REQ-14 | Backend tests for roster, validator, pins, contracts, routes and wire updated or added; producers registry counts correct | `pytest backend/tests` | FP-64-AC14 |
| FP64-REQ-15 | UI parsers and types accept exactly the new shapes (interface requirements, experience owns the code) | experience tests plus Step 9 real-body probe | FP-64-AC15 |
| FP64-REQ-16 | `HERO_IDS`, the SQL CHECK, `heroes.json`, and every schema enum list the same twelve ids in the same order | `test_heroes_contract.py`, `test_store_heroes.py` | FP-64-AC16 |
| FP64-REQ-17 | No lore, ability or animation field enters any backend contract | schema diff; `_FIELDS` unchanged | FP-64-AC17 |
| FP64-REQ-18 | Rollback documented: restore the pre-migrate backup, no downgrade | PR description and `data-and-recovery.md` sentence | FP-64-AC18 |
| FP64-REQ-19 | No new route, permission, remote fetch or dependency | `git diff` of `app.json`, `package.json`, `specter_routes.py` route table | FP-64-AC19 |

### Work-ledger

| Id | Requirement | Acceptance check | Criteria |
|---|---|---|---|
| FP64-WL-01 | Migration 0013 widens the `hero_id` CHECK to 12 ids and copies every row unchanged (OD-11). | `backend/tests/test_store_hero_vi_migration.py` row-identity and CHECK tests | FP-64-AC20, FP-64-AC21 |
| FP64-WL-02 | `HERO_IDS` gains `vi` as the twelfth entry, in `heroes.json` order. | `test_heroes_contract.py`, `test_store_heroes.py` | FP-64-AC25 |
| FP64-WL-03 | All hero and avatar triggers and `asset_keep` are recreated exactly. | `test_store_hero_vi_migration.py` trigger and `asset_keep` tests | FP-64-AC22 |
| FP64-WL-04 | Upgrade, rollback on failure and the pre-migrate backup are tested. | `test_store_hero_vi_migration.py` failure and backup tests | FP-64-AC23, FP-64-AC24 |
| FP64-WL-05 | Tests that assume 11 heroes are updated; `specter_fakes.assign_unassigned` cycles 12 (OD-12). | `pytest backend/tests`; `npm run check:schema` reports 13 migrations | FP-64-AC28 |
| FP64-WL-06 | The first random pick after upgrade is Vi, documented by a test (OD-10). | `test_store_hero_vi_migration.py` random-pick test | FP-64-AC26 |
| FP64-WL-07 | Docs state store version 13 and describe 0013. | `git diff docs/` shows only the three store docs | FP-64-AC29 |
| FP64-WL-08 | XP, task credit, recap, lifecycle, export and bindings are untouched and shown to be. | `test_other_tables_are_not_touched`; `git diff --stat` on `store`, `work`, `lifecycle` | FP-64-AC27 |

### Experience

| Id | Requirement | Acceptance check | Criteria |
|---|---|---|---|
| FP64-REQ-20 | Ultimate readiness is per hero and derived from data presence | The checks named in FP-64-AC30 | FP-64-AC30 |
| FP64-REQ-21 | The resolver receives the hero at every hero-aware site | The checks named in FP-64-AC31 | FP-64-AC31 |
| FP64-REQ-22 | Practice and showcase abilities are per hero | The checks named in FP-64-AC32 | FP-64-AC32 |
| FP64-REQ-23 | Neutral not-implemented copy | The checks named in FP-64-AC33 | FP-64-AC33 |
| FP64-REQ-24 | No behaviour change for the eleven | The checks named in FP-64-AC34 | FP-64-AC34 |
| FP64-REQ-25 | One owner of "which heroes have an Ultimate" | The checks named in FP-64-AC35 | FP-64-AC35 |
| FP64-REQ-26 | `HERO_IDS` has 12 ids, `vi` last | The checks named in FP-64-AC36 | FP-64-AC36 |
| FP64-REQ-27 | v4 / heroes.v2 types and key tables | The checks named in FP-64-AC37 | FP-64-AC37 |
| FP64-REQ-28 | Parsers follow the new majors | The checks named in FP-64-AC38 | FP-64-AC38 |
| FP64-REQ-29 | A forgotten Vi row is a compile error | The checks named in FP-64-AC39 | FP-64-AC39 |
| FP64-REQ-30 | Vi rows | The checks named in FP-64-AC40 | FP-64-AC40 |
| FP64-REQ-31 | Basic Vi motion | The checks named in FP-64-AC41 | FP-64-AC41 |
| FP64-REQ-32 | Vi Ultimate is non-playable everywhere | The checks named in FP-64-AC42 | FP-64-AC42 |
| FP64-REQ-33 | No count of 11 in rendered copy | The checks named in FP-64-AC43 | FP-64-AC43 |
| FP64-REQ-34 | Fixtures follow 12 heroes | The checks named in FP-64-AC44 | FP-64-AC44 |
| FP64-REQ-35 | Unit tests updated | The checks named in FP-64-AC45 | FP-64-AC45 |
| FP64-REQ-36 | e2e updated | The checks named in FP-64-AC46 | FP-64-AC46 |
| FP64-REQ-37 | Spike unchanged in source | The checks named in FP-64-AC47 | FP-64-AC47 |
| FP64-REQ-38 | Anchor confirmed in a browser | The checks named in FP-64-AC48 | FP-64-AC48 |
| FP64-REQ-39 | Quill Dart | The checks named in FP-64-AC49 | FP-64-AC49 |
| FP64-REQ-40 | Slipstream lift and bank on the img only | The checks named in FP-64-AC50 | FP-64-AC50 |
| FP64-REQ-41 | Stable ground shadow | The checks named in FP-64-AC51 | FP-64-AC51 |
| FP64-REQ-42 | Reduced motion, hidden and pause | The checks named in FP-64-AC52 | FP-64-AC52 |
| FP64-REQ-43 | Effects inside the stage | The checks named in FP-64-AC53 | FP-64-AC53 |
| FP64-REQ-44 | Mirrored directions | The checks named in FP-64-AC54 | FP-64-AC54 |
| FP64-REQ-45 | Summon and flinch | The checks named in FP-64-AC55 | FP-64-AC55 |
| FP64-REQ-46 | Visual checklist run and reported separately | The checks named in FP-64-AC56 | FP-64-AC56 |
| FP64-REQ-47 | Coverage | The checks named in FP-64-AC57 | FP-64-AC57 |
| FP64-REQ-48 | Other heroes untouched in PR 4 | The checks named in FP-64-AC58 | FP-64-AC58 |
| FP64-REQ-49 | No bundle or fixture leak | The checks named in FP-64-AC59 | FP-64-AC59 |

### Crew-integration

| Id | Requirement | Acceptance check | Criteria |
|---|---|---|---|
| FP64-CI-01 | `avatar-packs/packs/specters-vi.pack.json` exists, built only from the approved 256 px portrait, accent `#C4B5FD`, feather-motes plus silver-arc working tail (OD-20). | `wc -c`; `cmp` against the builder output; `node --test scripts/__tests__/avatar-packs.test.mjs`; the per-hero test loop for `vi` | FP-64-AC60, FP-64-AC61 |
| FP64-CI-02 | `avatar-packs/index.json` lists it last and says `packCount` 12. | avatar-packs test; `git hash-object` of `vi.png` | FP-64-AC62 |
| FP64-CI-03 | Fixture SDK: a twelfth `HERO_COLOURS` entry, so Vi is not a grey placeholder. | new test `HERO_COLOURS.length === roster.heroes.length`; `scene-bodies.test.ts` | FP-64-AC63 |
| FP64-CI-04 | Fixture tests and comments follow a 12-hero roster. | `npx vitest run ui/fixtures`; `scene-bodies.test.ts` | FP-64-AC64, FP-64-AC65 |
| FP64-CI-05 | Preview shows Vi's real art with no code change. | `npm test`; browser check in the experience checklist (pending until run) | FP-64-AC66 |
| FP64-CI-06 | No change to `app.json` permissions, routes, host modules, backend wiring or the host seam docs. | `git diff origin/main -- app.json` shows only `highlights[0]` (delivery); empty diff on the others | FP-64-AC67 |
| FP64-CI-07 | The pack is not shipped in the release tarball, and no generator is committed. | `npm test` (`package.test.mjs`); `git diff --name-only` has no `build.py` | FP-64-AC68 |
| FP64-CI-08 | The pack can be regenerated identically from `backend/specter_arena/specters/art/vi.png` by the out-of-repo builder. | `cmp` returns 0 | FP-64-AC69 |

### Delivery

| Id | Requirement | Acceptance check | Criteria |
|---|---|---|---|
| FP64-DEL-01 | The prefixes `FP64-REQ`, `FP64-CI`, `FP64-WL`, `FP64-DEL` and `FP-64-AC` are registered in `spec/ids.md`, the spec folder exists and `spec/index.md`, `.kiro/specs/README.md` and the component index link it | `npm run check:schema` (`check-spec-ids.mjs`) | FP-64-AC70 |
| FP64-DEL-02 | The three Vi PNGs move with `git mv` to the runtime paths; hashes are verified before and after; no copy stays under `docs/characters/vi/assets/` | `git diff --stat -M origin/main...HEAD` shows three renames at 100%; `shasum -a 256` of the three runtime files; `git ls-files docs/characters/vi/assets` is empty | FP-64-AC71 |
| FP64-DEL-03 | The three provenance rows carry the runtime paths and unchanged sha256, bytes and pixels; the "review-stage" and "not registered" wording is removed; the art statement and counts are current | `npm run check:provenance`; `docs/provenance.md` Vi section | FP-64-AC72 |
| FP64-DEL-04 | The Ultimate inventory stays at eleven heroes (55 sheets); Vi has no sheet, manifest entry or timing row | `scripts/__tests__/ultimate-assets.test.mjs`; `git ls-files ui/ultimates \| grep -c vi-` equals 0 | FP-64-AC73 |
| FP64-DEL-05 | Current-invariant docs and tests state twelve heroes; dated, historical and still-true statements are untouched | the file list in the design; `git diff --name-only` contains none of the do-not-touch files | FP-64-AC74 |
| FP64-DEL-06 | The store listing text names Vi and its test counts twelve; permissions and version are unchanged | `scripts/__tests__/store-listing.test.mjs` | FP-64-AC75 |
| FP64-DEL-07 | The avatar-pack test, index, READMEs, provenance and submission summary agree on twelve packs including `specters-vi` | `scripts/__tests__/avatar-packs.test.mjs`; `npm run check:provenance` | FP-64-AC76 |
| FP64-DEL-08 | The e2e specs count twelve heroes, keep eleven Ultimates and assert Vi's Ultimate is not available | `npm run test:e2e` (`tests/e2e/specters.spec.ts`, `roster-profile.spec.ts`, `threejs-actors.spec.ts`) | FP-64-AC77, FP-64-AC82 |
| FP64-DEL-09 | The package and release checks pass with the Vi art shipped and no docs raster shipped | `npm run package -- --out <dir>`; `npm run release:branch -- --dry-run --out <dir> --compare-tarball <tgz>`; the `ls ui/dist` check | FP-64-AC78, FP-64-AC83 |
| FP64-DEL-10 | No shared single-writer file, guard script, CI job, dependency or permission changes | `git diff --name-only origin/main...HEAD` against the AC79 list | FP-64-AC79, FP-64-AC84 |
| FP64-DEL-11 | The contract registry (`OWNERS.md`, cases, exemptions) is consistent for the new majors | `npm run check:schema` (`check-schema.mjs`) | FP-64-AC81 |
| FP64-DEL-12 | The three result lists (automated, browser, installed Crew) are written to the PR body and `docs/release/evidence-checklist.md` has no edit to its dated rows | PR body; `git diff` on the checklist | FP-64-AC80 |
