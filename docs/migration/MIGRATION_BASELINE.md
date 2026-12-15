# Migration baseline: Specters of the Abyss (`burlabs/specter-arena`)

This file records what exists **today**, read from the checkout, before any Three.js work. The T-prompt text and `SOURCE_MAP.md` are requirements and hints, not evidence; every behavioural claim below cites `path:line` in the checkout.

**Date:** 2026-12-14. Prepared by the FP-37 planner from a read-only pass over the code. Line numbers refer to commit b37753c2822e85ccba9729c959258107c71dff5b (written `b37753c2`); edits after that commit move them. Paths such as `research/...`, `design/...` and `implementation/...` name documents in the planner workspace and are not files in this repository.

## 0. Source revision, environment, scratch state

| Fact | Value | Evidence |
|---|---|---|
| Repository | `burlabs/specter-arena`, public, MIT | program context 5 (2026-11-05) |
| Branch and commit | `main` = `b37753c2822e85ccba9729c959258107c71dff5b` ("FP-36 ... (#247)", committed 2026-12-01). `git rev-parse HEAD` in the fresh clone the repository checkout; `origin/main` is the same commit; working tree clean | `git`, `gh` read 2026-12-14 |
| `release` branch | `b889c6d9421ff3dc07aeecc6a2a694f91ba9adc4`, built from `b37753c2` (Master Session read with `gh`; not re-read by the planner) | Master notes |
| React / react-dom | **18.3.1**, exact pins in `devDependencies`; the host supplies React through its import map; the repo has **no `dependencies` block** | `package.json:25-50`; `package-lock.json` |
| Package manager | `npm@11.20.0` (`"packageManager"`), lockfileVersion 3, `package-lock.json`; Node `>=22` (`.nvmrc` 26) | `package.json:7-10` |
| Host | Crew app `minKiroCrewVersion` 0.12.0 (`app.json:4`). RC-4 sitting host was 0.13.1 (`docs/release/install.md:21`). **Installed Crew on this machine is 0.15.0** (`Info.plist`, `kirocrew --version`) | `research/crew-host-constraints.md` 0 |
| Open PRs | #248 only: draft, `demo/fixture-preview`, "never merge" (judges' hosted demo). Not touched | `gh pr list` 2026-12-14 |

### Uncommitted scratch clones (recorded, not touched)

Both are at `c2104dbe1d1786d354ae3d67439b735b9608dafb` (FP-15 PR-B, 2026-11-18), 18 days behind `main`, with no stashes. Nothing in them is needed by FP-37 or the migration. They must not be reset, stashed, cleaned or deleted by any FP-37 PR.

| Clone | Uncommitted content |
|---|---|
| ``_specter_fp14_scratch_crew-integration` (a scratch clone in the owner\'s Crew workspace)` | modified `backend/specter_arena/proxy_auth.py` and `backend/specter_arena/specter_routes.py`; new `backend/tests/test_proxy_auth_body_cap.py` (a 413 body-cap guard for `@signed`, 46 insertions and 6 deletions) |
| ``_specter_fp14_scratch_work-ledger` (a scratch clone in the owner\'s Crew workspace)` | new `backend/tests/test_store_release_hardening.py` (173 lines, 5 store hardening tests) |

Details: section "Part B, 6" below.

### Hall of Legends status: **location unconfirmed**

Searched: every remote branch of the fresh clone and of the owner's second local clone (37 refs, no stashes), all PRs and issues (`gh`), the program files under `specter-program/`, and Eric's `~/Downloads`. Result: **no Hall of Legends code, branch, PR, tracker entry, schema, route or contract exists in the repo.** The only artifacts are Eric's visual kit (`~/Downloads/hall-of-legends-visual-kit.zip`, copy at `specter-program/assets/hall-of-legends-visual-kit.zip`, 41 files: 18 medallion ids x locked/unlocked SVG, `preview.png`, `HallVisuals.tsx`, `hall-visuals.css`, `manifest.json`) and a loose copy of `HallVisuals.tsx`. If the work lives in another chat or on another machine it is not visible to this planner. Shared files a Hall of Legends change would also edit, and the proposed ownership rule, are in `design/detailed-design.md`, "Coordination".

## 1. Contradictions with the intake and the roadmap (read these first)

| # | Intake or roadmap says | The code says | Evidence |
|---|---|---|---|
| C1 | FP-38 should read "the Crew 0.13.1 source" | The installed Crew is **0.15.0**. 0.13.1 source is not on this machine. All host findings were read from 0.15.0 and are not verified for 0.13.1 | `crew-host-constraints.md` 0 |
| C2 | T01: "Escape closes [the inspector] with focus return" is existing target | **Escape only deselects.** The panel stays open showing the empty text; focus does return. The inspector is also **open by default on desktop with nothing selected** | `ArenaInspector.tsx:55-59`; `ArenaLive.tsx:70,190`; test `ArenaInspector.test.tsx:184-201` pins today's behaviour |
| C3 | T01: "Collapse the left Bot rail to portraits" | The collapsed rail is a thin label button; **no portrait tray exists** | `ArenaRail.tsx:74-76` |
| C4 | T01: map fills the host viewport | The viewport is `aspect-ratio:1672/941; max-height:78vh` of the *browser* window; there is no flex/min-height chain from the host | `arena.css:204-214` |
| C5 | Feature intent: "+N XP above the receiving Specter" can be resolved through the cue | A cue carries `workId` (a task id) only, and `SceneEnemy` has no `bindingId`; `engagedBy` is **empty for every credited task**. The join needs `TaskItemV1.bindingId` | `PresentationCueLayer.tsx:9-15`; `sceneModel.ts:122-132` |
| C6 | T02: "no historical flood" | Existing rule already holds for Live (first model, hidden tab, 30 s gap, clock back). **Short-turn tasks (3 XP) are excluded from the closed stream and from defeated enemies, so they never make a cue at all** and raise XP unseen | `celebrations.ts:19`; `useArenaWork.ts:50`; `sceneModel.ts:113`; `xp_policy.py:88-89` |
| C7 | T02: level-up from a known level to a known newer level | **No level-up detection exists.** Level is computed only in the backend (`level_for`), shipped per XP summary; the UI never holds the floor table | `xp_policy.py:71-80`; `grep` over `ui/src` |
| C8 | `SOURCE_MAP.md`: a stale `xp-policy` implication of manual acceptance is not restored | Steering is stale: `.kiro/steering/product.md:7,14-15` still says "human-accepted"; code, migration 0010, README and `app.json` say **automatic credit** (`xp-policy-3`) | `store/tasks.py:230-262`; `README.md:5` |
| C9 | T04: "Milestone-triggered casts" are a trigger path | **Dead path in production**: `nextMilestoneRises` needs `progress.kind==='milestones'` but `sceneModel.ts:163` always emits `unknown` | `celebrations.ts:41`; `sceneModel.ts:29,163` |
| C10 | T04: "rotation persistence per binding" | The planner is a `useRef`, reset when motion is disabled, hidden, paused or the collector is paused; new Specters start at a **seeded random step** (can start on cast/ultimate) | `useArenaExchanges.ts:17,25-31`; `exchangePlanner.ts:158-169` |
| C11 | SOURCE_MAP: recap passes present-day XP to "some consumers" | Confirmed: the rail and the inspector in recap receive today's `xp` map (the rail still shows `loading`; the inspector's diagnostic summary uses today's) | `ArenaRecapView.tsx:80,185,204`; `ArenaRail.tsx:65` |
| C12 | Roadmap T06: Three.js can be added | **The JS bundle has 1,232 characters of headroom** under its 380,000-character test cap; `ui/dist` must contain exactly `index.mjs`; and the host refuses `.glb`. Three measures about 560 to 620 K characters minified | `build-output.test.ts:9,38-40`; `routes_static.py:436-437`; `crew-host-constraints.md` 4.3 |
| C13 | Roadmap T16-T19: `ASSET_REQUIREMENTS.md` is an input | **The file does not exist** anywhere in the workspace. Replaced by `research/asset-contracts.md` | `research/asset-inventory.md` |
| C14 | Roadmap T10: "approved detailed tree reference" | **Not in the repo or in the program assets directory** | `research/asset-inventory.md` |
| C15 | Intake: "T00 ... uncommitted scratch clones ... `c2104db`" | Confirmed. Both at `c2104db`. Also confirmed `main` is `b37753c2` | git |
| C16 | `ArenaRecapView` XP "this period" | The recap KPI "XP credited" is the sum of `xpCredited` of tasks that overlap the window, not XP earned in the window | `ArenaRecapView.tsx:121` |
| C17 | `heroCombat.ts` header | Says timings come "from the Figma Make export"; a pre-existing provenance note, harmless | `heroCombat.ts:11` |
| C18 | Docs claim 13 required CI checks | `ci.yml` defines 15 jobs; 13 are required, `build-node22` and `release-branch` are not | `ci.yml:15,219,236`; `docs/development/adapters.md:17` |

---

## Part A. Arena behaviour (Live, recap, selection, XP, cues, rotation, shell)


Repo: `burlabs/specter-arena`, checkout the repository checkout, `git rev-parse HEAD` = `b37753c2822e85ccba9729c959258107c71dff5b` (matches the prompt). All paths below are relative to that checkout. Read-only; nothing edited under `repo/`.
Source of requirements: `specter-program/prompts/threejs-roadmap/` (T00, T01, T02, T04, SOURCE_MAP.md). Status: COMPLETE (sections 1-8 + appendix).

---

### 1. Arena modes: Live / Today / Yesterday / This week

#### 1.1 Mode switch

| Fact | Evidence |
|---|---|
| `ArenaView` holds `mode` state, default `'live'`, not persisted | `ui/src/arena/ArenaView.tsx:14` (doc comment `:9-11`) |
| `RecapModeBar` is always rendered above either body | `ArenaView.tsx:23` |
| `live` mounts `ArenaLive`; anything else mounts `ArenaRecapView kind={mode}` | `ArenaView.tsx:24` |
| Switching unmounts the other view, so Live's poll stops and returning to Live is a fresh baseline that celebrates nothing it did not watch | `ArenaView.tsx:9-11`; Live owns its poll via `useArenaWork()` at `ArenaLive.tsx:66` |
| Labels: Live, Today, Yesterday, This week; `ArenaMode = 'live' \| RecapKind` | `ui/src/arena/recapCopy.ts:5-10` |
| Bar is a button group with `aria-pressed`; recap buttons disabled when `unsupported` | `ui/src/arena/RecapModeBar.tsx:16-22` |
| Backend 404 on recap -> `onUnsupported` -> `unsupported=true`, mode forced back to live, bar shows `RECAP.unsupported` status | `ArenaView.tsx:17-20`; `ArenaRecapView.tsx:54-56`; `RecapModeBar.tsx:23-27` |

#### 1.2 Period math (`recapPeriods.ts`)

| Kind | fromMs / toMs | Evidence |
|---|---|---|
| today | local midnight to `nowMs` | `recapPeriods.ts:90` |
| yesterday | previous local midnight to today's local midnight | `recapPeriods.ts:91` |
| week | local Monday 00:00 to `nowMs` (on a Monday it equals Today) | `recapPeriods.ts:92`, `mondayOf` `:76-80`, `isMondayToday` `:95` |
| never empty: `toMs >= fromMs+1` | `recapPeriods.ts:89` |
| calendar-date based, DST-safe (`midnightOf`) | `recapPeriods.ts:55-70`; "never n*86_400_000" `:72` |

`nowMs` is `Date.now()` at fetch time (`useRecap.ts:27`), in the browser's local zone (`useRecap.ts:16`).

#### 1.3 Fetch (`useRecap.ts`)

* One `GET recap.v1` via `api.getJson(recapPath(from,to))`, parsed by `parseRecap` (`useRecap.ts:28-31`). Fires on mount, on `kind` change, on `refresh` (`:38`). **Never polls**, so a recap is a fixed record (`:15-18`). Any failure fails the whole read, no partial recap (`:17`).
* State is `loading | ready | failed` (`useRecap.ts:10-13`); stale-kind state is masked as loading (`:41`).
* Path: `RECAP_PATH = appApiPath('/recap')` = `/apps/specter-arena/api/recap`, query `fromMs`,`toMs` plain integers (`ui/src/host/paths.ts:65-67`, `ui/src/host/paths.test.ts:80-82`).

#### 1.4 Backend recap route

| Layer | Evidence |
|---|---|
| Route `GET /api/recap` -> `get_recap` (signed) passes `fromMs`,`toMs` query strings | `backend/specter_arena/work_routes.py:123-126`, registered `:165` |
| Service `recap()`: parses both as ints (`_period_ms` `work/service.py:134`), `end <= start` or span `> PERIOD_MAX_MS` (8 days, `service.py:44`) -> `WorkError("bad_period", 400)`; `end` clamped to store clock (`service.py:315-326`) | `backend/specter_arena/work/service.py:315-326` |
| Store `recap_tasks`: tasks overlapping the period, `RECAP_TASK_CAP = 1000`, `ORDER BY t.started_ms, t.task_id` | `backend/specter_arena/store/recap.py:17,43-44,40-42` |
| Overlap rule: `started_ms < :to AND (ended_ms IS NULL OR ended_ms > :from OR started_ms >= :from)` | `store/recap.py:35-38` |
| Coverage spans: states `covered`/`not-collected`; reasons `collecting, paused, collector-gap, no-collector, before-first-run, purged` | `store/recap.py:19-26`; mirrored in `ui/src/contracts/types.ts:534-535` |
| Wire body `recap.v1`: `contractVersion, asOfMs, fromMs, toMs, tasks[], taskCap, truncated, omittedCount, coverage{firstRunMs,purgeHorizonMs,spans[]}` | `backend/specter_arena/work/recap_wire.py:15-33`; TS type `ui/src/contracts/types.ts:556-566` |
| Each recap task is a full `task-item.v1` (has `bindingId`, `xpCredited`, `state`) via `task_item_wire` | `recap_wire.py:21`; `types.ts:515-532` |

The recap response carries **no per-bot XP, no level and no ledger**. Only `TaskItemV1.xpCredited` per task.

#### 1.5 What recap does with XP (confirms SOURCE_MAP.md; with nuance)

* Frame inputs hardcode `xp: []` and `xpStatus: 'loading'`: `ui/src/arena/recapFrames.ts:106-107`. So every `SceneSpecter` in recap goes through the no-summary branch of `buildSceneModel`: `xpTotal: 0`, `level: 1`, `xpReading: inputs.xpStatus` = `'loading'` (`ui/src/arena/sceneModel.ts:148-150`). Consumers must not show those numbers when `xpReading !== 'ready'` (`sceneModel.ts:43`).
* **Nuance / risk SOURCE_MAP only hints at:** `RecapBody` still receives and uses the *present-day* `xp` prop. It destructures `xp` at `ArenaRecapView.tsx:80` and passes it to `ArenaRail` (`:185`) and `ArenaInspector` (`:204`). Those two surfaces therefore show *today's* lifetime XP/level while the scene model for the same frame says `loading`. `ArenaRecapView` never passes `xpStatus` to the frame (it is hardcoded in `recapFrames.ts:107`), and `xpStatus` is not even destructured from props there (`:80`).
* The recap does compute its own XP summary KPI from tasks: `xpTotal = sum(task.xpCredited ?? 0)` (`ArenaRecapView.tsx:121`) displayed as `RECAP.xpCredited` (`:154-157`). That is XP *credited to tasks that overlap the window*, not lifetime XP and not "XP earned within the window" (a task overlapping from yesterday counts whole).
* Task display state in a frame: tasks not yet ended are forced to `state:'open'`, `xpCredited:null`, `attemptState:'working'` (`recapFrames.ts:40-55`); an ended-in-period task is shown as the recorded task (with `startedAtMs`/`endedAtMs`/`closedAtMs` overwritten to visible window times) (`recapFrames.ts:57-64`). Defeat requires `item.endsInPeriod && eventMs >= item.visibleToMs` (`:89`).
* Rosters are rewritten per frame: `condition` is synthetic (`reasonCode:'recorded'`, `state` working/settled/unknown), `coverage` covered/unknown, `workers` from open counts (`recapFrames.ts:66-77`). So recap condition is **not** Crew's live condition.
* Therefore: historical lifetime level is **unavailable in the recap projection**; T24's claim is correct. (T04/T24 rule: do not authorize past abilities from today's `xp` prop; the only place today's `xp` leaks into recap UI is the rail and inspector above.)

#### 1.6 Recap body composition (for T01)

Recap body (`ArenaRecapView.tsx:129-217`) renders, in order: header (h2, badges, from/to times, 4 conditional help paragraphs) `:131-146`; stats `<dl>` of 5 KPIs `:147-171`; `RecapControls` `:172`; empty-state status `:173`; `RecapScrubBar` `:174`; legend `<p>` `:175`; recap clock + captions `:176-180`; live region `:181-183`; layout (rail, `BattlefieldScene`, inspector) `:184-211`; overflow notice `:212`; `ArenaListView` `:213`; live region `:214-216`. Details in section 6.

Player: `useRecapPlayer` (`ArenaRecapView.tsx:94`), cues come from `crossings()` (`:87-93`), reduced-motion via `useMotionAllowed()` (`:82`, `animate = allowed && player.playing` `:97`). See section 4.

---

### 2. Selection model, zoom/pan, keyboard entity controls, minimap

#### 2.1 Selection

| Fact | Evidence |
|---|---|
| Selection type is a union of exactly two kinds: `{kind:'specter', bindingId}` or `{kind:'work', workId}` (workId = task id) | `ui/src/arena/selection.ts:1` |
| `selectionId`, `isSelected(selection, kind, id)` helpers | `selection.ts:3-6` |
| One `selection` state per mode view (Live and Recap each hold their own; switching mode drops it) | Live `ArenaLive.tsx:68`; Recap `ArenaRecapView.tsx:106` |
| Selecting also forces the inspector open (`select` = setSelection + setInspectorOpen(true)) because "a hidden one cannot take focus" | `ArenaLive.tsx:71-75`; recap copy `ArenaRecapView.tsx:109-112` |
| Three entry points call `select`: map token click (`BattlefieldScene.tsx:456,473`), rail row click (`ArenaRail.tsx:52`), list view row (`ArenaLive.tsx:193`, `ArenaListView`); `ArenaInspector.onSelect` also (Specter inspector linking to its tasks: `ArenaInspector.tsx:94`) | as cited |
| Both panes start open except on a phone-width window: `startsOpen()` = `matchMedia('(max-width: 600px)')` negated; missing `matchMedia` means open | `ArenaLive.tsx:48-50`; used `:69-70`, `ArenaRecapView.tsx:107-108` |
| Rail and inspector expand/collapse are independent boolean states with toggle buttons (`aria-expanded`, `aria-controls`) | rail `ArenaRail.tsx:74-77`, inspector `ArenaInspector.tsx:102-105`; layout class toggles `ArenaLive.tsx:175` |
| Selected entity that disappears: specter -> "gone" panel with Close (`ArenaInspector.tsx:72-81`); work -> `TaskInspector` with `known` task (`:64-67`); live `selectedTask`/`selectedTitle` fallback "not on the field" (`ArenaLive.tsx:116-125`) | as cited |
| Screen-reader announcement of selection via visually-hidden `role=status aria-live=polite` | `ArenaLive.tsx:118-125,202-204`; recap `ArenaRecapView.tsx:117,214-216` |

#### 2.2 Inspector open/close, Escape, focus return (contradicts T01's wording)

* **Escape handler lives only on the inspector `<aside>`** (`onKeyDown` on `ArenaInspector.tsx:101`, handler `:55-59`). Pressing Escape with focus on the map, rail or list does nothing. `grep -rn Escape ui/src` (non-test) shows only ObservatoryPage search box `ObservatoryPage.tsx:254`, `lifecycle/ConfirmPanel.tsx:30` and this one.
* **Escape clears the selection, it does not collapse the panel.** `onClose={() => setSelection(null)}` at `ArenaLive.tsx:190` and `ArenaRecapView.tsx:209`. `inspectorOpen` is untouched, so the panel stays open showing the empty text `ARENA.selectionEmpty` (`ArenaInspector.tsx:62-63`). The only thing that hides the panel is the toggle button (`:102-105`, `:105 hidden={!open}`).
* **Initial state:** inspector is open on desktop even with nothing selected (`ArenaLive.tsx:70`, `startsOpen`). T01 wants it closed until selection; that is a change, not existing behaviour.
* **Focus:** on selection change the heading is focused (`ArenaInspector.tsx:52`, `headingRef`); first open records `document.activeElement` as `opener` (`:47-51`); when selection becomes `null` and the opener is still connected, it is re-focused (`:41-46`). Effect deps are `[key]` only (`:53`). Focus return therefore works for Escape and for the inspector's Close buttons (`INSPECTOR.close`), not for toggling the panel with its button.
* Opener caveat: the recorded opener is `document.activeElement` at first selection. If a token is re-rendered/unmounted (e.g. enemy gone) `isConnected` is false and focus is not returned (`:42`).
* **Contradiction with T01** ("Open the right inspector only after selection; Escape closes it with focus return"): today Escape *deselects and returns focus* but leaves the inspector open and empty. Not a defect of the baseline, but T01 must change `inspectorOpen` initial state and wire `onClose` to also close the panel (or derive `open` from `selection !== null`).

#### 2.3 Rail (left Bot rail)

* Always lists every drawn Specter once (heroed), then a "No Specter yet (N)" section for heroless bots with an Assign button only when `onAssign` given and the bot is in `unassigned` (or `unassigned` undefined) (`ArenaRail.tsx:39-42,79-105`).
* Each row = portrait, display name, specter name, `ConditionBadge`, `SpecterProgression compact` (XP/level; `unavailable={xpReading}` when not ready `:65`), linked-attempt count (`ArenaRail.tsx:61-67`).
* Collapsing the rail uses `CollapsedLabel` (`ArenaRail.tsx:75`). It is **not** a portrait tray today; collapsed means a thin label button.
* In recap the rail still receives present-day `xp` (`ArenaRecapView.tsx:185`), while `specter.xpReading` is `'loading'` there (so `SpecterProgression` is told `unavailable='loading'`: `ArenaRail.tsx:65`). So the rail *does* respect the loading flag in recap; only the inspector (`SpecterInspector` gets `summary={xp.get(...)}` at `ArenaInspector.tsx:88`) needs checking, see section 7.

#### 2.4 Zoom and pan (`BattlefieldScene.tsx`, `geometry.ts`)

| Behaviour | Evidence |
|---|---|
| `zoom` state starts at `MIN_ZOOM` (1); `pan` state `{0,0}` | `BattlefieldScene.tsx:250-251` |
| `MIN_ZOOM = 1`, `MAX_ZOOM = 2.5`, `ZOOM_STEP = 0.25`; `zoomBy` rounds to 2 decimals and clamps | `geometry.ts:16-17`; `BattlefieldScene.tsx:39,328` |
| Transform: `createSceneTransform(viewportSize, intrinsic, zoom, pan)`; `fitScale = min(vw/iw, vh/ih)` (contain-fit); `scale = fitScale*zoom`; centred `offset`; `pan` clamped to `±(displayed - viewport)/2` so the map never leaves the viewport; throws on non-finite/<=0 dims | `geometry.ts:22-37` |
| Intrinsic size = loaded art size when `mapArt.status==='ready'`, else `ARENA_INTRINSIC` (1672x941) | `BattlefieldScene.tsx:255-256`; constants `mapLayout.ts` (see 5.x) |
| Viewport size measured by `useElementSize(viewportRef)` | `BattlefieldScene.tsx:249`; `useElementSize.ts` |
| Pan is pointer-drag only on the viewport background (ignored if the down target is inside `[data-scene-node]`); no `setPointerCapture`; drag ends on up/cancel/leave | `BattlefieldScene.tsx:315-326,420-427` |
| **No wheel/trackpad zoom, no pinch, no keyboard zoom/pan shortcuts**: grep of `wheel`/`onWheel` finds none in the scene (verify command in appendix) | `BattlefieldScene.tsx:398-427` (only the props listed) |
| HUD toolbar: Fit (zoom=1,pan=0), Reset (pan only), Zoom out, zoom readout `<output aria-live=polite>`, Zoom in, Pause/Resume | `BattlefieldScene.tsx:400-415` |
| Stage is positioned absolutely at `offset+pan`, sized `displayed`; CSS vars `--sa-minion-base`, `--sa-hero-size` derive from displayed size | `BattlefieldScene.tsx:389-396,429` |
| Entity placement is normalized 0..1 of the stage; style `left/top: x*100%` | `BattlefieldScene.tsx:123,176` |
| `view = visibleNormalizedRect(transform)` feeds the minimap | `BattlefieldScene.tsx:283`; `geometry.ts:54-62` |
| Zoom/pan are component-local React state; they reset when `BattlefieldScene` unmounts (mode switch) and are *not* in the selection state | `BattlefieldScene.tsx:250-252` |
| Selecting an entity does **not** pan/zoom to it | `onSelect` only calls up (`:456,473`) |

`useArenaStyle` (`ui/src/arena/useArenaStyle.ts:6-16`) injects one `<style data-specter-arena-scene>` into `document.head` containing `arena.css` + `recap.css`; it is called once from `ObservatoryPage.tsx:61`. Camera/zoom logic is *not* in it (that name is misleading for the roadmap).

#### 2.5 Keyboard entity controls

* One roving-tabindex list over `[...specters, ...enemies]` in model order (`BattlefieldScene.tsx:285`). Active token `tabIndex=0`, others `-1` (`:136,189`); `activeId` falls back to `order[0]` if the stored id left the scene (`:286-287`).
* Keys on the viewport group `onKeyDown`: ArrowRight/ArrowDown next, ArrowLeft/ArrowUp previous, Home, End; clamps (no wrap); `preventDefault`; focuses the token via the `tokens` ref map (`:294-313`). Enter/Space select via native `<button>` `onClick` (`:137,190`).
* Not present: type-ahead, spatial arrow navigation, Escape-to-map, `Tab` skipping. A very large enemy list (up to 80 + specters) is one tab stop.
* Token accessible names: Specter = display name, optional `×N attempts`, condition label, `Level N` only when `xpReading==='ready'`, linked attempts (`BattlefieldScene.tsx:83-92`). Enemy = title, state, progress, `+N XP` if defeated and credited, `task`/`encounter` (`:94-100`).
* Tokens are `aria-pressed` toggle buttons (`:134,188`).

#### 2.6 Minimap (`ArenaMinimap.tsx`)

* Toggle button with `aria-expanded`/`aria-controls`; panel `hidden={!open}`; `minimapOpen` state default true (`BattlefieldScene.tsx:252`, `ArenaMinimap.tsx:31-34`).
* Renders `role="img"` frame (label `ARENA.minimapLabel`), path polylines from `ARENA_LAYOUT.paths`, three structures (alliedBase, farBase, clearings[2]), one dot per placed enemy and per placed specter, and a rectangle for the visible view (`ArenaMinimap.tsx:35-55`). It is **non-interactive**: no click/drag-to-pan, no keyboard.
* Dots carry no identity or selected state (`:46-51`), so selection is not shown on the minimap.

---

### 3. Task credit, XP policy, XP reading states, levels

#### 3.1 `xp-policy-3` (backend)

| Fact | Evidence |
|---|---|
| `TASK_POLICY_VERSION = "xp-policy-3"` (FP-34): a task the backend closed as credited earns its own bot XP once | `backend/specter_arena/store/xp_policy.py:20-27` |
| Constants: `TASK_BASE_XP=10`, `TASK_STEP_MS=120_000`, `TASK_CAP_XP=30`, `SHORT_TURN_BELOW_MS=60_000`, `SHORT_TURN_XP=3` | `xp_policy.py:28-32` |
| Award = `min(30, 10 + run_ms // 120000)`; a `bot-turn` shorter than 60 s earns flat 3 | `xp_policy.py:83-90` (`task_bounty`) |
| Hourly short-turn cap: 6 per bot per rolling hour (max 18 XP/bot-hour); a short turn over the cap gets **no task row at all**; a short ended turn becomes a task only if it ended within `SHORT_TURN_RECENT_MS` (2 h) | `xp_policy.py:33-41`; trigger `migrations/0012_every_turn_xp.sql:71-82`; `_over_short_cap` `store/tasks.py:325-` and call `:345-` area (`sweep_tasks` loop skips them: `tasks.py:~300-306`) |
| SQL triggers enforce the same amount/version/once rules: `task_xp_entry_policy` (`xp-policy-3` only for new rows, `0012:57-59`), `task_xp_entry_amount` (`0012:61-69`), immutable and keep (append-only) (`0012:84-89`) | as cited |
| Older awards keep `xp-policy-2` and the legacy `xp-policy-1` ledger (`xp_entry`, `POLICY_VERSION="xp-policy-1"` `xp_policy.py:9`) remains | `xp_policy.py:8-9,26` |
| Level table: `LEVEL_TABLE_VERSION = "levels-1"`, `LEVEL_FLOORS = (0,100,250,450,700,1000,1400,1900,2500,3200)`; level n starts at `LEVEL_FLOORS[n-1]`; level 10 is last | `xp_policy.py:46-48` |
| So **L2 = 100 XP, L5 = 700 XP, L10 = 3200 XP** | `xp_policy.py:48` |
| `level_for(total_xp) -> (level, floor, next_level_xp|None)` | `xp_policy.py:71-80` |

Rough scale (derived from the constants, not stated in code): at max award 30 XP per task, L5 needs 24 credited tasks and L10 needs 107; at the 3-XP short-turn rate L5 needs 234 and L10 1067 short turns, bounded by 18 XP/bot-hour. Mention to T04 owners that "L10 Exalted" is a rare state in real installs.

#### 3.2 How a task reaches `credited`

1. Tasks are written by `sweep_tasks` from the `attempt` projection: after an applied ingest batch, on a heartbeat, and at boot; **does nothing while the collector is paused** (`backend/specter_arena/store/tasks.py:285-299`, `_collector_paused` `:264`).
2. `_apply` -> for a running attempt opens/reopens a task (`tasks.py:345-350`); for an ended attempt `_close_out` runs unless the task is already `credited` (`:351-357`).
3. `close_reason_for(kind, end_signal, waiting, broken)`: `unknown-terminal` if the end signal is not a known terminal for the kind or the waiting flag is unknown; `coverage-gap` if the run overlapped a collection gap; `waiting-at-end` if an approval/question was pending at the end; else `clean-end` (`tasks.py:160-168`; `KNOWN_TERMINALS` `:43-46`).
4. Only `clean-end` credits: inserts one `task_xp_entry` (`entry_id_for(task_id)`, amount `task_bounty(kind, ended - started)`, policy `xp-policy-3`) then sets `state='credited'` (`tasks.py:230-262`). Other reasons set `not-credited`. A DB trigger `task_credit` refuses `credited` without an award (`0012:41-45`).
5. `reclose_waiting_at_end` can later credit a `waiting-at-end` task once the answer is read (`tasks.py:384-413`). A `credited` task is final; `not-credited` can be reopened if the attempt runs again (`tasks.py:198-211`).
6. Task id is deterministic: `"tsk_" + sha256("task|"+attempt_id)[:24]` (`tasks.py:53-55`), award id `"txe_"+...` (`:58-59`). So a task id is stable across projection rebuilds and **one task = one attempt**.
7. This is automatic: no human click. README says so (`README.md:5`: "turns the work it observes into XP automatically ... no person accepts anything"). **Contradiction in the repo's own steering:** `.kiro/steering/product.md:7,14-15` still says "real, human-accepted outcomes drive progress" and "work items that the user accepts, XP derived from accepted work". Code, migration 0010 comment and README disagree with the steering file; the T prompts follow the code. Flag for the plan (do not restore manual acceptance).

#### 3.3 Wire / UI meaning of the identifiers

| Term | Meaning today | Evidence |
|---|---|---|
| `TaskItemV1.taskId` | `tsk_...` one automatically built task | `ui/src/contracts/types.ts:515-517`; `tasks.py:53` |
| `SceneEnemy.workId` | **is the task id** (name kept so drawing code did not change) | `ui/src/arena/sceneModel.ts:49-51,156`; confirmed `enemyOf` sets `workId: task.taskId` |
| `ArenaSelection {kind:'work', workId}` | task id as well | `selection.ts:1`; lookups `items.get(selection.workId)` `ArenaLive.tsx:116` |
| `PresentationCue.workId` | task id | `recapCues.ts:18` (`workId: item.task.taskId`), `useArenaScene.ts:63` |
| `workId` on legacy `WorkItemV1` / `XpEntryV1.workId` / `xp_entry.work_id` | a different, older concept (manual work items, `xp-policy-1`); **not** a task id | `types.ts:582`, `:613`; `backend/.../store/xp.py:94,231-233` |
| `TaskItemV1.bindingId` | the bot (Specter owner) the task credits; the task is awarded to its own bot | `types.ts:518`; `tasks.py:241-243`; trigger `0010_auto_tasks.sql:107-110` |
| `TaskItemV1.xpCredited` | the award amount (`task_xp_entry.amount`) or null | `types.ts:530`; `tasks.py:494` |
| `committedXp` on `SceneEnemy` | `task.state==='credited' ? task.xpCredited : null` | `sceneModel.ts:92,168` (`committedXpOf`) |
| `SceneEnemy.defeated` | `task.state==='credited'` | `sceneModel.ts:167` |
| `SceneEnemy.engagedBy` | bindingIds of bots with an open, `working` attempt on that open task. **Empty for every credited task** because only `onField` (open) tasks feed `engagedByTask` | `sceneModel.ts:111,122-132,170` |

So there is **no `bindingId` on `SceneEnemy`**. The recipient of a credited task is only recoverable via the `TaskItemV1` map (`items` in `ArenaLive.tsx:111`, `recap.tasks` in `ArenaRecapView.tsx:113`) or `timeline.tasks[i].task.bindingId` in recap.

#### 3.4 What reaches the scene (credit visibility rules that matter for T02)

* Live poll: open stream up to `STREAM_PAGES=8` pages x `PAGE_SIZE=25`; **plus one page (25) of `credited` and one of `not-credited`**, each excluding short turns (`shortTurns: 'exclude'` for closed streams) (`ui/src/arena/useArenaWork.ts:8-9,48-57`). Poll cadence `POLL_MS = 15_000` (`ui/src/observatory/usePolled.ts:3`, `useArenaWork.ts:67`).
* Defeated enemies in the scene: credited, **not** `isShortTurn` (`kind==='bot-turn' && endedAtMs!==null && runMs<60000`, `ui/src/tasks/model.ts:100`), closed within `DEFEATED_WINDOW_MS` = 24 h of `nowMs`, newest first, capped `DEFEATED_MAX = 12` (`sceneModel.ts:9-10,112-115`). Enemy cap `ENEMY_CAP = 80` (`sceneModel.ts:8,116-119`).
* **Gap that affects T02:** a short-turn task credits 3 XP (`xp_policy.py:88-89`) and raises the bot's total, but is excluded from the closed stream (`useArenaWork.ts:50`) and from `defeated` (`sceneModel.ts:113`), so **it never produces a defeat cue and no `committedXp` is ever shown for it**. Level can also rise from XP the scene never drew. A T02 "+N XP above the Specter" driven only from cues would under-report; one driven from the per-bot `xp` ledger delta would not.
* Also: only the latest 25 credited tasks are polled; a burst of more than 25 credits between 15 s polls (or a task whose `updatedAtMs` changed) can fall off the page. The cap logic dedups by `taskId`, keeping the newest `updatedAtMs` (`useArenaWork.ts:58-62`).

#### 3.5 XP reading states in the UI

| Layer | States and where they come from | Evidence |
|---|---|---|
| `useXp` | `XpState.status: 'loading'|'ready'|'failed'`; walks all pages of `xp-summaries.v3` (page 200, max 50 pages); any failing page fails the whole poll; `truncated` set if page cap hit | `ui/src/work/useXp.ts:10-60` |
| Per-bot view `xpViewOf` | `{loading}` / `{failed, failure}` / `{ready, summary|null}`; a bot missing after a **truncated** walk is `failed/unavailable`, never "0 XP" | `useXp.ts:28-29,63-70` |
| Arena prop | ObservatoryPage passes `xp={xp.byBinding}` and `xpStatus={xp.status}` only. **It does not pass `xp.truncated`**, so Arena treats a missing bot after a truncated walk as `ready` and level 1 / 0 XP | `ObservatoryPage.tsx:303-304`; `sceneModel.ts:148-150` |
| `XpReading = 'ready'|'loading'|'failed'` | Scene-level type; `SceneSpecter.xpReading` is `'ready'` whenever a summary exists, else `inputs.xpStatus ?? 'ready'`; `xpTotal`/`level` are placeholders (0 / 1) when not ready | `sceneModel.ts:26,43-44,148-150` |
| Rail | `SpecterProgression compact unavailable={xpReading==='ready'?undefined:xpReading}` | `ArenaRail.tsx:65` |
| `SpecterProgression` | `unavailable` -> words only ("loading"/"failed" copy); `summary===undefined` -> "Level 1, 0 XP" (a real zero); else level word, bar, `total / next XP` or `total XP` at top | `ui/src/specters/SpecterProgression.tsx:5-49` |
| `xpBarOf` | `levelSpan(summary)` from `totalXp - levelFloorXp` and `nextLevelXp - levelFloorXp`; top level => label `XP.topLevel`, 100 % | `ui/src/specters/xpBar.ts:17-27`; `ui/src/work/model.ts:56-61` |
| Arena stats | `ArenaStats`: Bots observed / Coverage unknown / Committed XP, the last shows `ARENA.xpLoading`/`xpUnavailable` unless ready | `ArenaStats.tsx:12-17`; fed `ArenaLive.tsx:173` (sum of all `summary.totalXp`) |
| Token label | `Level N` only when `xpReading==='ready'` | `BattlefieldScene.tsx:89` |
| Recap | hardcoded `xp: []`, `xpStatus: 'loading'` per frame (`recapFrames.ts:106-107`), but the rail/inspector props still carry today's `xp` map | see 1.5 |

#### 3.6 Where level is computed

* **Only on the backend.** `level_for` (`xp_policy.py:71-80`) is called by `_summary`/`_summary_v2` in `backend/specter_arena/store/xp.py:79-89,169-182` and shipped in each `xp-summary` as `level`, `levelFloorXp`, `nextLevelXp`, `levelTableVersion` (`ui/src/contracts/types.ts:435-449`).
* The UI never holds the floor table: `grep -rn "LEVEL_FLOORS\|levels-1" ui/src` finds only test data (`ui/src/work/testData.ts:11`) and backend. UI default for a bot with no summary is level 1 (`sceneModel.ts:149`).
* Totals sum both ledgers: `xp_entry` (legacy) + `task_xp_entry`; `accepted_work_count` legacy, `credited_task_count` new (`xp.py:187-200`).
* Consequence for T04: `SceneSpecter.level` and `xpReading` are the only level inputs the planner could be handed today (`sceneModel.ts:42-44`). If T04 hardcodes 1/2/5/10 gates it must use `level`, not recompute from XP, and must treat `xpReading!=='ready'` as "unknown, no new unlock decision".

#### 3.7 Level-up detection: none exists

`grep -rniE "level-?up|leveled|previousLevel"` over `ui/src` and `backend/specter_arena` finds no production code (only test and doc strings such as "level" in fixtures). Evidence that nothing compares previous vs next level: `useArenaScene.ts:34-78` keeps only the previous `SceneModel` and diffs enemies (`celebrations.ts:18-26` defeats, `:35-45` milestone rises); there is no per-binding `level`/`xpTotal` diff. The sole cross-poll memory in Live is `previous` ref `useArenaScene.ts:35`. A level-up detector would be new: compare `SceneSpecter.level` (+`xpReading==='ready'` on both sides) between consecutive snapshots in `useArenaScene`, applying the same first-load / hidden-tab / gap / clock-backwards re-baseline guard that `nextCelebrations` uses (`celebrations.ts:19`).

---

### 4. PresentationCueLayer, celebrations.ts, recapCues.ts

#### 4.1 What a cue carries today

`PresentationCue { id, workId, title, committedXp: number|null, durationMs }` (`ui/src/arena/PresentationCueLayer.tsx:9-15`). **No `bindingId` / recipient, no level, no kind.** `workId` is a task id (see 3.3).

| Producer | How `PresentationCue` is built | Evidence |
|---|---|---|
| Live | from the scene `SceneEnemy`: `id=${workId}@${receivedAtMs}`, `title=enemy.title`, `committedXp=enemy.committedXp`, `durationMs=CUE_DURATION_MS (1800)` | `ui/src/arena/useArenaScene.ts:61-64`, const `:7` |
| Recap | from `TimelineTask`: `id=${taskId}@${defeatAtMs}`, `workId=task.taskId`, `title=taskTitle(task)`, `committedXp=task.xpCredited` (**the full `TaskItemV1` is in hand here, with `bindingId`**) | `ui/src/arena/recapCues.ts:18` |

#### 4.2 Where and how it renders

* `PresentationCueLayer` is rendered inside `.sa-arena-viewport`, after the stage and plates: `BattlefieldScene.tsx:487`. It is **not inside the zoomed/panned `.sa-arena-stage`** (stage closes at `:480`, cue layer at `:487`), so it is in viewport/screen space, not map space.
* CSS: `.sa-cue-layer { position:absolute; inset:0; display:grid; align-content:start; justify-items:center; gap:8px; padding-top:16px; pointer-events:none }`, `.sa-cue` a padded bordered panel card; `aria-hidden="true"` (`arena.css:877-896`, `PresentationCueLayer.tsx:80`). So today it is a **top-centre stacked card** ("Task closed" eyebrow, "Task credited" title, `<title> · +N XP`): `PresentationCueLayer.tsx:60-72`, copy `CUE` at `ui/src/arena/copy.ts:106-109`.
* Animation `sa-arena-cue 1.8s` only under `.sa-is-animated` (`arena.css:913-915`); 24 decorative particles budget, split over at most 4 groups (`PresentationCueLayer.tsx:5-6,76-84`).
* Auto-dismiss: `createPresentationCueScheduler` one timer per cue id (a re-scheduled id replaces its timer = id-level dedup of timers), fired `onComplete(id)` after `durationMs` (`PresentationCueLayer.tsx:25-58`).
* The cue also marks the enemy as `celebrating` (`celebrating = Set(cues.map(c=>c.workId))`, `useArenaScene.ts:76`; `ArenaRecapView.tsx:104`), which drives the minion's `defeat` animation (`BattlefieldScene.tsx:194,467-468`).

#### 4.3 Dedup and first-load baseline rules (these must be kept per T02)

| Rule | Evidence |
|---|---|
| First model after mount: `previous` ref is null -> no cues (`before === null`) | `useArenaScene.ts:51-53`; `celebrations.ts:19` (`prev === null`) |
| Same poll re-render: `before.receivedAtMs === receivedAtMs` -> return | `useArenaScene.ts:53` |
| Tab hidden since previous poll -> nothing | `hiddenSincePrevious` ref `useArenaScene.ts:36,40-47,54-55`; `celebrations.ts:19` |
| Gap greater than `2 * POLL_MS` (30 s) -> nothing | `celebrations.ts:19`; `POLL_MS=15000` `usePolled.ts:3` |
| Scene clock moved backwards (`next.asOfMs < prev.asOfMs`) -> nothing | `celebrations.ts:19` |
| Only enemies that were live in the previous model and are `defeated` now | `celebrations.ts:20-22` |
| At most 3 celebrations per poll (`MAX_CELEBRATIONS_PER_POLL`), sorted by workId | `celebrations.ts:3,24-25` |
| Live-mode re-mount (leaving the tab or switching to recap) re-baselines: celebrates nothing not watched | `ArenaView.tsx:9-11` |
| Cue id = `${workId}@${receivedAtMs}`, so a task cannot re-cue on a later poll because it was already `defeated` in `prev` | `useArenaScene.ts:63`; `celebrations.ts:20` |
| No cue when `!animate` (reduced motion, hidden, user paused, collector paused); `cues` emptied when `animate` flips false | `useArenaScene.ts:60,68-73`; `ArenaLive.tsx:105` passes `motion.animate` |
| Recap: only defeats the playhead *walks* across; a step >= `MAX_CROSSING_MS` (1500) or <= 0 crosses nothing; scrub/restart/step/seek never celebrate | `recapCues.ts:7,14-15`; `useRecapPlayer.ts:13,34,64` |
| Recap with `!animate` clears cues | `ArenaRecapView.tsx:100-102` |
| Unknown credit: `committedXp === null` -> `<small>` shows the title only (no `+0`) | `PresentationCueLayer.tsx:70` |
| Zero credit is not special-cased: `committedXp=0` would render `+0 XP`. Backend never writes 0 (min award 3, `xp_policy.py:32,90`) | `PresentationCueLayer.tsx:70` |

#### 4.4 Reduced motion

* Hook-level: `useMotionAllowed()` = not `prefers-reduced-motion: reduce` AND page visible (`ui/src/specters/useMotionAllowed.ts:3-9,11-25`). `useArenaMotion` gates by `allowed && !paused` (`useArenaMotion.ts:15`).
* With `animate=false`: no cues are created (above); the defeated minion keeps its **static** label with the XP text on the token (`BattlefieldScene.tsx:214-221`, `enemyLabel` `:94-100`). So today reduced motion = no celebration at all, only a static `+N XP` on the defeated token (when it is in the 12-defeated window).
* CSS belt-and-braces: `@media (prefers-reduced-motion: reduce)` kills animations/transitions under `.sa-arena-scene *` (`arena.css:3770-3777`). Note this does not cover the cue layer if it were moved outside `.sa-arena-scene`.
* **T02 implication:** the prompt requires a "static update rather than floating motion" under reduced motion. Today there is no static cue path, only the token label. A recipient-anchored cue needs a static variant, which `useArenaScene` currently cannot emit (it returns before creating cues when `!animate`).

#### 4.5 Exact join for T02: cue -> task -> bindingId -> visible Specter

Not present today. Existing pieces:

1. `cue.workId` = taskId: `useArenaScene.ts:63` (live), `recapCues.ts:18` (recap).
2. Task by id: live `items = new Map(snapshot.items.map(i => [i.taskId, i]))` at `ArenaLive.tsx:111` (note: `items` holds only the polled page, not necessarily a credited task that scrolled off the page; but the cue is created from the same poll's scene, so the task is present at cue time). Recap: `timeline.tasks[i].task` (`recapCues.ts:16-18`) or `items` map at `ArenaRecapView.tsx:113`.
3. `TaskItemV1.bindingId` (`ui/src/contracts/types.ts:518`).
4. Visible Specter: a binding is visible only if it is drawn: `isDrawn(specter)` = `heroId !== null && specterName !== null` (`BattlefieldScene.tsx:81`), and has a position in `placement.specters` (`BattlefieldScene.tsx:282`, `placeScene(...)`; fallback `{x:.5,y:.5}` at `:449`). A bot with no Specter, or not on the roster (`recapFrames.ts:91` `unrostered`), has no on-map target.
5. Screen position: `normalizedToDisplay(point, transform)` (`geometry.ts:39-44`) gives viewport pixels for a normalized placement; the stage itself is positioned at `offset+pan` with `left/top` percentages (`BattlefieldScene.tsx:123,389-396`).

**The single natural join point**: `BattlefieldScene` already has `cues`, `placement.specters` (Map bindingId -> normalized point), `transform`, and renders `PresentationCueLayer` (`:487`). The minimal change is (a) add `bindingId: string | null` to `PresentationCue` and fill it at the two producers (`useArenaScene.ts:63` using the `items` task map, which is not passed to the hook today, only `scene` is: its signature is `useArenaScene(scene, receivedAtMs, animate)` at `:34`; and `recapCues.ts:18` where `item.task.bindingId` is in scope), and (b) in `BattlefieldScene` resolve `placement.specters.get(cue.bindingId)` and render the cue at that point (inside the stage so it follows pan/zoom, or in viewport space via `normalizedToDisplay` to keep a constant text size under zoom).
* `SceneEnemy` has no `bindingId` and `engagedBy` is empty for credited tasks (`sceneModel.ts:122-132`), so the cue cannot be resolved from the scene alone; `useArenaScene` needs the task list (or `SceneEnemy` needs `bindingId`). The T prompt forbids using `engagedBy` or nearest-Specter, which is consistent with this finding.
* When the recipient is not drawn: no on-map cue; the rail's `SpecterProgression` (`ArenaRail.tsx:65`) already updates from the `xp` map poll (cadence 15 s via `usePolled(load,'xp')` `useXp.ts:56`; separate poll from `arena-work`, so the XP total and the credited task can arrive in different polls: ordering is not guaranteed).
* Level-up accent: no existing `level` diff (3.7). Two polls feed it (`xp` and `arena-work`); the diff must be on the `xp` poll's `level` per binding with an `xpReading==='ready'` guard on both sides.
* Important for dedup: a cue is built at `receivedAtMs` of the work poll, not at the XP poll's time, so a cue-based "+N XP" and the rail's total can briefly disagree. T02 must not derive the displayed total from cues.

#### 4.6 Existing tests

`ui/src/arena/PresentationCueLayer.test.tsx`, `celebrations.test.ts`, `recapCues.test.ts`, `useRecapPlayer.test.tsx`, `hooks.test.tsx` (hooks incl. `useArenaScene`; confirm), `ArenaRecap.test.tsx`, `perfShape.test.tsx`, `parity.test.tsx` (see section 8 for what each covers).

---

### 5. Attack / Cast / Ultimate rotation (`exchangePlanner.ts` et al.)

#### 5.1 Constants

| Name | Value | Evidence |
|---|---|---|
| `MAX_CONCURRENT_EXCHANGES` | 8 (field-wide cap on exchanges that draw a hero effect layer; a recoil does not count) | `ui/src/arena/exchangePlanner.ts:7-8`, `layerCount` `:142` |
| `MAX_CONCURRENT_ULTIMATES` | 2 (counted inside the 8) | `:9-10`, `ultimatesPlaying` `:144` |
| `ROTATION` | `['attack','attack','cast','attack','attack','ultimate']` (~67 % attack, 17 % cast, 17 % ultimate) | `:11-12` |
| `FIRST_ULTIMATE_DELAY_MS` | `[8000, 18000]` (seeded per Specter, first ready after planner first sees it) | `:13-14`, applied `:166` |
| `ULTIMATE_COOLDOWN_MS` | `[15000, 25000]` seeded per Specter | `:15-16`, `:167,187` |
| `CADENCE_MIN_MS` / `MAX` | 2500 / 4000 between a pair's starts | `:20-21,119` |
| `TURN_GAP_MS` | 300 between heroes on the same enemy | `:22-23,298` |
| `ULTIMATE_WARM_LEAD_MS` / `LIMIT` | 6000 / 2 heroes at a time | `:17-19,194-204` |
| Ultimate assets | `MAX_HELD_HEROES=8`, `MAX_LOADING_HEROES=2`, `RETRY_AFTER_MS=60000`, `TOUCH_GRACE_MS=5000` | `ui/src/arena/ultimateAssets.ts:7-13` |
| Per-hero timing tables (11 heroes: reeve, vell, stitch, poly, rattle, ember, shard, tide, lume, moss, bur) | `HERO_COMBAT` (attack/cast), `ULTIMATE_TIMING` (5 phases), `ULTIMATE_NAMES` | `heroCombat.ts:12-24`; `ultimateTiming.ts:18-30`; `ultimateManifest.ts:22-34` |
| Note | `HERO_COMBAT` header says "from the Figma Make export" | `heroCombat.ts:11` |

#### 5.2 Who is eligible to attack (`pairsOf`)

`pairsOf(model)` (`exchangePlanner.ts:124-135`): for each `SceneSpecter` with `condition==='working'`, non-null `heroId` and a `combatTimingOf` row, one `Pair` per `engagedWorkIds` entry that is a live (not defeated) enemy. `Pair = {key, bindingId, heroId, workId, minionType}` (`:35-41`). **No level, no `xpReading`, no ability list in `Pair`, `PlannerInput` or `PlannerState`.** `SceneSpecter.level`/`xpReading` are available at the call site (`sceneModel.ts:42-44`) but dropped. That is the natural gate point for T04 (`pairsOf` lines 127-132, or a new field on `Pair`).

#### 5.3 Rotation state and persistence

* `Rotation {step, ultimateReadyAtMs, cooldownMs}` per bindingId in `PlannerState.rotation` (`:75-79,88`). New Specter: `step = seedOf(bindingId+':rot') % 6`, so a seeded *starting step* (any of attack/cast/ultimate), first Ultimate ready after 8-18 s (`newRotation` `:158-169`). **A freshly seen Specter can start on a `cast` or `ultimate` step regardless of level**; T04 must override this for L1.
* Kept across polls while the Specter has at least one pair; **dropped when it has none** (`reconcile` `:265-266`).
* Whole planner is a `useRef` in `useArenaExchanges` (`useArenaExchanges.ts:17`): not persisted to any storage. Reset to `initialPlanner()` whenever `enabled` flips false: reduced motion, hidden tab, user pause, collector paused (`useArenaExchanges.ts:25-31`, `enabled` arg from `ArenaLive.tsx:110`: `motion.animate && !collectorPaused`). After a pause the rotation restarts at the seeded step: so "rotation persistence per binding" is session-memory only and is re-seeded.
* Leaving the Live tab (switch to recap) unmounts the hook, so memory is lost.

#### 5.4 Every trigger path that starts a hero exchange

| # | Trigger | Where | Notes / level awareness |
|---|---|---|---|
| 1 | Scheduled cadence: `advance()` picks due pairs, applies enemy/hero busy + 8-layer cap, then `chooseKind` -> `build` | `exchangePlanner.ts:277-320` (kind chosen `:309-312`) | The main path. No level input. |
| 2 | `chooseKind` rotation step: attack/cast pass straight through; an `ultimate` step demotes to **attack** (cooldown not ready or 2-ultimate cap; step kept), to **cast** (hero has no `ultimateTimingOf` row or sheets `failed`; step advances), or to **cast** (sheets not `ready` yet; step kept); else Ultimate and sets cooldown | `:180-188` | Fallbacks are decided by asset state, not level. |
| 3 | `build()` internal fallback: `kind==='ultimate'` but no phases row -> played as `cast`; no `combatTimingOf` row -> `kind 'recoil'` (no hero) | `:207-239` (`:209-210,222`) | Second place an Ultimate silently becomes a Cast. |
| 4 | Milestone rise cast: `requestCast` forces a `cast` (or a `recoil` with no hero) by the first eligible working hero sorted by bindingId; skipped if an Ultimate is mid-hit on that enemy | `:335-349`; fed by `rises` from `useArenaScene` -> `useArenaExchanges.ts:46-50` | **Dead path in production today**: `nextMilestoneRises` needs `progress.kind==='milestones'` (`celebrations.ts:41`) but `sceneModel.ts:163` always emits `{kind:'unknown'}` and no non-test code builds `kind:'milestones'` (`grep` shows only the type, `sceneModel.ts:29`). Recap passes `NO_RISES` (`ArenaRecapView.tsx:39,98`). Keep in mind for T04: a "cast" can only come from rotation today. Still a code path to gate if ever revived. |
| 5 | Practice (Specters showcase): `usePracticeExchange.play(kind)` calls `build()` directly with the pressed kind; Ultimate only if `ultimateStatusOf(heroId)==='ready'`; disabled with reduced motion | `usePracticeExchange.ts:54-63`; buttons `ui/src/specters/SpectersView.tsx:181-187`; Attack/Cast/Ultimate names | Not level-aware and **should stay a preview of all abilities** (T03/T04 prompt: ability previews). Target is `practice-target`, no task, no XP. |
| 6 | Warm/preload: `ultimateWarmList` (Specters whose next step is Ultimate, ready within 6 s, max 2) -> `warmUltimate(heroId)` | `exchangePlanner.ts:194-204`; `useArenaExchanges.ts:37`; showcase warms on view `SpectersView.tsx:77-79` (retry at `RETRY_AFTER_MS`) | Not an exchange, but loads sheets. A level gate must also stop warming for ineligible heroes (else it loads 5 sheets x hero for nothing). Assets: `ultimateAssets.ts`. |
| 7 | Recap: same `useArenaExchanges(models.scene, animate, NO_RISES)` over **synthetic** frames (`rosterAt` sets `working` for any open task) | `ArenaRecapView.tsx:98`; `recapFrames.ts:66-77` | No `holdUntil` (no summoning in recap), `Date.now()` clock and seeded cadence, so recap combat is decorative and non-deterministic; `level` is `1`/`xpReading 'loading'` there (1.5), so a level-gated planner would play **only Attack** in recap unless T24 supplies historical level. |
| 8 | Summoning hold (`holdUntil`) | `useSummoning.ts:12,98`; `COMBAT_REST_MS = CADENCE_MIN_MS` `:24`; planner `exchangePlanner.ts:146-155,286-293` | Delays the start, not eligibility. |

#### 5.5 Rendering consumers (what an Exalted type would touch)

`ExchangeKind = 'attack'|'cast'|'ultimate'|'recoil'` (`exchangePlanner.ts:29`), `Power` (`:32`), `HeroView.kind` (`:354`) -> `BattlefieldScene.heroFx` animation (`BattlefieldScene.tsx:344-357`), `strikeShotsOf` (attack/cast projectiles, `StrikeLayer.tsx`) and `ultimateShotsOf` (`UltimateLayer.tsx`), `AnimatedMinion` hit `power` (`BattlefieldScene.tsx:194,203`), `AnimatedSpecter` animation names (`AnimatedSpecter.tsx`), `effectMap.ts`. Adding an `exalted` kind widens the unions at `exchangePlanner.ts:29,32,354` and the `snapshotOf` signature `:398-420`.

#### 5.6 Gap against the new unlock rule (T04, not FP-37)

Target: L1 Attack, L2 Cast, L5 Ultimate, L10 Exalted.

| Gap | Evidence |
|---|---|
| No level input anywhere in `Pair`/`PlannerInput`/`Rotation`; every Specter with a timing row gets Attack, Cast and Ultimate | `exchangePlanner.ts:35-41,75-79,91-99` |
| Seeded initial `step` can start on cast/ultimate for an L1 Specter | `:158-169` |
| ROTATION is a fixed 6-step sequence; with only Attack unlocked it must skip cast/ultimate steps, and the existing demotion rule (`Ultimate step -> attack`) keeps the step but a `cast` step has no demotion | `:12,180-188` |
| No `exalted` kind, no timing/assets; `HERO_COMBAT` and `ULTIMATE_TIMING` only know Attack/Cast/Ultimate | `heroCombat.ts:4-24`, `ultimateTiming.ts:4-30` |
| Level unknown cases: `xpReading 'loading'|'failed'` gives placeholder level 1 (`sceneModel.ts:149`); in recap always loading; after a **truncated** XP walk, Arena sees `ready`/level 1 for bots missing from the list (`ObservatoryPage.tsx:303-304` omits `truncated`; `useXp.ts:63-69` handles it only for BotDetail) | as cited |
| Two silent downgrades Ultimate->Cast exist already (`chooseKind :185-186`, `build :210`) and one Ultimate->Attack (`:184`); level gating must go through the same paths or Cast could appear for L1 | as cited |
| Warm path must be gated (`ultimateWarmList :194-204`, `useArenaExchanges.ts:37`) | as cited |
| Showcase (`SpectersView`) previews all three unconditionally | `SpectersView.tsx:181-187` |
| Seed/step state is lost on pause/hidden/reduced-motion (5.3), so unlock transitions (L1->L2 mid-session) would need explicit handling of existing `Rotation` entries | `useArenaExchanges.ts:25-31`, `reconcile :265-266` |
| Level thresholds the gate would sit on: L2 = 100 XP, L5 = 700, L10 = 3200 (`xp_policy.py:48`) | |

---

### 6. Header / prose / KPI / legend duplication that T01 targets

#### 6.1 Shared page header (above every section, including Arena)

`ObservatoryPage` renders one `<header className="sa-header">` for all four sections. It sits **outside** the section tabpanel (`ui/src/observatory/ObservatoryPage.tsx:196-237`), so it is on screen in Arena always. Only the early-return states (loading `:143-150`, whole-roster failure `:152-160`) replace it.

| # | Element | file:line | Data source | Class |
|---|---|---|---|---|
| H1 | `<h1>Specters of the Abyss` | `ObservatoryPage.tsx:201` | static | chrome (keep, compact) |
| H2 | "Updated <time>" + Refresh button | `:203-206` | `roster.fetchedAtMs` = `Date.now()` of the roster poll (`ui/src/observatory/useRoster.ts:59`) | chrome. Refresh calls the roster `refresh` only, not the arena-work or XP polls |
| H3 | Collector sentence + "Since <time>." (`<p class=sa-collector role=status>`) | `:209-217`; `collectorWords` `ui/src/observatory/copy.ts:62-65`, state words `:55-60` | `roster.collector` = `{state, reasonCode, sinceMs}` from backend `_collector_wire` (`backend/specter_arena/roster_view.py:122-133`); states starting/running/reconnecting/paused/stopped/unavailable | **CRITICAL when state is not running** (disconnected, paused, stopped, unavailable, auth/permission reason). Plain prose when running |
| H4 | Notes `<ul aria-label="Notes">`: roster notes (always includes `cron-turns-not-observable`, backend `STANDING_NOTE` `roster_view.py:16,141`), store-less bot count, roster truncation, "Selection won't be remembered" | `:218-224`; `noteWords` `copy.ts:68-76`; `truncationWords` `:78-79` | `roster.notes`, `roster.truncated`, `persistFailed` (watch list) | Standing cron note and `persistFailed`: non-critical. Roster truncation: **material**. Store-less count: informative |
| H5 | Stale roster banner `role=alert` "Showing data from <time>. <title>." + Retry | `:225-232`; `FAILURE_COPY` `copy.ts:110-116` | `useRoster` `state.failure` when a later poll fails and last data is kept (`useRoster.ts:72-75`); 403 -> expired `:29`, 503 -> store-not-ready/unavailable `:30` | **CRITICAL** (stale, permission, store failure) |
| H6 | `OperationalLegend` toggle "What the states mean" | `:78,233`; `ui/src/observatory/OperationalLegend.tsx:4-24`; `LEGEND` `copy.ts:102-` | static | non-critical; collapsed by default (`legendOpen=false`) but the toggle row is always there |
| H7 | Section tabs | `:236`; `SECTIONS` `:39-44` | static | chrome (keep) |

#### 6.2 Arena Live body in render order (`ui/src/arena/ArenaLive.tsx`)

| # | Element | file:line | Data source | Class |
|---|---|---|---|---|
| L0 | Mode bar Live/Today/Yesterday/This week | `ArenaView.tsx:23`; `RecapModeBar.tsx:13-30` | local state; `unsupported` after a recap 404 | chrome (keep) |
| L1 | `<h2>Arena</h2>` | `ArenaLive.tsx:130` | static | duplicate of the Arena tab |
| L2 | `ModeBadge` LIVE / FIXTURE | `:131`; `ModeBadge.tsx`; labels `copy.ts:90-94` | `useSourceMode()` `:65` | **keep** (small truthful source indicator; FIXTURE must stay obvious per AGENTS.md) |
| L3 | "As of <time>" | `:132-137` | `snapshot.asOfMs` (`useArenaWork.ts:52`) | freshness; could fold into a status chip |
| L4 | **Second collector sentence** (`collectorWords` again, no "Since") | `:139` | same `roster.collector` as H3 | **duplicate of H3**; critical when not running |
| L5 | `ARENA.attackLegend` long paragraph | `:140`; text `copy.ts:62` | static | non-critical prose |
| L6 | "Coverage: N bots have a collection gap, M unknown" | `:141`; `ARENA.coverage` `copy.ts:29-30` | `scene.coverage` from roster `coverage.state==='gap'`, and `'unknown'` or condition unknown (`sceneModel.ts:176-181`); backend `feed_coverage` (`backend/specter_arena/store/roster.py:58-80`: gap with reason; unknown with `heartbeat-stale` after 30 s `store/records.py:22`, `restart`; per-bot `no-slot-yet`, `feed-absent` in `_bot_coverage` after `:80`) | **CRITICAL summary** when either number > 0 |
| L7 | `PARTIAL_ROSTER` when `!complete` | `:142`; `ui/src/work/copy.ts` | `roster.complete = !truncated` (`useRoster.ts:51,58`) | **material** (truncated coverage) |
| L8 | Stale tasks banner `role=alert` + Retry | `:160-172` | `useArenaWork` failure with a retained snapshot (`useArenaWork.ts:66-74`); 404 unsupported, 403 forbidden, other unavailable, network offline, shape unexpected (`:29-32`) | **CRITICAL** (stale, permission) |
| L9 | Full-state failure: `EmptyState` (unsupported) or `ErrorState` with Retry | `:146-158`; `FAILURE_COPY` `:52-58` | same | **CRITICAL** |
| L10 | Loading line | `:147-148` | | transient |
| L11 | Empty roster state | `:157-158` | | informational |
| L12 | `ArenaStats`: Bots observed / Coverage unknown / Committed XP in a `<dl>` | `:173`; `ArenaStats.tsx:12-29` | `bots.length`; `scene.coverage.unknownBots`; sum of `totalXp` over the `xp` map (`ArenaLive.tsx:173`) | Bots observed and Committed XP: non-critical. **Coverage unknown duplicates L6 and is critical** |
| L13 | `BotsOnField` Panel + collapsed `<details>` | `:174`; `BotsOnField.tsx:17-49` | roster + specters | non-critical; duplicates the rail |
| L14 | Rail open by default on desktop (portrait, name, condition, XP bar, linked attempts; "No Specter yet" with Assign) | `:176`; `ArenaRail.tsx:38-108` | | useful, large |
| L15 | Scene: HUD toolbar (Fit, Reset, -, zoom, +, Pause), map, minimap (open by default) | `:177`; `BattlefieldScene.tsx:400-415,490`; `:252` | | chrome (keep) |
| L16 | Paused plate on the map, `role=status` | `BattlefieldScene.tsx:482-486`; `ArenaLive.tsx:106,177` | `collector.state==='paused'` | **CRITICAL, already on the map** |
| L17 | Map-art-missing plate | `BattlefieldScene.tsx:481` | asset fetch failed | informational |
| L18 | Inspector open by default on desktop, with empty-selection copy | `ArenaLive.tsx:178-191`; `ArenaInspector.tsx:62-63,101-108` | | see section 7 |
| L19 | `ArenaListView`, always expanded: `<h2>Everyone on the field</h2>`, another `ModeBadge`, filter chips, help paragraphs, two tables | `:193`; `ArenaListView.tsx:54-146`; copy `ARENA.listHeading/overflow/truncated/closedNote` `copy.ts:23-25` | tasks poll | the text twin of the map. Holds the **truncated (`:68`) and "not drawn" (`:67`) notices** (material) |
| L20 | Visually hidden selection live region | `ArenaLive.tsx:202-204` | | a11y (keep) |

Critical states and where they come from:

| Critical state | Backend origin | UI field | Shown today in |
|---|---|---|---|
| Disconnected / reconnecting / stopped / unavailable collector | supervisor status via `_collector_wire` (`roster_view.py:122-133`; `collector-not-started` when no status `:124-125`) | `RosterCollectorV1.state/reasonCode` (`ui/src/contracts/types.ts:75-79`) | H3, L4, L16 (paused) |
| Collection paused | collector state `paused`; backend also skips the task sweep while paused (`store/tasks.py:264,285-299`) | `collector.state==='paused'` -> `collectorPaused` (`ArenaLive.tsx:106`) | H3, L4, L16; stops summoning and exchanges (`:109-110`) |
| Permission failure (collector) | `CollectionStopped("auth-stopped"/"app-disabled"/"scope-lost-or-silent")` (`backend/specter_arena/collector/supervisor.py:511,535,571,757`) | `collector.reasonCode` -> `REASON_WORDS` (`copy.ts:15-17`) | H3, L4 |
| Permission failure (reads) | HTTP 403 | arena `'forbidden'` (`useArenaWork.ts:30`) -> L8/L9; roster 403 -> `expired` (`useRoster.ts:29`) -> H5 or full error (`ObservatoryPage.tsx:152-160`) | L8, L9, H5 |
| Stale data | (a) client: later poll failed, last data kept; (b) server: feed heartbeat older than 30 s -> per-bot `unknown/heartbeat-stale` (`store/roster.py:73-74`) | (a) `state.failure`; (b) `RosterItemV1.coverage` | (a) L8, H5; (b) L6/L12 counts, token marker (`BattlefieldScene.tsx:151`) |
| Truncated coverage | open stream hit `STREAM_PAGES=8` (`useArenaWork.ts:8,53`); roster over 10 pages (`useRoster.ts:8,51`); recap over 1000 tasks (`store/recap.py:16`) | `scene.overflow.truncated`, `roster.truncated`, `recap.truncated` | L19 (`ArenaListView.tsx:68`), H4 + L7, recap header (`ArenaRecapView.tsx:144`) |
| Unknown coverage / activity | roster `coverage.state==='unknown'`, or condition not working/settled/waiting | `SceneSpecter.condition==='unknown'`, `scene.coverage.unknownBots` | L6, L12, token marker (`BattlefieldScene.tsx:119-120,151`), `ConditionBadge` |
| Actionable failures | tasks read failures (Retry), Specters read failed (`ArenaRail.tsx:83-86`), XP read failed (`ARENA.xpUnavailable`) | | L9, rail, XP text |
| Waiting on you | roster `waiting` + `approval-pending`/`question-pending` (`sceneModel.ts:79-85`) | | token marker (`BattlefieldScene.tsx:152`), rail, inspector |

#### 6.3 Recap body (`ui/src/arena/ArenaRecapView.tsx`, `RecapBody`)

| # | Element | file:line | Class |
|---|---|---|---|
| R1 | `<h2>Arena: <period>`, `ModeBadge RECORDED` (+ `FIXTURE`), "<from> to <to>" | `:132-140` | badge repeated by `RecapControls` (`RecapControls.tsx:20`) and `ArenaListView` (`ArenaListView.tsx:58`) |
| R2 | "This week started today (Monday)" | `:141`; `recapCopy.ts:40` | non-critical |
| R3 | "Heroes shown as they are today. Every task the app observed, short bot turns included." | `:142`; `recapCopy.ts:38-39` | honesty caveat, keep reachable |
| R4 | `attackLegend` again | `:143` | duplicate of L5 |
| R5 | "First N tasks of M" | `:144` | **material** (truncated) |
| R6 | "N tasks of bots not on the roster counted, not drawn" | `:145` | informational |
| R7 | Five-KPI `<dl>` (Tasks seen, XP credited in this period, Collected, Not collected, Recap length) | `:147-171` | non-critical; Not collected is coverage info |
| R8 | `RecapControls`: Play/Pause, Restart, Previous, Next, speeds 0.5/1/2/4, Exit to live | `:172`; `RecapControls.tsx:19-45`; `useRecapPlayer.ts:3` | **keep visible** |
| R9 | Empty-state status | `:173,41-47` | informational |
| R10 | `RecapScrubBar` | `:174` | **keep visible** (gap marks) |
| R11 | `RECAP.legend` | `:175`; `recapCopy.ts:66` | non-critical; move to disclosure |
| R12 | Recorded clock, "Skipped N min", not-collected caption | `:176-180`; `recapCopy.ts:12-18` | **keep visible** |
| R13 | Two hidden live regions | `:181-183,214-216` | a11y |
| R14 | Rail, scene, inspector (same components) | `:184-211` | |
| R15 | "+N more not drawn" | `:212` | material |
| R16 | `ArenaListView` | `:213` | as L19 |
| R17 | Loading/failed header with Exit | `:60-76` | failure = critical |
| R18 | `collectorPaused={false}` hard-coded, so no paused plate in recap; gaps show via clock caption and scrub hatching | `:195` | by design |

In recap the rail and inspector still receive present-day `collector` and `xp` (`:80,185,198-204`); see 1.5.

#### 6.4 Arena layout CSS

| Rule | file:line | Effect |
|---|---|---|
| `.specter-arena-root` | `ui/src/observatory/observatory.css:1-22` | variables, `box-sizing`, `min-width:320px`, `padding:20px`, background, font. **No height, min-height, overflow or display.** Page is as tall as its content and the Crew host scrolls. Padding 12px at max-width 900 (`:646-655`) |
| `.sa-page` | `observatory.css:117-122` | grid, gap 16, `max-width:1180px`, centred |
| `.sa-page:has(.sa-arena)` | `ui/src/arena/arena.css:51-53` | `max-width:1480px` while Arena is mounted |
| `.sa-arena` | `arena.css:1-5` | grid, gap 16 |
| `.sa-arena-layout` | `arena.css:55-62` | columns rail 200px / `minmax(0,1fr)` / inspector 300px, gap 12, `align-items:start`; collapsed 56px (`:64-70`); at max-width 1100px one column, scene `order:-1` (`:72-80`) |
| `.sa-arena-rail__list` | `arena.css:91-99` | `max-height:520px; overflow-y:auto` |
| `.sa-arena-inspector__panel` | `arena.css:1010-1013` | `max-height:720px; overflow-y:auto` |
| `.sa-arena-scene`, `.sa-arena-frame` | `arena.css:179-184,199-202` | relative, `min-width:0` |
| `.sa-arena-viewport` | `arena.css:204-214` | `aspect-ratio:1672/941; height:auto; max-height:78vh; overflow:hidden; touch-action:none`. **Height comes from column width via aspect ratio, capped by 78vh of the browser viewport, not the host's remaining area.** No `min-height:0` / flex-fill chain, so T01's "fill the remaining host viewport" is a new layout. `useElementSize` measures the box (`useElementSize.ts:5-23`, default 800x450) and the map is contain-fitted and centred (`geometry.ts:27-30`), so a capped height letterboxes |
| `.sa-arena-stage` | `arena.css:216-219` | `position:absolute; contain: layout paint`; placed inline (`BattlefieldScene.tsx:389-396`) |
| Only `min-height:0` in the file | `arena.css:341-345` | on `.sa-token--enemy`, unrelated |
| Breakpoints | CSS 1100px (`arena.css:72,123`), 600px (`:313`), 900px (`observatory.css:646`); JS `startsOpen` uses 600px (`ArenaLive.tsx:48`) | mixed thresholds |
| Reduced motion | `arena.css:3770-3777`; `observatory.css:675-690` | |

**No leak to body, :root or html.** A script that walks every selector (same walk as `ui/src/arena/css.test.ts:11-45`) found 0 unrooted selectors and no `:root|html|body` in `arena.css` (442 selectors), `recap.css` (16), `observatory.css` (131), `work.css` (20), `specters.css` (99), `lifecycle/data.css` (31). Enforced by `ui/src/arena/css.test.ts` (roots every selector, forbids `@import|:root|html|body|tailwind`), `ui/src/arena/recapCss.test.ts:15`, `ui/src/observatory/css.test.ts:52-74`. CSS is injected as `<style data-specter-arena-scene>` in `document.head` and removed on unmount (`useArenaStyle.ts:6-16`, called at `ObservatoryPage.tsx:61`). Non-CSS global effects: `document` keydown for `/` (`ObservatoryPage.tsx:124-133`, Roster only), `visibilitychange` listeners (`useArenaScene.ts:41-47`, `useMotionAllowed.ts:17`). Art goes through inline CSS variables on `.sa-arena-scene` (`BattlefieldScene.tsx:378-388`); a data URL over 2,000,000 chars is dropped (`:234-236`).

#### 6.5 Contradictions / corrections to SOURCE_MAP and T prompts

* T01 header duplication: **confirmed**. "Since" appears only in the shared header (`ObservatoryPage.tsx:214`); the Arena sentence has no "Since" (`ArenaLive.tsx:139`).
* T01 "motion control" lives in `BattlefieldScene`'s HUD (`:412-414`), not the header, as per-view state (`useArenaMotion.ts:12-16`); in recap the same button drives the player (`ArenaRecapView.tsx:190`).
* T01 "collapse the rail to portraits": the collapsed rail is a thin label button (`ArenaRail.tsx:74-76`); **no portrait tray exists**.
* T01 "List control": ArenaListView is always expanded (`ArenaLive.tsx:193`, `ArenaRecapView.tsx:213`).
* T01 "Escape closes the inspector": **Escape only deselects** (2.2).
* SOURCE_MAP "present-day XP passed to surrounding consumers": confirmed, the rail (`ArenaRecapView.tsx:185`) and inspector (`:204`).
* `.kiro/steering/product.md:7,14-15` says XP comes from human-accepted work; code, migration 0010 and `README.md:5` say automatic. Steering is stale.
* `ui/src/arena/heroCombat.ts:11` says timings come from "the Figma Make export (`motion/specterAnimation.ts`)": a pre-existing provenance note.

---

### 7. First-screen content of the inspectors today

`ArenaInspector` (`ui/src/arena/ArenaInspector.tsx:100-108`) is an `<aside aria-label="Encounter inspector">` with a toggle and a panel. Everything below is rendered **expanded**. The only `<details>` reachable inside it is "How these counts work" in `ActivityPanel` (`ui/src/observatory/ActivityPanel.tsx:50`); no inspector section is collapsible.

#### 7.1 Nothing selected
One paragraph, `ARENA.selectionEmpty` (`ArenaInspector.tsx:62-63`; `copy.ts:28`). The panel is open by default on desktop (`ArenaLive.tsx:70`).

#### 7.2 SpecterInspector (`ui/src/arena/SpecterInspector.tsx`)

| Order | Content | file:line | Note |
|---|---|---|---|
| 1 | Portrait `size="md"` (if `record`) | `:53` | |
| 2 | `<h2>` bot display name (focus target) | `:55-57` | |
| 3 | "Specter: <name>" | `:58` | |
| 4 | `ConditionBadge` + `levelXpText(xpReading, level, xpTotal, ' committed')` | `:61-64` | honest `Loading`/`Unavailable` words when `xpReading` is not ready (`copy.ts:144-150`) |
| 5 | Condition reason paragraph | `:65` | prose |
| 6 | "Fiction, written for this Specter": epithet and personality | `:67-73` | prose |
| 7 | "Open tasks" buttons, or "No open task is linked" | `:75-90` | list, not a single current task |
| 8 | "Attempts": full `AttemptsList` | `:92-105` | `useAttempts(bindingId)` fires on mount (`:45`) |
| 9 | "Coverage" words + `ActivityPanel` (three windows of counts + glossary `<details>`) | `:107-111` | |
| 10 | "XP ledger" entries, Load older | `:113-131` | `useXpHistory(bindingId)` fires on mount (`:46`) |
| 11 | "Source details": `SourcePanel` incl. "Raw signals from Crew (unverified...)" | `:133-136`; `SourcePanel.tsx:19-29` | |
| 12 | `HandoffRow`: "Reach Crew", Open Bots link, limit note, Copy diagnostic summary, help | `:138`; `HandoffRow.tsx:19-36` | |
| 13 | Close inspector | `:139-143` | |

Absent: ability slots, a level/XP bar (text only here; `SpecterProgression` bar is used only in the rail and bot detail). In recap, `summary={xp.get(...)}` (today's XP) goes only to `diagnosticSummary` (`:138`); the visible XP line uses `specter.xpReading` = `loading`. `useAttempts`/`useXpHistory` still fetch current, not recorded, data.

#### 7.3 TaskInspector (`ui/src/arena/TaskInspector.tsx`)
Reads one task live through `useTaskEvidence(taskId)` (`:46`); states gone, forbidden, failed (Retry), loading (`:48-60`).

| Order | Content | file:line |
|---|---|---|
| 1 | `<h2>` task title | `:65-67` |
| 2 | `TaskStateBadge`, "Defeated" when credited, "N XP credited" when credited and non-null | `:68-72` |
| 3 | `closeOutWords` sentence | `:73` |
| 4 | "Task evidence" dl: Kind, Bot (name via `botNameOf`), Started, Ended, Run time, Size class, Close-out, Attempt id + `sizeNote` and `evidenceHelp` paragraphs | `:75-99`; `ui/src/tasks/copy.ts:57-82` |
| 5 | "Reward": XP credited, Policy (raw `xp-policy-3`), `xpRule`, `invariant` | `:101-111` |
| 6 | `HandoffRow` | `:113` |
| 7 | Close | `:114-118` |

No minion art. The Bot is a name, not a link to its Specter.

#### 7.4 Fallbacks
Specter left the roster: `INSPECTOR.goneTitle/goneBody` (`ArenaInspector.tsx:72-81`). Task gone/forbidden/failed: `TaskInspector.tsx:48-50`.

#### 7.5 Gap against T02's first screen

| T02 item | Today |
|---|---|
| Approved art | Specter portrait yes; task no |
| Bot + Specter name | yes |
| Level/XP when known | text, honest states |
| One condition badge | yes, plus a prose reason line |
| Current task | list of open tasks only |
| Compact ability slots | none; no ability model in the UI |
| Attempts, source, evidence behind a disclosure | none; all open, and their fetches run on selection |
| Task: art, title, state, bot, XP first; details in "Task details" | title, state, XP first; rest always open; no art |

---

### 8. Existing tests to extend (names verified by reading `it(`/`describe(` titles)

| Topic | Files | What they pin today | T01/T02/T04 note |
|---|---|---|---|
| Modes and recap UI | `ui/src/arena/ArenaRecap.test.tsx` (mode bar, RECORDED label, "heroes as they are today", KPIs, scrub slider, play/pause, steps, celebrate-on-walk, no cue after scrub, periods, empty/failed, reduced motion FP30-R08, selection/panes); `ui/src/arena/ArenaView.test.tsx`; `tests/e2e/recap.spec.ts` (FP30-S1..S9, AX-recap) | Asserts the header prose, KPI text and legend that T01 will move | extend: disclosure collapsed by default, controls still visible |
| Recap logic | `recapPeriods.test.ts`, `recapTimeline.test.ts`, `recapFrames.test.ts` (incl. `:62` "computes no XP and shows no level"), `recapCues.test.ts`, `recapParse.test.ts`, `recapGuards.test.ts`, `recapCopy.test.ts`, `useRecap.test.tsx`, `useRecapPlayer.test.tsx`, `RecapScrubBar.test.tsx`, `recapCss.test.ts` | frame rules, crossings, one GET | T02 extends `recapCues.test.ts` (recipient); T24 would extend `recapFrames.test.ts:62` |
| Backend recap | `backend/tests/test_routes_recap.py`, `backend/tests/test_store_recap.py` | route and store | no change expected |
| Live arena states | `ui/src/arena/ArenaView.test.tsx`: FIXTURE label twice (`:28`), as-of + coverage line (`:38`), stat cards and collapsed bots-on-field (`:46`), partial roster (`:64`), selection announced (`:71`), no writes (`:85`), gone fallback (`:98`), panes open at wide / collapsed at 600 px (`:116,125`), pane toggles (`:136`), inspector opens on select (`:156`), loading/empty/failure banner/poll-only-while-mounted (`:188-244`), perf marks (`:257`), celebrations (`:283-326`), paused plate (`:352`) | **Pins today's header/KPI/inspector-open defaults** | T01 must rewrite `:38,:46,:116-135` and keep `:98,:223,:352` |
| Shared header | `ui/src/observatory/ObservatoryPage.test.tsx` (`:257-270` collector, notes, legend; failures `:299-317`; section tabs) | pins H3/H4/H6 text on screen | T01 extends for the chip/footer |
| Inspector, Escape, focus | `ui/src/arena/ArenaInspector.test.tsx`: empty text (`:46`), not-credited/credited/running task (`:53-89`), no write control (`:96,106`), Specter sections (`:124`), open tasks (`:140`), handoff/summary (`:156,205,219`), **Escape and Close return focus and show the empty text afterwards (`:184-201`)**, fallbacks (`:237-288`), toggle (`:290`); `TaskInspector.test.tsx`; `parity.test.tsx` | `:184-201` encodes "Escape deselects, panel stays open" | T01/T02 change it |
| Selection, rail, minimap, list | `railMinimapList.test.tsx` (rail rows, Assign, collapse, minimap dots/structures, list tables and filters), `BattlefieldScene.test.tsx` (tokens, accessible names WCAG 2.5.3, roving focus `:236`, camera zoom/pan `:268-300`, pause `:313`, minimap toggle `:324`, no requests `:332`) | | extend for any new tray/list control |
| Geometry, placement | `geometry.test.ts`, `mapAspect.test.ts`, `sceneLayout.test.ts`, `laneSlots.test.ts`, `heroPlacement.test.ts`, `BattlefieldScene.mapSize.test.tsx`, `minionSize.test.ts`, `hooks.test.tsx` (`useArenaStyle` one scoped style `:13`, `useArenaMotion`, `useElementSize`) | | |
| Scene model | `sceneModel.test.ts` (level/xp from summary only `:16`, 12 defeated in 24 h, short-turn never drawn `:80`, cap 80 `:96`), `useArenaScene.test.tsx` (first model no cue, one cue with XP, hidden tab, gap, max three, motion off, rises), `celebrations.test.ts`, `PresentationCueLayer.test.tsx` (hidden from AT, cap four / 24 particles, completes once, scheduler dedup), `useArenaWork.test.tsx` | cue dedup and baseline rules | T02 extends `useArenaScene.test.tsx` and `PresentationCueLayer.test.tsx` for recipient mapping, duplicate polls, unknown XP, reduced motion static |
| XP states | `ArenaStats.test.tsx` (Loading/Unavailable), `specters/SpecterProgression.test.tsx`, `specters/xpBar.test.ts`, `work/useXp.test.tsx`, `work/XpCards.test.tsx`, `work/ProgressionPanel.test.tsx`; backend `test_store_xp.py`, `test_store_xp_policy.py`, `test_store_xp_properties.py`, `test_store_xp_paged.py`, `test_store_tasks.py`, `test_store_every_turn_migration.py`, `test_store_every_turn_timing.py` | thresholds and awards | no level-up test exists |
| Exchanges / rotation | `exchangePlanner.test.ts`, `exchangeRotation.test.ts` (ROTATION order `:104`, 4/1/1 per six over 600 s `:111`, seeded steps, demotion rules `:197-251`, 2-Ultimate and 8-layer caps `:275`, no catch-up `:303`, milestone cast `:315-350`, cancellation `:353`), `exchangePlanner.ultimate.test.ts`, `useArenaExchanges.test.tsx`, `useArenaExchanges.ultimate.test.tsx` (warm-ahead, disabled resets rotation `:92-120`, hold `:122`), `usePracticeExchange.test.tsx`, `ultimateAssets.test.tsx`, `ultimateTiming.test.ts`, `ultimateManifest.test.ts`, `UltimateLayer.test.tsx`, `StrikeLayer.test.tsx`, `ArenaRecap.ultimate.test.tsx`, `specters/SpectersView.test.tsx`; e2e `tests/e2e/arena.spec.ts` A-20..A-28 | | T04 extends `exchangeRotation.test.ts` and `useArenaExchanges*.test.tsx`; `exchangeRotation.test.ts:111` ("four attacks, one cast, one Ultimate per six") encodes the old unconditional rotation |
| Layout CSS / leakage | `arena/css.test.ts`, `arena/recapCss.test.ts`, `observatory/css.test.ts`, `work/css.test.ts`, `specters/css.test.ts`, `ui/src/build-output.test.ts`; `scripts/__tests__` (`npm run check:fixtures`) | no global selectors; fixtures out of dist | T01 CSS must pass these |
| Source guards / perf | `arena/sourceGuards.test.ts` (no writes, GET-only, host navigation only), `perfShape.test.tsx` (<=160 sprite nodes, 80 enemies), `pollBytes.test.tsx` (<60,000 bytes for 112 tasks), e2e A-5, A-7, A-13 | | |
| e2e a11y / keyboard | `tests/e2e/arena.spec.ts` A-1 (Arena first tab), A-8 (keyboard select, inspect, Escape returns), A-9/A-10b (credited cue once / static label under reduced motion) | A-9 and A-10b pin the **centered cue** and static label behaviour T02 changes | |

Not tested today: any level-up detection (none exists); cue recipient; `xp.truncated` reaching the Arena; zoom/pan keyboard or wheel; inspector first-screen composition; collapsed-rail portrait tray.

---

### Appendix: verification commands run

* `git -C repo rev-parse HEAD` printed `b37753c2822e85ccba9729c959258107c71dff5b`.
* `grep -rn "wheel\|Wheel" ui/src` (non-test): no match, so no wheel zoom.
* `grep -rn "Escape" ui/src` (non-test): ObservatoryPage search, ConfirmPanel, ArenaInspector only.
* `grep -rn "kind: 'milestones'" ui/src` (non-test): only the type at `sceneModel.ts:29`, so milestone rises and `requestCast` never fire in production.
* `grep -rniE "level-?up|leveled|previousLevel"` over `ui/src` and `backend/specter_arena`: no production hit.
* `node` selector walk over six CSS files: 0 unrooted selectors.
* Nothing was run (no tests, builds or installs); this is a source read only, as the task required.


---

## Part B. Environment, commands, tabs, assets, data modes, scratch clones, known gaps


Read-only on the repo. Checkout: the repository checkout, branch `main`, HEAD `b37753c2822e85ccba9729c959258107c71dff5b` (read back with `git rev-parse HEAD`; `git status --short` clean after all runs). `origin/main` is the same commit (committed Tue Dec 1 08:17:45 2026 -0700, "FP-36: open bot-turn tasks at the start event...", #247). The second local clone `the owner's second local clone` is also at b37753c, clean.

Paths below are relative to the repo unless absolute. `SOURCE_MAP.md` was not used as a source.

---
### 1. Environment facts

| Fact | Value | Source |
|---|---|---|
| React / react-dom | `"react": "18.3.1"`, `"react-dom": "18.3.1"` (devDependencies, exact pins). Lock agrees: `node_modules/react` version 18.3.1, `node_modules/react-dom` 18.3.1 | `package.json:45-46`; `package-lock.json:2811-2812`, `:2824-2825` |
| Types | `@types/react` 18.3.1, `@types/react-dom` 18.3.1 | `package.json:38-39` |
| Toolchain | typescript `7.0.2`, vite `8.3.6`, vitest `5.1.0`, `@vitejs/plugin-react` 6.2.1, jsdom 31.0.0 | `package.json:47-49,40,44` |
| Package manager | `"packageManager": "npm@11.20.0"`; lockfileVersion 3; local npm 11.20.0 | `package.json:10`; `package-lock.json:4` |
| Node | `"engines": {"node": ">=22"}`; `.nvmrc` = `26`; local node v26.13.0. CI uses `.nvmrc` (26) everywhere except `build-node22` (Node 22) | `package.json:7-9`; `.nvmrc:1`; `.github/workflows/ci.yml:219-234` |
| `"type"` | `module`; `private: true`, no `dependencies` block at all (everything is devDependencies) | `package.json:5-6`, `:25-50` |
| Python / uv | `backend/pyproject.toml`: `requires-python = ">=3.12,<3.13"`, deps starlette, uvicorn, websockets. `.python-version` = 3.12 (in `backend/`). CI pins `UV_VERSION: 0.13.7`. Locally `uv` is Crew's bundled one (`/Applications/KiroCrew.app/.../kirocrew-backend-arm64/bin/uv`); `npm run typecheck` used CPython 3.12.16 from the Crew bundle and created `backend/.venv` (git-ignored) | `backend/pyproject.toml:5-10`; `ci.yml:17`; `/tmp/fp37b_typecheck_full.log` |
| Host min Crew | `"minKiroCrewVersion": "0.12.0"` | `app.json:4` |
| Host docs | `docs/compatibility/` holds `crew-0.12.0.md`, `crew-0.12.2.md`, `crew-0.13.0.md` (source reading, "not live-proven", owner sitting skipped 2026-11-21 per its line 3), `host-facts.json` (`hostVersion` `0.12.0`), capability matrix, `fp20-sitting-runbook.md` | `docs/compatibility/crew-0.13.0.md:1-3`; `host-facts.json:2` |
| Host tested | RC-4 sitting host is Kiro Crew 0.13.1; 0.13.0 hosted RC-3; 0.12.2 is where install facts were first read; install page says the 0.12.x registry behaviour was not tested | `docs/release/install.md:21`, `:31` |
| Crew dashboard runs React via import map | `HOST_EXTERNALS` = `react`, `react-dom`, `react-dom/client`, `react/jsx-runtime`, `@kirocrew/app-sdk`, `@kirocrew/app-sdk/ui`, `@tanstack/react-query`, `lucide-react` | `ui/host-modules.ts:6-15` |
| Vite library config | `build.lib.entry = ui/src/mount.tsx`, `formats: ['es']`, `fileName: () => 'index.mjs'`, `outDir ui/dist`, `emptyOutDir: true`, `rollupOptions.external = [...HOST_EXTERNALS]`. Single-file output; no `codeSplitting`/`inlineDynamicImports` option set. Vitest: jsdom, `css.include` for `(observatory|specters|work|arena|data).css`, alias `@kirocrew/app-sdk` to `ui/fixtures/app-sdk.ts`, include `src/**/*.test.{ts,tsx}` and `fixtures/**/*.test.ts`, coverage thresholds lines 90 / branches 90 | `ui/vite.config.ts:11-37` |
| Manifest UI entry | `"ui": {"entry": "dist/index.mjs", pages: [{route "/apps/specter-arena", ...}]}`; permissions `api: ["/apps/specter-arena/api/*", "/api/agents"]`, `events: ["slots:user"]` | `app.json` (ui and permissions blocks) |

#### Bundle size guards (this is the tightest constraint for a Three.js migration)

| Guard | Detail | Source |
|---|---|---|
| **Character cap on `ui/dist/index.mjs`** | `BUNDLE_BUDGET_CHARS = 380_000`; test asserts `bundle.length < 380_000`. The comment says it was set at "about 3% headroom" over 368,394 chars (FP-31). **Measured today: 378,768 chars (378,846 bytes, vite reports 378.84 kB, gzip 95.25 kB). Headroom is 1,232 chars (0.32%).** Any Three.js import (even tree-shaken, typically hundreds of kB) cannot fit without raising the cap, or without loading Three from outside the bundle | `ui/src/build-output.test.ts:8-9`, `:59`; measured with `node -e` on `ui/dist/index.mjs` |
| Build emits exactly one file | `expect(readdirSync(DIST)).toEqual(['index.mjs'])`. CI repeats it: `test "$(ls ui/dist)" = "index.mjs"` in `build` and `build-node22`. A lazy-loaded chunk or a copied GLB in `ui/dist` fails both | `ui/src/build-output.test.ts:38-40`; `ci.yml:203-234` |
| Only host modules may be imported | Every bare specifier the bundle imports must be in `HOST_EXTERNALS`. A runtime `import('three')` or a CDN URL import would fail the test, and `three` is not in the host import map | `ui/src/build-output.test.ts:34-35`, `:48-54` |
| No inlined raster art | Fails on `data:image/...;base64,` + 64 base64 chars, on `iVBORw0KGgo`, and on any quoted string ending `.png/.jpg/.jpeg/.gif/.webp` | `ui/src/build-output.test.ts:62-67` |
| Raster allowlist under `ui/` | `check-provenance` allows only the 4 sidebar icons, the 55 named `ui/ultimates/*.webp` sheets and `ui/summoning/abyssal-summoning-strip.png`; any other png/jpg/gif/webp under `ui/` fails; `store/` allows only `hero.png` and `screenshot-*.png`. SVG and `.glb` are not in the `RASTER` regex (`/\.(?:png|jpe?g|gif|webp)$/i`), so a GLB or SVG under `ui/` is not raster-guarded, but every tracked raster needs a sha256 row in `docs/provenance.md` | `scripts/check-provenance.mjs:27-58`, `:90-115` |
| Registry art cap | `ART_MAX_BYTES = 8 * 1024 * 1024` per declared art field (`iconPath`, store images) in `app.json` | `scripts/check-registry.mjs:11-12`, `:62-69` |
| Tarball size | No hard cap in code. `docs/release/install.md:11` says the store images make the tarball about 4.35 MB larger. `scripts/package.mjs` only guards ustar's 8 GiB per-file limit (`SIZE_MAX`) | `scripts/package.mjs:22`, `:183` |
| Coverage | Vitest lines 90 / branches 90 on `ui/src/**` (excluding tests). New Three.js code needs unit-testable seams (jsdom has no WebGL) | `ui/vite.config.ts:31-34` |

#### CI (`.github/workflows/ci.yml`)

Triggers: `pull_request` to main and `push` to main (`ci.yml:3-7`). The header comment says "The 13 job names are the required-check contract in docs/development/adapters.md" (`ci.yml:15`), but the file defines **15 jobs**: `lint`(23) `typecheck`(40) `test`(57) `coverage`(74) `secret-scan`(91) `provenance`(107) `lockfile-linux`(117) `lock-agreement`(137) `backend-smoke`(152) `cdk-synth`(182) `build`(203) `build-node22`(219) `release-branch`(236) `fixtures`(257) `e2e-smoke`(278). `docs/development/adapters.md:17` explains: 13 required, `build-node22` and `release-branch` not required. The 13 required check names are therefore: `lint, typecheck, test, coverage, secret-scan, provenance, lockfile-linux, lock-agreement, backend-smoke, cdk-synth, build, fixtures, e2e-smoke` (`docs/development/adapters.md:21-33`). Memory notes cite "9 required checks" for Cruisely, a different repo; here it is 13.

`e2e-smoke` runs `npx playwright install --with-deps chromium` then `npm run test:e2e` (`ci.yml:278-292`). Playwright cannot be assumed to render WebGL under headless Chromium in CI without flags; unchecked here.

---
### 2. Check commands

| Command | Definition | Source |
|---|---|---|
| `npm ci` | locked install | `AGENTS.md` Commands table |
| `npm run lint` | `eslint . && uv run --locked --project backend ruff check backend && uv run --locked ... ruff format --check backend` | `package.json:14` |
| `npm run typecheck` | `tsc --noEmit -p tsconfig.json && tsc --noEmit -p ui/tsconfig.json && uv run --locked --project backend mypy --config-file backend/pyproject.toml` | `package.json:15` |
| `npm test` | `node --test scripts/__tests__/ && vitest run --config ui/vite.config.ts && uv run --locked --project backend pytest backend` | `package.json:16` |
| `npm run coverage` | node coverage >=90 lines on `scripts/*.mjs`; vitest `--coverage` (90/90); pytest `--cov-fail-under=90` | `package.json:17` |
| `npm run build` | `vite build --config ui/vite.config.ts` | `package.json:12` |
| `npm run build:preview` | `vite build --config ui/vite.preview.config.ts` | `package.json:13` |
| `npm run test:e2e` | `npm run build:preview && playwright test` | `package.json:18` |
| `npm run check:lock` / `check:fixtures` / `check:diagnostic` / `check:provenance` / `probe:check` / `check:schema` | node scripts under `scripts/` | `package.json:19-27` |
| `npm run build:diagnostic` | `vite build --config ui/vite.diagnostic.config.ts` (dev only, never shipped) | `package.json:21` |
| `npm run package`, `release:branch`, `dev`, `probe:stage` | `scripts/package.mjs`, `release-branch.mjs`, `dev.mjs`, `stage-probe-app.mjs` | `package.json:24-30` |

AGENTS.md table matches `package.json`. One drift: AGENTS.md says `typecheck` is `tsc --noEmit` over `scripts/` and `ui/`; accurate. The AGENTS.md rule "One open PR at a time for shared files" lists root `package.json`, `package-lock.json`, `ci.yml`, `infra/package*.json`, `backend/uv.lock`, `requirements.txt`, so adding `three` as a dependency serialises with any other PR touching those.

#### Real results (run 2026-12-14 ~21:50 MST in the clone, macOS arm64, node 26.13.0, npm 11.20.0)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | Completed (about 1 s, cached). Warns only about `fsevents@2.3.3` install scripts not covered by `allowScripts`, and `npm audit` advisories |
| `npx tsc --noEmit -p tsconfig.json` | 0 | clean |
| `npx tsc --noEmit -p ui/tsconfig.json` | 0 | clean |
| `npm run typecheck` (full, including mypy) | 0 | `uv` is available (Crew bundle). mypy: "Success: no issues found in 212 source files". Created `backend/.venv` (git-ignored; `git status` stayed clean) |
| `npx vitest run --config ui/vite.config.ts` | 0 | **147 test files passed, 3120 tests passed**, 0 failed. Duration 8.75 s (`Start at 21:50:08`). The known flake `specters.spec.ts:466` did not appear: `tests/e2e/specters.spec.ts:466` is the Playwright test "FP-24 Attack hits the practice target..." (`playwright.config.ts:7` `testDir: 'tests/e2e'`), so it is outside vitest. Playwright was not run (no browser install attempted) |
| `npm run build` | 0 | built in 47 ms, 153 modules; `ui/dist/index.mjs` **378,846 bytes** (378.84 kB, gzip 95.25 kB), 378,768 chars; `ui/dist` holds only `index.mjs` |
| `npm run build:preview` | 0 | built in 178 ms to `ui/preview-dist/` (`index.html` 490 bytes + `assets/`, 6.9 MB on disk). Vite warns "Some chunks are larger than 500 kB" (preview harness only) |
| `npm run check:fixtures` | 0 | "check:fixtures: ui/dist and backend runtime ok" |

Not run: `npm test` (node scripts + pytest), `npm run coverage`, lint, e2e/Playwright (needs browser install), `check:lock`, `package`, anything touching AWS, git push, or deploy.

---
### 3. Tabs and screens today

Entry: `ui/src/mount.tsx:8-10` default-exports `SpecterArenaApp`, which renders `<ObservatoryPage />`. The Crew host imports `ui/dist/index.mjs` and renders the default export. There is no `mount` export (guarded by `ui/src/build-output.test.ts:42-46`).

#### Navigation

`ObservatoryPage` (`ui/src/observatory/ObservatoryPage.tsx`, 319 lines) holds the section in React state: `const [section, setSection] = useState<SectionName>('arena')` (`:90`). `SectionName = 'arena' | 'roster' | 'specters' | 'data'` (`:37`), order and labels in `SECTIONS` (`:39-44`): Arena, Roster, Specters, Data. The nav is the generic WAI-ARIA `Tabs` component (`ui/src/observatory/Tabs.tsx:19-57`, arrows/Home/End, roving tabindex), rendered at `:236` with `label="Sections"`. There is **no URL hash, no router, no history API**: grep of `location.`/`hashchange`/`history.` in `ui/src` (non-test) finds only `window.location.assign(path)` in `ui/src/host/useHostNavigate.ts:21`. The page opens on Arena every load (`:90`), and Arena opens in Live every time (`ui/src/arena/ArenaView.tsx:14`, "not remembered"). Only the watched set (`useWatched`) and the assign-offered ids (`specter-arena:onboarding:v1`, `ui/src/specters/onboarding.ts:2`) persist, in browser storage.

Mounting rules (matter for any WebGL canvas): the Roster panel is always mounted and just `hidden` when not selected (`:238`); Specters, Data and Arena are conditionally rendered and unmount on tab switch (`:293-308`). So switching away from Arena destroys `ArenaView` and its polls; a Three.js canvas inside Arena would be torn down and rebuilt on each tab switch unless its lifecycle is hoisted into `ObservatoryPage`.

Five style hooks inject scoped `<style>` elements at the page level (`useInjectedStyle`, `useSpecterStyle`, `useWorkStyle`, `useArenaStyle`, `useDataStyle`, `:58-62`). `useArenaStyle` creates `<style data-specter-arena-scene>` from `arena.css` + `recap.css` via `?inline` (`ui/src/arena/useArenaStyle.ts:1-14`). `build-output.test.ts:69-76` asserts the four `data-specter-arena*` markers and `.specter-arena-root` are in the bundle, so a new tab's style hook must add its marker consistently with that test and with the vite css include regex `(observatory|specters|work|arena|data).css` (`ui/vite.config.ts:27`).

Page chrome (`:196-234`): header with title, "Updated <time>", Refresh, collector status line, notes list, retry banner, `OperationalLegend`. Loading and failed states return early (`:143-160`).

#### Arena tab

`ArenaView` (`ui/src/arena/ArenaView.tsx:9-24`): `Live | Today | Yesterday | This week` via `RecapModeBar`; `mode==='live'` renders `ArenaLive`, otherwise `ArenaRecapView` (recap, FP-30). Choosing a recap unmounts live and its poll. Live pieces in `ui/src/arena/`: `ArenaLive.tsx`, `BattlefieldScene.tsx` (the 2D scene with painted `arena-map` background, lanes, heroes via `AnimatedSpecter`, minions via `AnimatedMinion`, `StrikeLayer`, `UltimateLayer`, `HeroEffects`, `SummoningEffect`), `ArenaRail`, `ArenaMinimap`, `ArenaListView` (accessible list alternative), `ArenaInspector`/`SpecterInspector`/`TaskInspector`, `ModeBadge`. Geometry/layout is pure TS (`mapLayout.ts`, `sceneLayout.ts`, `laneSlots.ts`, `geometry.ts`, `heroPlacement.ts`). `ModeBadge` prints `LIVE`, `FIXTURE — demo data, not Crew activity` or `RECORDED — not live` (`ui/src/arena/copy.ts:90-94`).

#### Roster tab

`RosterKpis` + a two-column layout (`:240-291`): left `Panel "Roster"` with the Watched / All bots `Tabs` (`:243`, `VIEWS` `:32-35`), search input (`/` focuses it, `:124-133`), "Unwatch all", and `RosterList` (`ui/src/observatory/RosterList.tsx:32+`: one `<li>` per bot, selectable button with `data-binding-id`, arrow-key roving focus `:39-52`, Watch toggle, Specter portrait `SpecterPortrait size="sm"` `:70`, "Assign a Specter to <name>" button for bots with no hero `:102-103`). Right `Panel "Bot detail"` shows `BotDetail` for the selected bot (key = bindingId so the tab resets, `:272-284`).

`BotDetail` tabs (`ui/src/observatory/BotDetail.tsx:17-25`, state `useState<DetailTab>('attempts')` `:44`): **Attempts** (`AttemptsList`), **Activity** (`ActivityPanel` + `TokenStat`), **Progression** (`work/ProgressionPanel`, XP total), **Specter** (`specters/SpecterDetail` with `SpecterProgression`), **Source details** (`SourcePanel`). `BotSummary` sits above the tabs (`:87`).

#### Specters tab (showcase)

`SpectersView` (`ui/src/specters/SpectersView.tsx:35-237`): heading + intro, "Assign Specters (n)" button when `pendingCount > 0` (`:125`), `HeroChoice` radio group of the 11 heroes (`:144`), then for the chosen hero: a stage (`role="img"`, `:149-174`) with `AnimatedSpecter` hero, `AnimatedMinion` "patchling" practice target (`PRACTICE_HERO`/`PRACTICE_TARGET` from `usePracticeExchange`), `UltimateLayer` while an Ultimate plays; copy column with name, epithet, personality, Ultimate name, and **Attack / Cast / Ultimate** buttons (`:180-190`; Attack/Cast disabled when motion is off; Ultimate also disabled until that hero's five sheets are ready, `:187`). Practice plays through `usePracticeExchange(heroId, 'patchling', motion)` (`:49`). Default hero is the hero held by the first roster bot, else first hero (`:44-46`). Hero art uses `useSceneAsset('minion-patchling-sprite')` (`:50`). Ultimates warm via `warmUltimate(heroId)` with a retry after `RETRY_AFTER_MS` 60 s (`:75-81`). "Practice stage" is entirely a preview: "it never reads a bot's work" (`:34`).

Avatar-pack link (`:203-211`): `<a href={avatarPackUrl(hero.heroId)} target="_blank" rel="noopener noreferrer">` plus the URL in a `<code>`; `avatarPackUrl` returns `https://github.com/burlabs/specter-arena/blob/main/avatar-packs/packs/specters-<heroId>.pack.json` (`ui/src/specters/avatarPack.ts:1-4`) and the doc comment says the app "links to it and never installs or assigns it". A "holders" disclosure lists bots holding the hero with a "show in Roster" jump (`:213-231`, `ObservatoryPage.showInRoster` `:109-115`).

#### Assignment flow (hero) and its restrictions

- Trigger: `useAssignFlow` (`ui/src/specters/useAssignFlow.ts:24-53`) opens `AssignDialog` automatically **at most once per page load**, only for bots never offered in this browser (`readOffered()` from localStorage key `specter-arena:onboarding:v1`, `:32-38`), once the roster is complete and specters loaded (`ObservatoryPage.tsx:73`). It also opens from: the Specters-tab "Assign" button, the Roster row "Assign" button, and the Specter detail tab "Assign" button (`SpecterDetail.tsx:37-51`). So the dialog can open without a click on first load, but it writes nothing until the user presses Assign, Randomize or similar.
- `AssignDialog` (`ui/src/specters/AssignDialog.tsx:22-189`): native `<dialog>` + `showModal()` (`:37-43`); one step per unassigned bot with a `HeroChoice` of 11 heroes ordered by `heroesByHeld`; buttons Assign (`:171`), Skip (`:175`), Randomize all (`:178`, calls `specters.assign(entry, null)` per bot, `:92-109`), Close (`:181`); summary screen with counts. Doc comment: "Assignments are final, and nothing here edits a hero" (`:21`). Esc is intercepted and only closes when not busy (`:122-126`).
- Write path: `useSpecters.assign(bindingId, heroId|null)` posts `{ expectedVersion: 0, heroId }` to `specterHeroPath(bindingId)` (`ui/src/specters/useSpecters.ts:136-138`; `ui/src/host/paths.ts:39` `specterHeroPath`). Backend `POST /api/specters/{binding_id}/hero` accepts exactly keys `expectedVersion` and `heroId` (`backend/specter_arena/specter_routes.py:119-126` `assign_hero`, route `:169`), is `@capped` and `@signed`; the service docstring says "Give an unassigned binding a hero" and rejects an unknown `heroId` with 400 `invalid_body` (`backend/specter_arena/specters/service.py:254-264`). `heroId: null` means server picks (randomize). 409 means the bot already holds one (`useSpecters.ts:9-10`: `already`). The UI always sends `expectedVersion: 0` and the service only gives a hero to an unassigned binding; there is no change-hero path in the UI.
- Avatar (portrait) flow is separate and repeatable: `SpecterDetail` "Avatar" button -> `PortraitPicker` (`ui/src/specters/PortraitPicker.tsx:40-121`): radio gallery of "Use the hero portrait" (heroId default) plus uploaded PNG assets from `GET PORTRAITS_PATH`; upload accepts `image/png` only (`:67`) and at most `MAX_UPLOAD_BYTES = 1_048_576` (`:10`, `:68`), sent as base64 JSON to `POST ASSETS_PATH` (`:73`; backend `upload_asset`, `@capped`, body cap `MAX_BODY_BYTES = 1_572_864`, `proxy_auth.py:16`); apply posts `{expectedVersion, assetId|null}` to `specterPortraitPath(bindingId)` (`SpecterDetail.tsx:60`; backend `set_portrait` requires exactly `expectedVersion` and `assetId`). Version conflicts reload (`SpecterDetail.tsx:65`). Hero choice cannot be changed afterwards; avatar can. Cosmetic only: `COSMETIC_NOTE`/`HERO_NOTE` copy (`SpecterDetail.tsx:81-82`).
- Avatar packs (`avatar-packs/`, 11 packs + `index.json` + README, 3.8 MB) are Kiro Crew avatar pack JSON files; the app never installs them, only links (above). `avatar-packs/` is excluded from the release tarball (`scripts/package.mjs` `RELEASE_EXCLUDED`, `/^(?:(?:docs\/images|avatar-packs)\/|app-registry\.json$)/`, line 17). This matches the stored preference that the app must not install packs or change avatars silently.

#### Data tab

`DataView` (`ui/src/lifecycle/DataView.tsx`) with `CollectionSection`, `ExportSection`, `HistorySection`, `UploadsSection`, `ConfirmPanel`; endpoints `DATA_PATH`, `DATA_RETENTION_PATH`, `DATA_PURGE_PATH`, `DATA_EXPORT_PATH`, `DATA_ASSET_CLEANUP_PATH`, `COLLECTOR_PATH` (`ui/src/host/paths.ts:71-76`). The prior "Work" tab was deleted in FP-22 (`build-output.test.ts:8` comment), but `ui/src/work/` still holds `ProgressionPanel`, `useXp`, `useWorkStyle`.

#### Hall of Legends

**Nothing exists in the repo.**
- `git grep -il "hall of legends\|hall-of-legends\|HallOfLegends\|hall_of_legends\|medallion\|HallVisuals"` across `main` and all 37 `refs/remotes/*` refs (the clone fetched at b37753c; I did not run `git fetch`, so refs reflect the clone's last fetch) returned **no matches**. `git grep -in "legends\|medallion" main` also returned no matches. (Broader `legend` matches only unrelated `OperationalLegend`, FP-04 and docs wording about map legends.)
- `the owner's second local clone`: HEAD b37753c2822e85ccba9729c959258107c71dff5b on `main`, `git status --short` empty, no stashes (`git stash list` empty), same 37 remote-tracking branches, no hits for Hall of Legends terms on any ref.
- `~/Downloads/HallVisuals.tsx` (2,501 bytes, Nov 28) is byte-identical to `components/HallVisuals.tsx` in `~/Downloads/hall-of-legends-visual-kit.zip` (314,500 bytes; 41 files; extracted to `/tmp/hk` read-only copy). Zip contents: `README.md`, `components/HallVisuals.tsx` (exports `AchievementCard`, `AchievementUnlock`, types `Rarity` = bronze/silver/gold/legendary, `AchievementState` = unlocked/locked/unknown, `AchievementVisual`; imports `./hall-visuals.css`), `components/hall-visuals.css` (2,902 bytes), `manifest.json` (6,150 bytes, version 1, 18 medallions with id/name/category/rarity/description/art paths), `medallions/*.svg` (36 SVGs, each 128x128, 1.1 to 2.0 kB, locked and unlocked variants), `preview.png` (290,978 bytes). README states it is a design catalog, "not compiled or tested in the Specter Arena repository", thresholds and rarity need owner review, no eligibility logic, and says to place SVGs under "a new achievements-owned static asset location after confirming the application's actual asset delivery and release packaging conventions".
- Fit problems with this repo: `HallVisuals.tsx` does `import './hall-visuals.css'` (a bare CSS import; the release bundle ships CSS as an `?inline` string and `build-output.test.ts:75` forbids `@import`; a CSS import would also need the scoped-under-root convention and no Tailwind/global selectors per the owner's rule). `preview.png` is a raster and would trip `check-provenance` if tracked under `ui/` (only the listed rasters are allowed, `scripts/check-provenance.mjs:96`) and needs a provenance row anywhere it is tracked (`:98-115`). SVGs are not in the raster regex, but Crew's static route serves `.svg` (with CSP/nosniff) from `ui/`, allowed (`routes_static.py:45-60`). Achievement catalog and "credited encounters" thresholds: no backend contract exists for them (`contracts/schemas/` has no achievement schema).
- Location of the original Hall of Legends chat concept: **location unconfirmed** (only the kit and the .tsx in Downloads exist).

**Shared files a Hall of Legends change would also edit** (verified present on main):
`ui/src/observatory/ObservatoryPage.tsx` (`SectionName`, `SECTIONS`, render block `:236-308`, a new style hook), `ui/src/observatory/Tabs.tsx` only if tab semantics change, `ui/src/host/paths.ts` and `ui/src/contracts/types.ts` (new endpoint path and wire types), `ui/vite.config.ts:27` (vitest css include regex), `ui/src/build-output.test.ts` (style marker assertion `:69-76`, budget `:9`, raster regexes `:62-67`), `ui/fixtures/*` (new `*-bodies.ts` and the SDK path guard in `ui/fixtures/app-sdk.ts`), `ui/preview/main.tsx`, `tests/e2e/*.spec.ts` (+ `tests/e2e/a11y.spec.ts` for axe), backend `backend/specter_arena/routes.py`/`specter_routes.py` plus `contracts/schemas/*.schema.json`, `contracts/OWNERS.md`, `scripts/check-schema.mjs`/`check-spec-ids.mjs`/`check-registry.mjs`, `scripts/check-provenance.mjs`, `scripts/package.mjs` `REQUIRED_FILES`, `docs/provenance.md`, `docs/release/install.md` ("one Crew app with four tabs, in this order: Arena, Roster, Specters and Data", `:11`), `app.json` (highlights/store copy), `store/` screenshots, `docs/release/a11y-checklist.md`, `spec/index.md`. Root `package.json`/`package-lock.json` only if a dependency is added (one-PR-at-a-time rule, `AGENTS.md`).

---
### 4. Asset-loading paths

#### A. Backend scene art: `GET /api/scene-assets/{key}` (scene-asset.v1)

- Route: `Route("/api/scene-assets/{key}", get_scene_asset, methods=["GET"])` at `backend/specter_arena/specter_routes.py:173` (`specter_routes()` begins `:163`), handler `:153-161`: `@signed` (HMAC gateway signature, `proxy_auth.py:141`), runs `scene_art.get_scene_asset(key)` in a thread, returns 404 `unknown_scene_asset` (`:18`) for an unknown or unverified key, else `JSONResponse(body, headers=NOSNIFF)` (`NOSNIFF = {"X-Content-Type-Options": "nosniff"}`, `:17`). **No `Cache-Control`, no ETag, no binary response, no range support.** The client cache is in-memory only.
- Contract `contracts/schemas/scene-asset.v1.schema.json` (FROZEN; `contracts/OWNERS.md:31`, owner `specter-identity`): fields `contractVersion`, `key`, `mediaType`, `width`, `height`, `sha256`, `byteLength`, `dataBase64` (`scene_art.py:143-153`). The schema description says bytes are "always a PNG ... 8-bit RGB or RGBA, at most 4096 by 4096 pixels and 4 MiB". The schema `mediaType` property is declared at `scene-asset.v1.schema.json:16` (`"type": "string", "const": "image/png"`, so a non-PNG body is a breaking change under `contracts/VERSIONING.md` rule 4: a new `scene-asset.v2.schema.json` file with its own cases; FROZEN contracts change only by rule 4, rule 6).
- Keys: allowlist in code, `SCENE` = 5 base (`arena-map`, `minion-patchling-sprite`, `minion-patchbrute-sprite`, `minion-patchling-portrait`, `minion-patchbrute-portrait`) + 22 hero (`hero-<id>-sprite`, `hero-<id>-thumbnail` for 11 heroes) = **27 keys** (`scene_art.py:28-136`). Each carries a pinned sha256. `prepare_scene_art` hashes the file, runs `reencode_png(raw, max_bytes=4_194_304, max_side=4096)` as validation only, and serves the original bytes (`scene_art.py:156-169`); `SCENE_MAX_BYTES = 4_194_304`, `SCENE_MAX_SIDE = 4096` (`:15-16`). A failing file is dropped and answers 404 (`:172-184`); result cached for the process with `functools.cache` (`:187-195`). A GLB, JPEG, WebP or KTX2 cannot pass `reencode_png`, and the key->`<key>.png` path is hard-coded (`:162`).
- UI client: `ui/src/arena/sceneAssetCache.ts` (module cache `Map<string, Promise<SceneArt>>` `:21`; `MAX_CACHE_ENTRIES = 32` `:9` with the comment that the backend allowlist must stay at or below this so eviction never runs because blob URLs are never revoked `:5-8`; `MAX_IN_FLIGHT = 4` `:10`; `MAX_BASE64_CHARS = 5_700_000` `:12`; rejects unless `mediaType === 'image/png'` `:66-75`; decodes base64 with `atob` to a `Blob({type:'image/png'})` and `URL.createObjectURL`, falling back to a data URL `:48-57`; failures not cached `:89-91`). 27 keys leaves 5 free slots before the 32 cap; `sceneAssetCache.bound.test.ts` fails if the allowlist exceeds it. Hook `ui/src/arena/useSceneAsset.ts:11-31` (`loading|ready|failed`, never throws). Path builder `sceneAssetPath(key)` = `ui/src/host/paths.ts:42`.
- Hero-portrait cache: `ui/src/specters/assetCache.ts` + `useAsset.ts` + `AssetImage.tsx` (portraits and uploaded avatar assets via `GET /api/assets/{asset_id}`, routes `specter_routes.py:171-172`). I did not read `assetCache.ts` line by line; `AssetImage` is 10 lines.
- **The arena map is 2,096,047 bytes (1672x941 RGB), about 2.8 MB as base64**; the code comment says Chromium resolves a custom property holding a data URL above 2 MiB to `none`, hence the blob URL (`sceneAssetCache.ts:43-47`).

Files in `backend/specter_arena/specters/scene/` (27 PNG, 4,224,961 bytes total; dimensions read from IHDR, all 8-bit; colour type 2 = RGB, 6 = RGBA):

| File | Bytes | Pixels | Type |
|---|---|---|---|
| `arena-map.png` | 2,096,047 | 1672x941 | RGB |
| `hero-<id>-sprite.png` x11 (bur 185,420; ember 88,422; lume 106,784; moss 126,180; poly 162,474; rattle 138,563; reeve 153,328; shard 105,620; stitch 121,677; tide 142,525; vell 123,954) | 1,454,947 summed (88,422 to 185,420 each) | 512x512 | RGBA |
| `hero-<id>-thumbnail.png` x11 (7,480 to 13,024 each) | 7,480 to 13,024 (110,890 summed) | 96x96 | RGBA |
| `minion-patchbrute-portrait.png` | 87,269 | 256x256 | RGBA |
| `minion-patchbrute-sprite.png` | 237,354 | 512x512 | RGBA |
| `minion-patchling-portrait.png` | 72,210 | 256x256 | RGBA |
| `minion-patchling-sprite.png` | 166,244 | 512x512 | RGBA |

Hero portraits for the default avatar: `backend/specter_arena/specters/art/<hero>.png`, 11 files, 256x256, 717,147 bytes total (e.g. `reeve.png` 80,063; `ember.png` 51,734); served through the portrait/asset service, not the scene route. `specters/heroes.json` holds hero text.

#### B. Static UI files served by Crew: `ui/ultimates/`, `ui/summoning/`, `ui/icons/`

- `ui/ultimates/`: **56 files = 55 WebP sheets + `manifest.json`**. 11 heroes x 5 phases (`charge`, `launch`, `flight`, `impact`, `dissipate`); WebP total **12,505,854 bytes**, manifest 30,315 bytes. Frame 512x384; frames per phase 8/6/12/10/8, sheets are horizontal strips (e.g. `vell-charge`: 8 frames, 4096x384) (`ui/src/arena/ultimateManifest.ts:7-9`; `ui/ultimates/manifest.json`). Largest sample: `bur-flight.webp` 482,644 bytes. A test compares the TS constants to the manifest.
- Base URL: `ULTIMATE_BASE_URL = new URL(['..','ultimates',''].join('/'), import.meta.url).href` (`ultimateAssets.ts:188`): relative to `ui/dist/index.mjs`, resolving to `/apps/specter-arena/ui/ultimates/`; built from parts at runtime so Vite does not copy or inline it. `ultimateSheetUrl(base, hero, phase)` = `${base}${hero}-${phase}.webp` (`ultimateManifest.ts:60`).
- Loading limits: `MAX_HELD_HEROES = 8`, `MAX_LOADING_HEROES = 2` (host serves 8 files at a time, each hero is 5), `RETRY_AFTER_MS = 60_000`, `TOUCH_GRACE_MS = 5_000` (`ultimateAssets.ts:7-13`). Sheets are fetched with `fetch(url, {signal})`, checked once with `createImageBitmap`, kept as encoded `Blob`, and decoded per play (`:191-212`). A hero's five sheets are about 1.1 MB (`:6`).
- `ui/summoning/abyssal-summoning-strip.png`, 474,750 bytes, served at `/apps/specter-arena/ui/summoning/` (`docs/provenance.md:190`, `scripts/check-provenance.mjs:54`). Docs state this route is "the host's unauthenticated static route, so it holds public art only" (`docs/provenance.md:190`).
- `ui/icons/logo-{active,inactive}@{2x,3x}.png`: 2,560 / 4,577 / 2,527 / 4,467 bytes, referenced from `app.json` (`iconPath`, `iconUrl`).
- `store/hero.png` 2,483,077 bytes and `screenshot-{arena,assign,roster,specters}.png` (895,237 / 355,947 / 240,949 / 376,510): Crew store art, allowed by `STORE_ART` (`check-provenance.mjs:58`); the registry cap is 8 MiB each (`check-registry.mjs:12`).

#### C. How the host serves `ui/` (what would block a GLB or texture)

Source read: the installed Crew 0.15.0 (`kirocrew --version` printed `kirocrew 0.15.0`; the repo's docs top out at 0.13.1, so **the installed host is two minors newer than anything the repo has verified**): `kiro_crew/apps/routes_static.py` under `/Applications/KiroCrew.app/Contents/Resources/backend-dist/kirocrew-backend-arm64/lib/python3.12/site-packages/`.

| Constraint | Evidence (`routes_static.py`) | Consequence for 3D assets |
|---|---|---|
| **Extension allowlist**: `.mjs .js .css .json .svg .png .jpg .jpeg .gif .webp .woff .woff2 .ttf .map` | `:45-62`; check `:435-437` returns 403 `file type '.x' not allowed` | **`.glb`, `.gltf`, `.bin`, `.ktx2`, `.basis`, `.hdr`, `.exr`, `.wasm` are refused (403).** Draco and Basis transcoder `.wasm` files also cannot be served from `ui/`. Workarounds are encode-as-allowed-type (glTF JSON renamed `.json`, meshes embedded as base64 data URIs or a `.json`/`.png` container) or serve via the backend API |
| Content-Type from extension map | `:66-82`; `nosniff` set `:518` | `.json` gets `application/json`; fine for glTF JSON parsed by hand, not for `GLTFLoader` URL detection by extension (it sniffs by content, so `.json` URLs usually still work, unverified) |
| Per-file size cap 8 MiB | `_UI_MAX_BYTES = 8 * 1024 * 1024` `:95` | any single model or texture above 8 MiB 404s |
| Concurrency 8 open files | `_UI_STREAM_SEMAPHORE = asyncio.Semaphore(8)` `:113` | many-texture scenes queue; same reason `MAX_LOADING_HEROES = 2` |
| Caching | `Cache-Control: no-cache` + ETag (dev-mode apps `no-store`) `:482-510` | every load revalidates (304 if unchanged); no long-lived HTTP cache, so repeated scene loads need an in-memory cache like `sceneAssetCache.ts` |
| Gzip only for text types | `_GZIP_EXTENSIONS = {.mjs .js .css .json .svg .map}` `:137` | `.png` `.webp` go as stored; `.json` glTF is gzipped when the client accepts |
| Unauthenticated route | "this route bypasses token auth" `:403`; `docs/provenance.md:190` | only public art |
| File must be approved/hash-verified for approved apps | `:218-250`, "file changed since approval" 409 `:463` | updating a file requires re-approval via the normal install/update flow |
| `ui/dist/index.mjs` stays one file | `build-output.test.ts:38-40`, `ci.yml:210-216,226-234`, `package.mjs:287-292` | no extra chunks next to the entry; a second `.mjs` elsewhere under `ui/` is allowed by the host but not by any current test (untested) |

Through the backend API route instead: the existing channel is JSON + base64, 4 MiB cap, `mediaType: image/png` only, PNG-validated, key allowlist, frozen contract `scene-asset.v1`. Serving a GLB there requires a new contract (a new `scene-asset.v2` or a new contract name, because `mediaType` is `const: image/png` in the frozen v1, `contracts/VERSIONING.md` rules 4 and 6), a non-PNG validator, a new route allowlist, UI cache changes (`sceneAssetCache.ts:66`, `:53`), and a decision on `MAX_CACHE_ENTRIES`. The CSP of the host page is not documented in this repo; a `blob:` URL for models/textures works today for images (`createObjectURL`), but `fetch` of a blob URL and WebWorkers (Draco) are untested here.

#### D. Packaging

- `scripts/package.mjs`: builds in a clean clone (`npm ci` then `npm run build`, `defaultBuild` `:69-72`), tars every tracked file except `RELEASE_EXCLUDED = /^(?:(?:docs\/images|avatar-packs)\/|app-registry\.json$)/` (`:17`) and files matching `FORBIDDEN_RULES` (`:19-38`), plus the built `ui/dist/index.mjs`; fails unless `ui/dist` holds exactly `index.mjs` (`:287-292`). `REQUIRED_FILES` (`:16`) pins `LICENSE`, `requirements.txt`, `package-lock.json`, docs, the 4 icon PNGs, the 55 sheets, `ui/ultimates/manifest.json` and the summoning strip. Anything else tracked ships automatically, including `backend/specter_arena/specters/scene/*.png` and `backend/.../art/*.png`.
- A new `ui/models/*.glb` would be shipped by the tarball (not excluded) but is not in `REQUIRED_FILES`, so a missing file would not fail packaging; and Crew would answer 403 for it (above).
- Release branch: `scripts/release-branch.mjs` (`release-branch` CI job, non-required) builds the tree without root `package.json` and compares it with the tarball (`ci.yml:236-255`).
- Raster guard: `ui/dist` contains no raster (`build-output.test.ts:62-67`); `ui/` rasters are only the named list (`check-provenance.mjs:38-58,96`); backend art lives under `backend/specter_arena/specters/` (not `ui/`) and every tracked raster needs a sha256 row in `docs/provenance.md` (`:98-115`).
- Preview deploy (S3/CloudFront per PR): the preview harness does not copy `ui/ultimates` or `ui/summoning` into `ui/preview-dist`; a vite plugin serves them locally for dev and `vite preview`, with a regex that only matches `*-<phase>.webp`, `manifest.json` and the strip (`ui/vite.preview.config.ts:12-13,18-40`). A deployed preview shows the missing-art state by design (`:17-20`). A GLB would need a new regex there to work in e2e, and would be absent from deployed previews unless copied.

---
### 5. Fixture versus live data modes

- **How the app picks live data.** `ui/src/mount.tsx` takes no mode. Every API call goes through `useHostApi()` (`ui/src/host/useHostApi.ts:82-91`), which wraps `useAppApi()` from `@kirocrew/app-sdk`; `mode` is `'FIXTURE'` only when `client.sourceMode === 'FIXTURE'`, else `'LIVE'` (`:86`). The installed host's client has no `sourceMode`, so the release build is always LIVE. The choice is made by **module aliasing at build/test time**: Vitest aliases `@kirocrew/app-sdk` to `ui/fixtures/app-sdk.ts` (`ui/vite.config.ts:26`) and the preview build does the same (`ui/vite.preview.config.ts` `resolve.alias`). The library build does not alias it; it leaves `@kirocrew/app-sdk` external (`ui/host-modules.ts:10`). A third value, `RECORDED`, exists in the type (`SourceMode`, `ui/src/host/useSourceMode.ts:4`) and in copy (`ui/src/arena/copy.ts:93`), used by the diagnostic bundle.
- **Fixture SDK.** `ui/fixtures/app-sdk.ts` returns `{ sourceMode: 'FIXTURE', get, post }` (`:61`), enforces the manifest's permitted API paths using `ui/test-support/api-allowlist.ts` (reads `app.json` `permissions.api`, matcher `:6-18`), and routes to `*-bodies.ts` generators: `specter-bodies`, `scene-bodies` (`sceneAssetResponse`, `setSceneAssetsFailing`), `arena-scenarios`, `recap-bodies`, `data-bodies`, `monitoring-bodies`, `task-bodies`. Every file under `ui/fixtures/` and `ui/preview/` carries `SPECTER-FIXTURE-ONLY` and must not be imported from `ui/src/` (`AGENTS.md` Rules).
- **Preview harness.** `npm run build:preview` -> `ui/preview-dist/` (React bundled, FIXTURE banner from `fixtures/host-modules.ts` `FIXTURE_BANNER_TEXT`; `installHostModules()` stands in for the host import map). `ui/preview/main.tsx` registers real PNGs from `backend/specter_arena/specters/{scene,art}/*.png` via `import.meta.glob(... ?inline)` (`ui/fixtures/real-art.ts:4-5`) so the preview shows real art, and optionally renders `SummonGallery` with `?scenario=summon-gallery&frame=&hero=` (`:16-18`). The e2e tests run against `vite preview` on port 4173 (`playwright.config.ts:12-18`); the per-PR S3 preview uploads the same `ui/preview-dist`.
- **FIXTURE label rules.** `ModeBadge` always renders the mode: `LIVE`, `FIXTURE — demo data, not Crew activity`, `RECORDED — not live` (`ui/src/arena/ModeBadge.tsx:5-11`, copy `ui/src/arena/copy.ts:90-94`; doc comment: "A fixture arena is never unlabelled and never reads as live Crew activity"). It is used by `ArenaLive`, `ArenaListView`, `ArenaRecapView`, `RecapControls` and `lifecycle/DataView.tsx`. Memory note: the owner chose on 2026-11-30 to simulate shots on the preview build without a FIXTURE label for the Devpost video; that overrides `docs/submission/demo-script.md`, not the code. A new 3D scene must keep showing a mode label wherever it shows demo data.
- **Guards keeping fixtures out of release.** `npm run check:fixtures` (`scripts/check-fixtures.mjs`) scans `ui/dist` for `SPECTER-FIXTURE-ONLY`, `SPECTER-DIAGNOSTIC-ONLY` and any `__kirocrew_modules =` assignment (`:5-6,14,31-42`), and the backend runtime for imports of tests/fixtures modules (`:50+`); it also fails any release-manifest `permissions.api` entry other than `/apps/specter-arena/api/*` and `/api/agents`, and any `events` entry other than `slots:user` (`RELEASE_API_ENTRIES`, `RELEASE_EVENTS` `:9-10`; `scanEntries` `:98-129`). `build-output.test.ts:78-85` repeats the marker checks and also rejects `work-bodies`, `data-bodies`, `arena-scenarios`, `__specterFixtureCalls`. `npm run check:diagnostic` is the positive control (diagnostic bundle must carry its marker).
- **Diagnostic bundle.** `npm run build:diagnostic` -> `ui/diagnostic-dist/` from `ui/src/diagnostic/entry.tsx` (`ui/vite.diagnostic.config.ts:5-22`), same externals, marker `SPECTER-DIAGNOSTIC-ONLY`, never shipped (`package.mjs` forbids `ui/diagnostic-dist/`); components under `ui/src/diagnostic/components/`, with its own `build-output.test.ts`.
- **Recorded.** `tests/recorded/crew-0.12.0/` (README only) and `tests/recorded/crew-0.12.2/{s1-v0,s1-v1}-event-capture.json`: real event-frame captures validated offline by `npm run probe:check` (`scripts/check-recorded.mjs`); release code never reads them (`tests/recorded/README.md`). There is no recorded capture for 0.13.x or 0.15.0.
- **Where it matters for 3D.** Scene art in preview is real PNG data inlined by `?inline` into the preview bundle (hence the 6.9 MB `preview-dist` and Vite's >500 kB chunk warning); a GLB would need its own glob/registration in `real-art.ts` and a `scene-bodies.ts` response, otherwise the FIXTURE scene shows no model.

---
### 6. The two scratch clones (read-only; nothing modified)

Both are `_specter_fp14_scratch_*` clones in the owner's Crew workspace, branch `main`, HEAD `c2104dbe1d1786d354ae3d67439b735b9608dafb` ("FP-15 PR-B: release packager, README install section and stale text (#135)", Nov 18 2026), 18 days and many PRs behind main b37753c. No stashes. I ran only `git rev-parse`, `git status --short`, `git diff`, `git stash list`, `git log -1`, `diff` and file reads.

**`_specter_fp14_scratch_crew-integration`.** `git status --short`: ` M backend/specter_arena/proxy_auth.py`, ` M backend/specter_arena/specter_routes.py`, `?? backend/tests/test_proxy_auth_body_cap.py`. `git diff --stat`: 2 files, 46 insertions, 6 deletions. The diff moves `MAX_BODY_BYTES = 1_572_864` and `ASSETS_PATH` into `proxy_auth.py`, adds `_read_capped` (declared Content-Length check plus streamed byte count, returns None over the cap) and `_replayed` (a replay `receive()` so the handler re-reads the verified body), and makes `@signed` answer 413 `asset_too_large`/`body_too_large` before signature verification instead of `await request.body()`. The new test (148 lines, "`@signed` bounds the body it buffers before it checks the signature (FP-14-AC02)") drives raw ASGI with chunked frames. **Main already contains it**: `backend/specter_arena/proxy_auth.py:16-17` has the constants, `:110` `_read_capped`, `:127` `_replayed`, `:152-174` the use; `backend/specter_arena/specter_routes.py:14-15` imports `ASSETS_PATH` and re-exports `MAX_BODY_BYTES`; `diff` of `proxy_auth.py` lines 100-180 between main and the scratch shows no difference; `backend/tests/test_proxy_auth_body_cap.py` on main is identical to the scratch copy (`diff -q` silent). It landed as "FP-14 PR-A: backend hardening (#141)" (`git log -- backend/specter_arena/proxy_auth.py` shows `2a42571`). **Recommendation: leave untouched** (obsolete, zero value to FP-37; not a place to build on).

**`_specter_fp14_scratch_work-ledger`.** `git status --short`: `?? backend/tests/test_store_release_hardening.py` only; `git diff --stat` empty (untracked file, 173 lines). Docstring: "FP-14 release evidence for the work ledger: real-schema restore, a real lock, a 100-item walk. Test-time only." Five tests: restored backup keeps identity, specters, portraits and XP (`:32`); deleting or rebuilding observations never changes XP (`:69`); a backup taken before acceptance restores without the later award (`:86`); a second connection holding the write lock makes the store unavailable then recovers (`:111`); a hundred work items over twenty bots page in four requests inside a 2.0 s budget (`:137`). It imports the work-ledger helpers (`submit_and_accept`, `decide`, `make_work`, `list_work` from `backend.specter_arena.store`). **Main already has an equivalent file with the same name** (`backend/tests/test_store_release_hardening.py`, present in the main checkout; introduced by FP-14 PR-A #141 and later edited, `git log` lists `2a42571`, `f586a02`, `a496ac2`); the two differ (first diff hunk: main imports only `PNG`, the scratch also `PROFILE`), consistent with main's copy having been adapted when manual specters/portraits were removed in FP-16. **Recommendation: leave untouched.**

Neither scratch clone carries anything FP-37 needs; the migration baseline is the main checkout.

---
### 7. Known gaps that would hamper the migration

1. **Bundle cap has 1,232 chars of headroom (0.32%).** `build-output.test.ts:9,59`, measured 378,768 chars. Any Three.js import breaks the `build` and `test`/`coverage` jobs. The cap has been raised before by editing the constant and its comment (history in `:8`), but a Three.js core is far larger than that history (the largest earlier jump was about 20-30k), so this is a **design decision, not a tweak**: raise the cap by a large amount, or lazy-load Three from a separate file. Lazy-loading is blocked by the single-file guards (`build-output.test.ts:38-40`, `ci.yml:210-216`, `package.mjs:287-292`) and by the host import map having no `three`.
2. **Installed host rejects `.glb`/`.gltf`/`.bin`/`.ktx2`/`.wasm` under `ui/`** (`routes_static.py:45-60,435-437`, host 0.15.0), 8 MiB per file, 8 concurrent, `no-cache` revalidation. The backend JSON route is PNG-only with a frozen contract (`scene-asset.v1` `mediaType` const `image/png`). Either path needs new work and a host-version decision. Not verified live; read from source only.
3. **Repo's host knowledge stops at 0.13.1.** Installed Crew is 0.15.0 (`kirocrew --version`); `docs/compatibility/` has 0.12.0/0.12.2/0.13.0 records; `host-facts.json` `hostVersion` is `0.12.0`; the 0.13.0 record is "Source reading, not live-proven" with the owner sitting skipped. `minKiroCrewVersion` stays 0.12.0. Which React version the host's import map supplies (`mount.tsx:3-6` says "not pinned here"; repo pins 18.3.1 for types) is not confirmed for 0.15.0, relevant to `@react-three/fiber` choices (react-three-fiber v9 needs React 19; v8 supports 18).
4. **Stale steering and docs.** `.kiro/steering/tech.md:9` says "Kiro Crew 0.12.2 ... see `docs/compatibility/crew-0.12.2.md`" while `docs/release/install.md:21` says the RC-4 host is 0.13.1. `.kiro/steering/product.md:7,11,15` says progress comes from "human-accepted outcomes", "work items that the user accepts", "only a human click does", while the code and release docs use automatic credit (`app.json` highlight "XP is credited automatically when a task ends cleanly", `docs/release/install.md:113` "Tasks and XP are automatic") and `build-output.test.ts:8` records the Work tab and manual-acceptance UI were deleted in FP-22. `docs/release/install.md:44` and `docs/release/oa-5-runbook.md:157` still say `ui/dist/index.mjs` is "about 321 kB"; it is 378.8 kB now. `ci.yml:15` comment says 13 jobs; the file has 15 (13 required + 2 optional) per `docs/development/adapters.md:17`. Memory note: the stored "9 required checks" belongs to another repo.
5. **Shared-file serialisation.** `AGENTS.md` allows one open PR at a time for root `package.json`/`package-lock.json`, `ci.yml`, `infra/package*.json`, `backend/uv.lock`, `requirements.txt`. Adding `three` (or any dependency) takes that lock. The repo has `check:lock` requiring linux-x64 glibc optional binaries (macOS-generated lock risk, `scripts/check-lock.mjs`), and `npm ci` already reports 4 audit vulnerabilities (3 moderate, 1 critical, in devDependencies) and an `fsevents` install-script warning (`allowScripts`), which a new dependency must not worsen. Root dependency changes affect a registry install that runs `npm install` and `npm run build` on the user's machine (`.kiro/steering/tech.md` "Constraints from the host").
6. **No WebGL in the test stack.** Vitest runs in jsdom (`ui/vite.config.ts:24`), which has no WebGL; coverage thresholds are 90% lines/branches on `ui/src/**` (`:31-34`). CI e2e is Playwright Chromium via `vite preview` (`playwright.config.ts`); headless WebGL support (SwiftShader) was not tested here. Three.js code needs thin, mockable seams or coverage exclusions (an exclusion edit is another shared-file change).
7. **Single-owner contract rules.** `scene-asset.v1` and the heroes/specters contracts are FROZEN with owners (`contracts/OWNERS.md:31`); `check:schema` enforces case files, owner table and spec-id registry (`package.json:27`). A new 3D asset contract needs a new schema, cases, owner row and spec ids in the same PR.
8. **Flaky test.** `tests/e2e/specters.spec.ts:466` ("FP-24 Attack hits the practice target...") is the reported flake; it is a Playwright test and was not run in this session, so I have no observed failure of my own. It is timing-based (probes `.sa-hero.sa-is-attack`, `.sa-minion.sa-is-hit` with `page.evaluate` at `:467-470`), the same Attack/Cast/Ultimate surface a 3D stage would replace. All 3,120 vitest tests passed on this run.
9. **Teardown/mount model.** Arena and Specters unmount on tab switch (`ObservatoryPage.tsx:293-308`), while Roster stays mounted. A persistent WebGL context needs hoisting or acceptance of context re-creation (browser limits on live WebGL contexts apply; not tested here).
10. **Performance guards exist only for 2D.** `ui/src/arena/perfShape.test.tsx`, `pollBytes.test.tsx`, `minionSize.test.ts` and `MAX_HELD_HEROES = 8` (`ultimateAssets.ts:7`) encode the current budgets; nothing measures GPU memory, frame time, or model download size.
11. **Raster rules block texture formats.** A texture as `.png/.webp/.jpg` under `ui/` fails `check-provenance` unless named in the allowlist and given a sha256 row (`check-provenance.mjs:47-58,96-115`); as `.ktx2`/`.basis` it is refused by the host; inside `ui/dist` any quoted `*.png|jpg|webp` string fails `build-output.test.ts:66`.
12. **Preview deployment lacks `ui/` art.** Deployed per-PR previews do not include ultimates or summoning (`vite.preview.config.ts:17-20`); any 3D asset served from `ui/` has the same blind spot unless the plugin and upload are extended (the S3/CDK infra change is an AWS/owner decision per `AGENTS.md`).
13. **Hall of Legends** has no code, schema, route, or contract anywhere; the only artifacts are the two files in `~/Downloads` (section 3). Kit CSS import and `preview.png` conflict with repo rules (section 3).
14. **`SOURCE_MAP.md` not consulted**, per instructions; I made no contradiction checks against it, so none are flagged.

#### Items I could not confirm
- Whether Crew 0.15.0's import map supplies React 18 or 19 (not read).
- Whether headless Chromium in CI renders WebGL; Playwright was not run here.
- Whether `GLTFLoader` accepts a `.json` URL for glTF through the Crew static route (host side allowed, loader behaviour untested).
- Host page CSP effect on `blob:` model URLs and Web Workers (not read from the repo; host code not exhaustively searched).
- The remaining unread parts of `ui/src/specters/assetCache.ts` and `useAsset.ts`.

#### Verification notes
Commands were run in the repo clone on 2026-12-14 about 21:50 MST; logs at `/tmp/fp37b_*.log` and `/tmp/fp37b_results.txt`. The runs created only git-ignored artifacts: `node_modules/`, `backend/.venv`, `ui/dist/`, `ui/preview-dist/`; `git status --short` printed nothing afterwards. `/tmp/hk` holds an extracted copy of the Hall of Legends kit (read-only inspection).
