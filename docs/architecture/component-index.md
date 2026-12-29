# Component index

The repository is divided into five logical components. A component is an ownership unit for planning and review, not a deployable package.

| Component | Owns | Status |
|---|---|---|
| delivery | Toolchain, root commands, lockfiles and their checks, CI, the preview path (`infra/`, preview workflows), repository scripts, and all guidance docs | FP-00: PR-1, PR-3. FP-01: evidence validators, runbook. FP-02+03: contract tooling, spec ids, host-version policy. FP-04: spec ids, producer count and bundle budget guards, provenance disclosure. FP-06+07 (PR-A): spec ids, spec folder, producer count of fifteen, B11 e2e wait. FP-06+07 (PR-B): check-fixtures grant and agent guard, monitoring-scope generation paragraph, A01 provenance. FP-06+07 (PR-C): Figma Make provenance rows, measured bundle budget, `tests/e2e/specters.spec.ts`. FP-08+09 (PR-A): spec ids, spec folder, producer count of twenty. FP-08+09 (PR-B): monitoring-scope paragraph on acceptance and XP. FP-08+09 (PR-C): Figma Make provenance rows, measured bundle budget, `tests/e2e/work.spec.ts`. FP-10+11 (PR-A): B13 provenance rewrite with a row per art file, check-provenance art rows, spec ids, spec folder, producer count of twenty-one. FP-10+11 (PR-B): Figma Make provenance rows with the nine ported SVGs, measured bundle budget and raster guard, `tests/e2e/arena.spec.ts` smoke part. FP-10+11 (PR-C): inspector e2e (A-8 to A-12) and the `arena-perf-1` run with its record, restated bundle budget, monitoring-scope skip section for FD-31, `scene-asset` FROZEN FP-16 (PR-A): `check:schema` accepts RETIRED, producer meta-test counts 23 schemas, FP-16 spec folder and ids, summoning docs and OA-5 runbook rewritten. FP-64 (PR 1, #289): spec ids and the `fp-64-vi-twelfth-hero/` spec folder. FP-64 (PR 2, #290): per-hero Ultimate readiness seam. FP-64 (PR 3, #291): Vi enablement. FP-64 (PR 4, #292, draft; issue #288): Vi effect and shadow e2e in `tests/e2e/specters.spec.ts` and `tests/e2e/arena.spec.ts`, UI bundle cap restated to 432,000 characters. FP-66: spec ids, the `fp-66-while-you-were-away/` spec folder and `tests/e2e/away.spec.ts`. |
| crew-integration | The host seam: `app.json`, the UI mount entry, the Vite library build and its externals, the fixture stand-in and preview harness, the backend app and liveness probe | FP-00: PR-2, PR-4. FP-01: live probe. FP-02+03: slice 1 probe, store wiring, `GET /api/ready`. FP-04: attempts route, fixture SDK scenarios, mount swap. FP-06+07 (PR-B): `app.json` generation grant and app agent, `summoner/`, `specter_routes.py`. FP-08+09 (PR-B): `work/` (service, wire builders, boot), `work_routes.py`, `app.py` wiring; no grant change. FP-10+11 (PR-A): scene asset route (`GET /api/scene-assets/{key}`), `ApiError` mapping in `useHostApi`, fixture SDK scene assets. FP-10+11 (PR-B): `HostApi.mode` and the fixture `sourceMode`, arena scenarios (`arena`, `arena-no-art`, `arena-perf-1`, `arena-stale`, `arena-empty`), fixture call log. FP-10+11 (PR-C): `useHostNavigate` and the fixture `useNavigate`, handoff route record (`docs/compatibility/handoff-routes.md`), FD-31 skip FP-16 (PR-A): `app.json` loses `/api/chat` and the `agents` key, `agents/` and `summoner/` deleted, `specters/boot.py`, 7 routes, `check-fixtures` rejects any agent or chat grant, FIXTURE routes serve `specter.v2`. FP-67 (PR 2): the exact grant `=/api/crons` (`config.py` `CRONS_API_ENTRY`), `host/paths.ts` `SCHEDULE_PATH`, `patrols/schedule.ts` (field-by-field parser), `patrols/useSchedule.ts` (GET-only poll), `ui/fixtures/schedule-bodies.ts`, `/schedule` in `useHostNavigate`. |
| work-ledger | Ingesting bot work events and recording outcomes as facts | FP-02+03: the SQLite store, `backend/specter_arena/store/`. FP-04: `attempts_page` and the shared staleness cut. FP-06+07 (PR-A): migration 0005, `store/specters.py`. FP-08+09 (PR-A): five DRAFT wire contracts (`work-item`, `work-items`, `xp-summary`, `xp-summaries`, `xp-history`), migration 0006, `store/work.py`, `store/xp.py`, `store/xp_policy.py` FP-16 (PR-A): migration 0007, `hero_assignment`, `avatar_revision`; `store/specters.py` reduced to heroes, avatars and assets. |
| specter-identity | Each bot's hero, avatar and assets | FP-06+07 (PR-A): five DRAFT wire contracts. FP-06+07 (PR-B): `backend/specter_arena/specters/`, bundled A01 portraits, `SpecterService`. FP-10+11 (PR-A): eight more gallery portraits, hash-pinned scene rasters, `scene-asset` v1 (DRAFT). FP-10+11 (PR-C): `scene-asset` v1 FROZEN FP-16 (PR-A): `heroes.json` and loader, `specter.v2` and `specters.v2` (v1 identity contracts RETIRED), `SpecterService` reduced to reads, avatar and assets; `summoner/`, `profile.py`, `prompt.py`, `brief.py` removed. |
| experience | The game UI and its feature areas under `ui/src/` | FP-04: the bot roster and monitoring view in `ui/src/observatory/`; owns `ui/src/` feature areas from FP-04. FP-06+07 (PR-A): Roster and Specters tabs shell with a placeholder in `ui/src/specters/`. FP-06+07 (PR-C): Specters tab with the summoning flow, rename, portrait picker, manual entry and archive; portrait or token beside bot initials in roster rows; Specter fixtures and scoped `specters.css`. FP-08+09 (PR-C): the Work tab in `ui/src/work/`, accepted work, XP and level in the roster detail, the Progression panel, work fixtures and scoped `work.css`. FP-10+11 (PR-A): `SceneAssetV1` type and typed-contract row in `ui/src/contracts/`. FP-10+11 (PR-B): the Arena tab in `ui/src/arena/` (scene view model, effect map, scene, rail, minimap, list view, minions, cue layer, scene SVGs) and scoped `arena.css`. FP-10+11 (PR-C): the encounter inspector, Crew handoff list, diagnostic summary, celebrations and re-baseline FP-16 (PR-A): `SpecterV2` types, hero card and avatar picker, summoning UI removed, arena and roster read `specter.v2`. FP-66: the last-visit clock `ui/src/observatory/lastVisit.ts` and the "While you were away" card (`arena/AwayCard.tsx`, `arena/awayCounts.ts`, `arena/awayCopy.ts`) with an `away` recap kind. FP-67 (PR 2-3): `ui/src/patrols/` (`status.ts` rule table, `order.ts`, `PatrolBoard.tsx`, `PatrolMarks.tsx`, `copy.ts`), `patrolSpots` in `arena/mapLayout.ts`, `tests/e2e/patrols.spec.ts`. FP-68: `arena/usePhone.ts`, `arena/NeedsYouBar.tsx`, `pinchView` in `arena/geometry.ts`, the phone block in `arena.css`, `tests/e2e/phone.spec.ts`. |

## Shared files

Some files are touched by more than one component. They are changed by one open PR at a time, in the order the feature plan sets:

- root `package.json` and `package-lock.json`
- `.github/workflows/ci.yml`
- `infra/package.json` and `infra/package-lock.json`
- `backend/uv.lock` and the root `requirements.txt`

## FP-65 files

Files FP-65 (Needs-you rescue) created, by owning component.

| File | Component |
|---|---|
| `backend/specter_arena/store/migrations/0014_wait_episode.sql` | work-ledger |
| `backend/specter_arena/store/waits.py` | work-ledger |
| `backend/specter_arena/work/waits_wire.py` | crew-integration |
| `contracts/schemas/wait-item.v1.schema.json`, `contracts/schemas/waits.v1.schema.json` and their cases | work-ledger |
| `ui/src/arena/waits.ts`, `ui/src/arena/useWaits.ts` | experience |
| `ui/src/arena/StatusEmblem.tsx`, `ui/src/arena/EmblemGuide.tsx`, `ui/src/arena/NeedsYouPanel.tsx` | experience |
| `ui/fixtures/wait-bodies.ts` | crew-integration |
| `tests/e2e/waits.spec.ts` | delivery |
| `docs/compatibility/fp-65-needs-you-runbook.md` | delivery |

## FP-69 files

Files FP-69 (Warbands) created, by owning component.

| Files | Component |
|---|---|
| `backend/specter_arena/store/warbands.py`, `backend/specter_arena/work/warbands_wire.py`, `contracts/schemas/warband-member.v1.schema.json`, `contracts/schemas/warbands.v1.schema.json` | work-ledger |
| `ui/src/arena/warbands.ts`, `ui/src/arena/useWarbands.ts`, `ui/src/arena/WarbandSpirits.tsx`, `ui/src/arena/WarbandSection.tsx` | experience |
| `ui/fixtures/warband-bodies.ts`, `tests/e2e/warbands.spec.ts` | delivery |

## FP-70 files

Files FP-70 (Untrack bots) created, by owning component.

| File | Component |
|---|---|
| `backend/specter_arena/store/migrations/0015_bot_tracking.sql` | work-ledger |
| `backend/specter_arena/store/tracking.py`, `backend/specter_arena/store/tracking_change.py` | work-ledger |
| `backend/specter_arena/tracking_routes.py` | crew-integration |
| `contracts/schemas/tracking.v1.schema.json` and its cases | crew-integration |
| `ui/src/tracking/` | experience |
| `ui/fixtures/tracking-bodies.ts` | crew-integration |
| `tests/e2e/tracking.spec.ts` | delivery |
