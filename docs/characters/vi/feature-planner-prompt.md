# Feature-planner prompt — Vi, Keeper of Lost Things

You are the feature planner for `burlabs/specter-arena`. Plan the additive integration of **Vi**, a crow-influenced variant of the original Kiro specter, as the twelfth hero. Produce an implementation-ready, cross-component design and sequenced work packages for the coder. Do not implement the game feature before the design review. The separately requested asset-import commit may be completed first.

## 1. Orient using the actual repository

Read `AGENTS.md`, `CONTRIBUTING.md`, `docs/development/adapters.md`, `docs/architecture/component-index.md`, `spec/index.md`, and the relevant `.kiro/specs/` files. Use the configured planning SOP, spec source and tracker. Inspect current HEAD and open work before allocating an FP number; do not assume the next number or overwrite another session's specs.

The handoff was researched against `fff5616c6502704161546fa53f827473f932534c`. Re-read current code rather than treating that snapshot, comments, or historical plans as current implementation. Discover the affected files and cite them in the plan.

Read this folder's `README.md`, `character-brief.md`, and `asset-manifest.json`. The approved image is the final visual authority. Earlier tall-plume, wide-wing, ornate-mask and ear-disc variations are rejected. Do not reopen that design decision.

Respect the planner's one-question-at-a-time rule. Research first, use the decisions already provided, and ask at most one focused question only for a genuinely unresolved material decision. Do not ask for Vi's name, motif, appearance, artwork selection or repository again. Use explicitly labelled recommendations for tunable animation timings and scope choices.

## 2. Resolve the asset-import prerequisite honestly

The draft handoff PR initially contains documentation and hashes only. Its PNG upload was not completed from the chat environment. Check the actual branch tree; do not infer file existence from a manifest or README.

The companion `vi-coder-handoff.zip`, provided in the originating chat, includes the three exact PNG exports and `vi-assets.patch`. On the handoff branch, apply that binary patch, append the provided provenance addendum once, verify SHA-256 and PNG dimensions, run the relevant repository checks, then commit and push those asset-only changes to the same draft PR. Follow `README.md` for the exact import commands. Do not commit the source master or a ZIP into the repository. Do not open a duplicate asset PR. If the companion package is unavailable and the PNGs are still missing, report the missing artifact as a blocker; never regenerate a substitute.

The PNGs are staged for review under `docs/characters/vi/assets/`, not registered as a hero. During the approved implementation, move them byte-for-byte to the established runtime paths:

| Staged file | Runtime destination |
|---|---|
| `hero-vi-sprite.png` | `backend/specter_arena/specters/scene/hero-vi-sprite.png` |
| `vi-portrait.png` | `backend/specter_arena/specters/art/vi.png` |
| `hero-vi-thumbnail.png` | `backend/specter_arena/specters/scene/hero-vi-thumbnail.png` |

Update provenance paths when moving files. Avoid redundant tracked copies. The manifest records exact bytes, dimensions, source crops and hashes. Preserve alpha, transparent margins, composition and the original pixels. No redraw, regeneration, palette change, mirrored source export, extra accessory, or automatic background removal. The 512-pixel sprite, 256-pixel portrait and 96-pixel thumbnail have different framing; do not apply a portrait crop to the sprite.

## 3. Fixed character identity

- Stable ID and portrait slug: `vi`. Display name: `Vi`, pronounced Vee.
- Lore title: **Keeper of Lost Things**. Epithet: **Small wings, a very long memory**.
- Appearance: compact charcoal crow helmet with low swept-back side plates and restrained purple inset accents; pale lavender ghost face; two black oval eyes; folded dark feather mantle; dark scarf; silver buckle and hanging ring. Soft, rounded, matte 3D-like rendering matching the supplied Reeve reference. No tall feathers, ornate cream crest, ear discs, oversized spread wings, human anatomy, bird legs or new facial features.
- Personality: watchful, mischievous and fiercely loyal; remembers kindness, returns lost objects and leaves gifts rather than announcing affection.
- Backstory: the bell-tower ghost learned flight to rescue the missing crow; the bent silver ring was its first gift. Preserve the full story and relationships in `character-brief.md`. New lore is proposed content, not a claim about already-shipped game canon.
- Narrative trait: **Crow Memory**, recollection of encountered things, not omniscience and not an extra progression slot.

Use the candidate short profile in `character-brief.md`, validate it against the actual field limits, and keep the long story out of short validated fields. Decide explicitly where long lore belongs; retaining it in documentation is preferable to an unapproved backend contract expansion.

## 4. Ability and motion direction

Use the existing slot progression, verified against current code:

| Slot | Level | Proposed Vi ability | Intent |
|---|---:|---|---|
| Attack | 1 | **Quill Dart** | One compact ink-violet feather strike and a small feather impact burst. |
| Cast | 2 | **Slipstream** | Local rise, bank and settle, with an updraft/feather wake toward the existing target. |
| Ultimate | 5 | **Murder of Echoes** | A leading crow-shaped echo and coordinated flock, one readable impact, then a homeward feather arc. |
| Exalted Ultimate | 10 | **Murder of Echoes: The Unforgotten Sky** | A large translucent crow outline, silver-ring motif, bounded descending strike and rising feathers. Deferred until supported and approved. |

Only static artwork exists. There are **no** Vi body animation sheets, ultimate sheets, audio assets, separated wing layers or rigged model in this handoff. Do not list them as delivered, fabricate URLs, silently reuse another hero's ultimate, or claim articulated flapping from a single static PNG.

Recommend a staged delivery: static roster integration and modest presentation-only idle/attack/cast effects first; signature-ultimate art/effects and verification as a separate explicitly scoped batch. Define truthful per-hero capability/asset-readiness handling. The baseline has a global implemented-abilities default; plan the narrowest safe extension rather than disabling other heroes' abilities or marking Vi's missing assets as available. Keep Exalted unimplemented unless that separate work is approved and completed; never enable it globally just for Vi.

For future ultimate assets, inspect the current manifest and loader. At the baseline, the five phases are charge/launch/flight/impact/dissipate, each frame is 512 x 384, frame counts are 8/6/12/10/8, and the flight loop uses 24 fps. Treat these as constraints to reverify, not permission to invent sheets or change all heroes' timing.

Flight must be a local visual offset/tilt above the existing placement or navigation root, with a stable ground shadow and a return to the original pivot. Do not introduce world-space flight navigation, obstacle bypass, invulnerability, damage, new AI agents or gameplay state. Respect reduced motion and pause. Implement what the static source can honestly support; separately scope any new artwork requirement.

## 5. Research by existing component ownership

Use the existing five component boundaries. Parallel research may be delegated where supported, but synthesize one plan and one shared-file ownership schedule.

**specter-identity:** Inspect `backend/specter_arena/specters/heroes.json`, `heroes.py`, `bundled.py`, `scene_art.py`, service/boot/assignment code and their tests. The baseline loader requires exactly eleven heroes and validates unique IDs, slugs, keys and text lengths. Plan a coordinated additive expansion; a JSON append alone is insufficient. Register the portrait and both scene assets using their exact hashes and existing routes, caches and failure behavior. Preserve existing asset IDs.

**experience:** Inspect `ui/src/contracts/types.ts`, `ui/src/specters/heroes.ts`, `abilitySlots.ts`, profile/showcase/practice/assignment/roster consumers, `ui/src/arena/heroCombat.ts`, `HeroEffects.tsx`, `abilityEligibility.ts`, ultimate manifests/loaders/timing, rotation/planner code, styles and tests. Find all exhaustive `HeroId` maps. Define unknown/new-hero fallbacks without masking missing registrations. Measure a Vi anchor from this exact sprite and verify it visually; do not copy Reeve's or Poly's pivot or claim `[0.5, 0.9]` is calibrated. Apply the pivot once and prevent mirroring from reversing the intended target direction.

**crew-integration:** Inspect the host routes, packaging and existing fixture harness. Vi is a selectable hero appearance, not a new bot or agent. No new app permissions, remote asset fetches, agents or host grants. Read `avatar-packs/README.md`, index/generator/tests and `ui/src/specters/avatarPack.ts`; explicitly scope a matching optional avatar pack or a graceful unavailable state rather than shipping a broken download link. Do not auto-install or assign a pack.

**work-ledger:** Confirm identity changes do not alter bindings, historical records, task facts, observed credit, XP, levels, collection, approvals or progress. Inspect persistence constraints and frozen contracts before proposing schema changes. Identify necessary approval/versioning work, if any; never quietly relax validators or rewrite existing bindings.

**delivery:** Inspect all hero enums/contract fixtures/spec registry, raster and source-master rules in `scripts/check-provenance.mjs`, `docs/provenance.md`, package/release checks, avatar-pack tests and fixture boundaries. Update only current invariants that really need to change from eleven to twelve. Do not blanket-replace numbers in historical docs or weaken hash allowlists. No dependency, shared manifest, CI or permission changes unless justified through the repository's approval path.

Read `docs/migration/MIGRATION_BASELINE.md`, `MIGRATION_STATUS.md` and `docs/migration/actors.md`. The baseline contains a Three.js spike with approved 2D sprites on camera-facing planes. Do not confuse it with a released rigged-character renderer. Assess Vi compatibility with current spike actor enumeration, picking, labels, anchors and root/visual-child separation, but do not promote the spike into production or modify another migration batch's status row. Preserve the existing release boundary.

## 6. Product invariants and acceptance criteria

The arena remains an evidence-based, read-only presentation of observed bot work. Animation does not create tasks, complete work, award XP, change permission or approval state, or simulate successful outcomes. Reuse the actual live/practice/recap eligibility and rotation semantics after reading the implementation; do not rely on stale comments about cast triggers.

The plan must cover:

1. Vi appears consistently in assignment, roster, portrait/gallery, details, arena and practice without changing the eleven existing heroes' IDs, art or ordering. Existing assignments and XP survive an upgrade. Multiple bots using Vi remain distinct by binding ID and have independent levels/ordinals.
2. Exact source hashes, dimensions, RGBA transparency and source-master exclusion are verified. All runtime asset routes, provenance pins and packaging entries are correct. No image bytes are inlined into the production UI bundle and no chat/sandbox URL is a runtime dependency.
3. Actual ability support is truthfully reflected per hero, level, mode and asset readiness. Missing Vi ultimate/Exalted artwork does not break other heroes or display a false playable state. Unknown XP, recap restrictions, waiting/approval, collection pause, reduced motion and failed asset loads remain correct.
4. Validate the sprite on light and dark backgrounds and at actual 44–96 px display sizes, fitted/zoomed/resized layouts, inspector-open views, mirrored directions and multiple-bot scenes. Check clipping, margins, pivot, shadow and label alignment. Test the spike separately where applicable; do not promise a new 3D model.
5. Add targeted backend, contract, frontend and browser tests, preserving repository coverage thresholds. Include a regression sweep of all eleven existing heroes. No placeholder art or missing animation sheets counted as complete.

Run the applicable commands from the repo rather than inventing a new toolchain: `npm run check:provenance`, `npm run check:schema`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run coverage`, `npm run build`, `npm run check:fixtures`, and relevant preview/e2e/release checks. Check command definitions first. Report automated checks, browser verification and installed-Crew verification separately. An unrun test is pending, not passed.

## 7. Required planning output

Produce the repository-conventional requirements/design/tasks artifacts, acceptance-criteria IDs and a capability matrix distinguishing existing source, approved design intent, implemented support and missing assets. Include an affected-file map with evidence, contract/persistence risks, no-regression plan, asset production checklist, dependency graph, rollback approach, and small sequenced implementation batches with owners and gates. Reuse the asset-handoff PR rather than duplicating it; subsequent feature PRs stay separate and draft. Do not merge, enable auto-merge, alter repo/cloud settings, run AWS deployment, or enable the spike in production.

End with the recommended first implementation batch and any real blockers. Keep art import, static hero enablement, combat presentation, missing ultimate production and optional avatar-pack work distinct. Present the design for review before the coder proceeds with runtime changes.
