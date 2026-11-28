# FP-31 Signature Ultimates: design

## Shape

- `ultimateTiming.ts` and `ultimateManifest.ts` hold the per-hero phase table, frame counts, anchors and names. A node test compares them with `ui/ultimates/manifest.json` and the pixel size of all 55 files.
- `ultimateAssets.ts` is the loader: `Image` objects, no `fetch`, no blob URL, 4 heroes held, 2 loading, a failed hero retried once after 60 s. A hero that is playing is touched so it is not the one dropped. Dropped images are left to the browser; clearing their `src` was measured and made memory worse.
- `exchangePlanner.ts` gains the `ultimate` kind in `build` and `snapshotOf` (impact at charge + launch + flight, hero gesture to charge + launch + 160 ms, layer to the end of dissipate), the per-Specter `Rotation`, `chooseKind`, `eligiblePairs`, `ultimateWarmList` and the absorb rule. There is still one scheduler and one clock.
- `UltimateLayer.tsx` draws five sheets per Ultimate from the snapshot, inside `.sa-arena-stage` (so it follows zoom and pan), at z-index 5 above the strike layer. Its animations are measured from the planner's start time at mount, so the impact lines up with the minion hit even when React mounts the layer late.
- `StrikeLayer.engagementVector` is the one place the source-to-target arithmetic lives; the bolt and the Ultimate both use it.
- `useArenaExchanges(model, enabled, rises, holdUntil?)` merges the loader's ready and failed sets into the planner input and warms the heroes `ultimateWarmList` names (at most two, due within 6 s).

## Shared contract with FP-32

`/Users/ericjeffers/.kiro/crew/workspace/specter-program/handoffs/FP-31-32-shared-contract.md` (SC-1 to SC-7). FP-31 owns the scheduler; FP-32 only fills `holdUntil`. SC-6: the sheets use the host's static route, not `scene-asset.v1`; proved live in a throwaway Crew home.

## Known limits

Memory grows with the number of distinct heroes that need an Ultimate within a few minutes (see `docs/release/evidence-checklist.md` section 11). The kit's impact sheets have a hard flat top edge on the painted explosion; that is in the supplied art.
