# Hybrid actors in the 3D blockout (FP-44, roadmap T09)

Spike build only, behind the run-time flag, except the one seam named under Selection. The shipped 2D Arena is unchanged. Code: `ui/src/spike/blockout/actors/`.

## What an actor is

An approved sprite PNG on a camera-facing plane. It is a billboard stand-in, not a rigged 3D character. Art comes through the existing `GET /api/scene-assets/{key}` route and `sceneAssetCache.ts` (sha256 pinned in `scene_art.py`); nothing is regenerated.

| Part | Rule |
|---|---|
| Plane | Faces the fixed FP-39 camera exactly (local x = screen right, y = screen up). Never edge-on. Sits `DEPTH_BIAS` (0.4) toward the camera so the strip below the anchor does not dip into rising ground. |
| Colour | `MeshBasicMaterial` (no lighting), texture in sRGB, premultiplied alpha, no tone mapping. No tint, no grey disc. |
| Anchor | Applied once, as the plane's pivot (`pivotOffset`): the anchor point of the image is the origin of the visual layer. Heroes use `HERO_ANCHORS`; minions use the `transform-origin` in `arena.css` (patchling 0.53/0.90, patchbrute 0.56/0.90). No auto-centring, no second anchor. |
| Size | Hero plane edge = 3.08 units (calibrated, below). Minions keep the 2D hero-to-minion pixel ratio (patchling 36.4 px x size class, patchbrute 34 px, against a 44 px hero). |

## Root and visual layer

`root` (ground contact) is moved only by FP-43 route motion. `visual` (child of root, origin at the anchor) carries idle bob, attack/hit squash and the minion mirror, so none of them can move the ground anchor. Documented anchors are children of `root`: the head anchor is the top of the sprite box along screen up. Bot-name labels (FP-29) and the XP cue marker (FP-37) are DOM overlays that follow the head anchor, not the image bounds.

## Facing

A minion mirrors inside `visual` (scale x = -1 about the anchor) to face the Bot it is engaged with on screen; with no opponent it faces left. The 2D Arena no longer mirrors minions: there they always face right, as the Specters do. Specter art is never mirrored.

## Depth and foliage policy

Sprites do not write depth (`depthWrite: false`) and test it, so opaque scenery in front hides them and a transparent corner never hides anything. Future foliage (T10 onward) must be alpha-tested cut-outs, not blended quads, so a canopy never blocks a sprite with transparent pixels. The selection ring ignores depth, so a selected actor behind a blocker can still be found.

## Fallback

A missing or failed asset leaves the actor on a labelled placeholder (the FP-43 cylinder or cube, label in a dashed box). Each key is requested once and its state is remembered, so an actor swaps once and never flickers.

## Scale calibration (measured)

The 2D hero image is a fixed pixel size, so its share of the map moves with the window. Measured in the spike preview (hero image over the `Arena map` group, `tests/e2e/threejs-actors.spec.ts` A8): 1920 px window 40.5 / 1412 = 2.87 units, 1440 px 40.5 / 1316 = 3.08, 1024 px 40.5 / 968 = 4.18, 390 px 27.3 / 350 = 7.79. The native size (44 px on the 1672 px map) is 2.63. The blockout uses the 1440 px desktop fit: **3.08 units for the hero's square plane**. The figure fills 0.81 of the square (alpha bounding boxes of the 11 hero sprites: 0.78 to 0.84 tall, feet at 0.898, matching the 0.90 anchor), so a hero stands about **2.5 units tall**. Later models (T16 to T19) target 2.5 units of figure height with the ground-contact pivot at the feet; this replaces the 2.6 estimate in `asset-contracts.md` section 4.2.

## Picking and selection

- Each actor has an invisible plane proxy on its own three.js layer (`PICK_LAYER`), keyed by `bindingId` or task id, as wide as the nav click shape (0.9 Bot, 0.8 task) and 0.8 of the sprite edge tall from the ground. The camera never draws that layer and the picking ray reads only it, so scenery, effects, the dev pillar and a sprite's alpha never decide a pick. Where proxies overlap, the one nearer the camera wins.
- A press that moves under 5 px is a click and picks; a larger move pans and never picks (`gesture.ts`).
- **Seam change.** FP-42 decided spike picks do not change the app's selection. FP-44 reverses that so one entity shows selected everywhere. `PublishedScene` (`frame/framePublisher.ts`) now carries `select(selection | null)`, which `ArenaLive` and `ArenaRecapView` fill with their own `setSelection`. Only the spike panel calls it, through `scene.gate.guard`, so it exists only in a spike build with the flag on; the 2D app never calls it and its behaviour is unchanged. The selected entity then shows in the 2D rail or tray, the List, the inspector, the canvas ring and the minimap dots, in live and recap.
- Keyboard: the canvas takes focus (`tabIndex` 0). Enter or Space hands focus to the selected entity's button in the rail tray, the rail or the List (`handoff.ts`); Escape clears the selection. A polite live region names the selection. The camera buttons stay the keyboard path for the view.

## Conditions

A Bot with `condition: 'unknown'` is drawn at 0.85 opacity (the 2D coverage-unknown treatment). A defeated task is drawn at 0.8 opacity and tilted 8 degrees. Paused, hidden or reduced-motion frames (`frame.animate` false) draw the rest pose.

## Dev query flags (spike preview only)

`?actorheroes=reeve,reeve` or `all` dresses the panel's Bots in those heroes. `?depthprobe=1` stands an opaque pillar in front of the first Bot. `?actorground=light` paints a pale ground. `?actorart=none` makes every art request fail. They change what the panel draws, never the published frame.
