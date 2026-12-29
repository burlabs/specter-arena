# Scene frame: the renderer seam (FP-42, roadmap T05)

Later batches add renderers (the 3D view, props, actors) against this contract. They do not read Crew, they do not copy the scene model, and they do not change the 2D screens.

## The three concerns and who owns each

| Concern | Owner | Files |
|---|---|---|
| Reading and projecting canonical data | `SceneModel` and its inputs (roster, Specters, XP read state, tasks, recap frames). Pure; imports no renderer. | `ui/src/arena/sceneModel.ts`, `recapFrames.ts`, `abilityEligibility.ts` |
| Presentation choreography | The exchange planner (decorative combat, the one next-event timer), the summon plan, level-up and cue hooks. | `exchangePlanner.ts`, `useArenaExchanges.ts`, `summoning.ts`, `useSummoning.ts`, `useArenaScene.ts` |
| Painting pixels | A renderer: the 2D `BattlefieldScene.tsx` (default and fallback), or a canvas renderer. | `BattlefieldScene.tsx`; `ui/src/spike/` for the Three.js developer panels |

The seam between them is `ui/src/arena/frame/`. Rules:

- The domain model and `ui/src/arena/` never import `three`. `ui/src/arena/frame/sourceGuards.test.ts` scans the production tree for it.
- A renderer never polls Crew and never calls the backend. It receives frames.
- The exchange planner stays the authority for decorative combat. The frame passes its `ExchangeSnapshot` through untouched.
- Task credit and XP come only from the application's recorded facts. No renderer interface carries a credit, XP or reward value or command, and no frame key does (a test walks a built frame).

## `ArenaSceneFrame`

A read-only presentation adapter, not a store. `buildSceneFrame` (`frame/sceneFrame.ts`) copies or derives every field from existing sources.

| Field | Source | Notes |
|---|---|---|
| `specters[]` | `SceneModel.specters` | Keyed by `bindingId`. One entry per Bot, so two Bots wearing one hero stay two entities. Carries `heroId`, `condition`, `engagedTaskIds`, `level` and `levelReading` (the level the app already read), `abilities` (the FP-40 `resolveAbilities` result for the frame's mode), `placement`, `summon`, `motion`. |
| `tasks[]` | `SceneModel.enemies` | Keyed by task id. The legacy `workId` field of the model holds the task id and keeps that meaning; the frame calls it `taskId`. |
| `mode` | the Arena | `live`, `recap` or `practice` (the same type as the FP-40 `EligibilityMode`). |
| `sourceAsOfMs` | the model's `asOfMs` | The polled or recorded time of the data. Never an animation time. |
| `clockMs` | the mode's clock | The clock reading when the frame was built. Never a recorded time. |
| `selection` | `ArenaSelection` | `{kind: 'specter', bindingId}` or `{kind: 'work', workId}`. `selectionOfEntity(frame, id)` and `entityOfSelection(selection)` convert to and from the single id a renderer reports. |
| `exchanges` | `ExchangeSnapshot` | The planner's own snapshot, same reference. |
| `cues[]` | `PresentationCue` | Without the cue's value. |
| `specters[].placement`, `tasks[].placement` | `useScenePlacement` | Map-normalised points (0 to 1) on the 2D map: FP-27 fixed hero spots and FP-24 minion-beside-hero fans. `map` gives the painting's size so a renderer can convert. |
| `generation` | the generation gate | See below. |
| `animate` | the Arena's motion gate | False for reduced motion, a hidden tab, a pause or a paused collector. |

The camera (zoom and pan) is not in the frame. It depends on the container and each renderer owns its own (the 2D scene's `createSceneTransform`, the blockout's `blockoutCamera.ts`).

## Placement

`useScenePlacement` (`ui/src/arena/useScenePlacement.ts`) is the one owner of hero spots, fan seats and task slots, with the memory that keeps them stable. `ArenaLive` and `ArenaRecapView` call it once and hand the result to `BattlefieldScene` (its `placement` prop) and to the frame. `BattlefieldScene` still computes its own placement when it is not given one, which keeps it usable alone. Both draw the same spots (`arenaFrame.test.tsx` compares the DOM positions with the frame).

## The animation clock

`frame/animationClock.ts`. No timer, no per-actor timer: a renderer runs one frame loop and reads `clock.nowMs()` each frame.

| Mode | `nowMs()` | `atEvent(x)` |
|---|---|---|
| live | monotonic elapsed time since the clock was anchored; never goes backwards | an event's wall-clock start minus the wall-clock reading taken at the anchor, so a wall-clock jump never moves an animation |
| recap | the FP-30 playback cursor (`useRecapPlayer`) | the timeline's own `sourceToPlay` |
| practice | an isolated monotonic clock from zero | the offset itself |

Source timestamps stay on `sourceAsOfMs` and on the events. The planner keeps its single next-event timer.

## The presentation generation token

`frame/presentationGeneration.ts`. The gate's generation moves when the mode or target changes (`live:arena`, `recap:<period>:<from>`), and when the Arena unmounts. `guard(callback, generation?)` returns a callback that does nothing once the generation has moved. A renderer wraps its callbacks with `guardCallbacks(callbacks, gate)` when it starts, so a late click or lifecycle report from a scene that is gone is dropped.

## Renderer callbacks

`frame/rendererContract.ts`: `onSelect(entityId | null)` (a `bindingId` or a task id) and `onLifecycle('ready' | 'lost' | 'disposed')`. Nothing else. The blockout panel (FP-44) now changes the app's selection through `PublishedScene.select`, wrapped in `gate.guard`, so one entity shows selected in the canvas, the rail, the List, the inspector and the minimap. Only spike code calls it. A renderer that acts on a pick must wrap its callbacks.

## How a renderer gets its frame

`useArenaSceneFrame` (called by `ArenaLive` and `ArenaRecapView`) publishes the mounted Arena's scene through `frame/framePublisher.ts`: `publishedScene()` returns `{ frame(), clock, gate, select }`, `subscribeScene` notifies when it changes, and it is null when no Arena is mounted. `frame()` builds the frame on first call, so the default 2D app builds nothing. The publisher holds the latest scene only; it is a hand-over point, not a state store.

Switching renderers cannot duplicate collectors, rewards, actors or replay state: the collector poll, the planner, the summon plan and the recap player live in the Arena and exist once. A renderer holds none of them and is destroyed with its panel.

## The renderers today

- 2D `BattlefieldScene.tsx`: default and fallback. Unchanged to the eye; it takes its placement from the shared hook.
- Three.js spike panel (`ui/src/spike/ThreeSpikePanel.tsx`) and blockout panel (`ui/src/spike/blockout/BlockoutPanel.tsx`): developer panels in a spike build behind the run-time flag. Both read the published frame. The spike draws one cube per Bot and task on its small ground; the blockout draws a gold cylinder per Bot and a blue cube per task at the frame's map position, beside its four fixture cones.
- Practice (the Roster profile stage) has no scene. `practiceClock` and the `practice` mode are ready for the day it does.

## Adding a renderer

1. Read `publishedScene()` (or call `buildSceneFrame` in a test) and draw `frame()` on each change; read `clock.nowMs()` in your single frame loop.
2. Report picks through `guardCallbacks(callbacks, scene.gate)`.
3. Keep `three` (or any renderer library) under `ui/src/spike/` until a batch moves it behind a lazy boundary; the production bundle must stay free of it (`ui/src/build-output.test.ts`).
4. Do not add a credit, XP or reward value to a frame field or a callback.
