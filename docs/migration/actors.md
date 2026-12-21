# Hybrid actors in the 3D blockout (FP-44, roadmap T09)

Spike build only, behind the run-time flag. The shipped 2D Arena is unchanged. Code: `ui/src/spike/blockout/actors/`.

## What an actor is

An approved sprite PNG on a camera-facing plane. It is a billboard stand-in, not a rigged 3D character. Art comes through the existing `GET /api/scene-assets/{key}` route and `sceneAssetCache.ts` (sha256 pinned in `scene_art.py`); nothing is regenerated.

| Part | Rule |
|---|---|
| Plane | Faces the fixed FP-39 camera exactly (local x = screen right, y = screen up). Never edge-on. Sits `DEPTH_BIAS` (0.4) toward the camera so the strip below the anchor does not dip into rising ground. |
| Colour | `MeshBasicMaterial` (no lighting), texture in sRGB, premultiplied alpha, no tone mapping. No tint, no grey disc. |
| Anchor | Applied once, as the plane's pivot (`pivotOffset`): the anchor point of the image is the origin of the visual layer. Heroes use `HERO_ANCHORS`; minions use the `transform-origin` in `arena.css` (patchling 0.53/0.90, patchbrute 0.56/0.90). No auto-centring, no second anchor. |
| Size | Hero plane = 44 px / 1672 px x 100 units, about 2.63 units. Minions use the 2D px sizes the same way. |

## Root and visual layer

`root` (ground contact) is moved only by FP-43 route motion. `visual` (child of root, origin at the anchor) carries idle bob, attack/hit squash and the minion mirror, so none of them can move the ground anchor. Documented anchors are children of `root`: the head anchor is the top of the sprite box along screen up. Bot-name labels (FP-29) and the XP cue marker (FP-37) are DOM overlays that follow the head anchor, not the image bounds.

## Facing

A minion mirrors inside `visual` (scale x = -1 about the anchor) to face the Bot it is engaged with on screen; with no opponent it faces left, as in 2D. Specter art is never mirrored.

## Depth and foliage policy

Sprites do not write depth (`depthWrite: false`) and test it, so opaque scenery in front hides them and a transparent corner never hides anything. Future foliage (T10 onward) must be alpha-tested cut-outs, not blended quads, so a canopy never blocks a sprite with transparent pixels. The selection ring ignores depth, so a selected actor behind a blocker can still be found.

## Fallback

A missing or failed asset leaves the actor on a labelled placeholder (the FP-43 cylinder or cube, label in a dashed box). Each key is requested once and its state is remembered, so an actor swaps once and never flickers.

## Dev query flags (spike preview only)

`?actorheroes=reeve,reeve` or `all` dresses the panel's Bots in those heroes, for screenshots. It changes the panel's copy of the frame only.
