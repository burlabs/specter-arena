# FP-31 Signature Ultimates: design

## Shape

- `ultimateTiming.ts` and `ultimateManifest.ts` hold the per-hero phase table, frame counts, anchors and names. A node test compares them with `ui/ultimates/manifest.json` and the pixel size of all 55 files.
- `ultimateAssets.ts` is the loader: it fetches a hero's five sheet files (same origin, the page's `connect-src 'self'`), checks once that each decodes, and keeps only the encoded files, about 1.1 MB a hero; 8 heroes held, 2 loading, a failed hero retried once after 60 s. A hero that is playing is touched so it is not the one dropped, and a dropped hero's files are let go. `ultimateBitmapOf` decodes a fresh `ImageBitmap` of one sheet for a playing Ultimate (FP-31 PR-C). The loader used `Image` objects before: Chromium keeps the decoded pixels of every `Image` it has decoded, with a new copy each time an evicted hero is loaded again, and gives none of it back without memory pressure (1,551 MB of growth in 300 s with twelve working bots).
- `exchangePlanner.ts` gains the `ultimate` kind in `build` and `snapshotOf` (impact at charge + launch + flight, hero gesture to charge + launch + 160 ms, layer to the end of dissipate), the per-Specter `Rotation`, `chooseKind`, `eligiblePairs`, `ultimateWarmList` and the absorb rule. There is still one scheduler and one clock.
- `UltimateLayer.tsx` draws five sheets per Ultimate from the snapshot, inside `.sa-arena-stage` (so it follows zoom and pan), at z-index 5 above the strike layer. Its animations are measured from the planner's start time at mount, so the impact lines up with the minion hit even when React mounts the layer late. Each sheet is a canvas (`bitmaprenderer`) inside a one-frame window that clips it, stepped by CSS `steps()`. A sheet's copy is decoded when the phase before it starts (the charge sheet and the launch sheet at mount) and the canvas is emptied when its own window ends; both moments are the sheet windows' own `animationstart` and `animationend`, so an Ultimate holds two decoded sheets at a time and no timer is added. A copy that arrives late shifts its frame clock back by the time since the sheet mounted.
- `StrikeLayer.engagementVector` is the one place the source-to-target arithmetic lives; the bolt and the Ultimate both use it.
- `useArenaExchanges(model, enabled, rises, holdUntil?)` merges the loader's ready and failed sets into the planner input and warms the heroes `ultimateWarmList` names (at most two, due within 6 s).

## Shared contract with FP-32

`/Users/ericjeffers/.kiro/crew/workspace/specter-program/handoffs/FP-31-32-shared-contract.md` (SC-1 to SC-7). FP-31 owns the scheduler; FP-32 only fills `holdUntil`. SC-6: the sheets use the host's static route, not `scene-asset.v1`; proved live in a throwaway Crew home.

## Known limits

Memory grows with the number of distinct heroes that need an Ultimate within a few minutes (see `docs/release/evidence-checklist.md` section 11). The kit's impact sheets have a hard flat top edge on the painted explosion; that is in the supplied art.
