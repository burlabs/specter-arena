# Vi — approved art and implementation handoff

**Draft handoff status: PNG import pending.** The GitHub draft initially contains the character brief, feature-planner prompt, exact asset manifest and provenance addendum. The binary upload from the chat environment was not completed. Do not report this as a completed asset PR or merge it before the actual PNGs and their provenance rows are added and checked.

The companion **`vi-coder-handoff.zip`** is provided in the originating chat. It contains the exact three approved PNGs, a Git binary patch, and an import helper. No artwork was regenerated, recoloured or redesigned for this handoff.

## Approved design

The user selected the **second compact helmet variation**: charcoal layered crow helmet, low swept-back side plates, restrained purple inset accents, pale lavender ghost, black oval eyes, folded feather mantle, dark scarf, silver buckle and hanging ring. The rendering is soft, rounded and matte like the supplied Reeve reference.

Do not use the rejected tall-plume, wide-wing, ornate-mask, cream-crest or ear-disc variants. The latest approved pixels supersede older visual descriptions in the original story proposal.

## Finish this asset-only draft

On a clean checkout of the handoff branch, extract the companion ZIP outside the repository. Its `import-assets.py` validates the three source files against `asset-manifest.json`, copies them byte-for-byte into this folder's `assets/` subfolder, and appends `provenance-addendum.md` to `docs/provenance.md` once. It refuses main/release branches and conflicting existing files; it does not commit or push.

```sh
# Run from the repository root on the handoff branch.
# Set HANDOFF to the extracted companion folder on your machine.
HANDOFF=/absolute/path/to/vi-coder-handoff
python3 "$HANDOFF/import-assets.py" --repo .
git diff --check
npm run check:provenance
git add docs/characters/vi/assets/hero-vi-sprite.png \
        docs/characters/vi/assets/vi-portrait.png \
        docs/characters/vi/assets/hero-vi-thumbnail.png \
        docs/provenance.md
git diff --cached --stat
git commit -m "art: add approved Vi static exports"
git push origin HEAD
```

A binary-patch alternative is included for tooling that prefers `git apply`: check and apply `vi-assets.patch`, then append the addendum once and verify the hashes. The helper is the preferred path because it also checks preconditions and provenance.

Do not commit `vi-master.png`, the source inspiration photograph, rejected variations, the companion ZIP, patch or import helper. Source masters are excluded by the existing repository policy; the original approved master remains in the chat's static asset pack.

| Staged file after import | Size | Intended later runtime destination |
|---|---|---|
| `assets/hero-vi-sprite.png` | 512 x 512 RGBA | `backend/specter_arena/specters/scene/hero-vi-sprite.png` |
| `assets/vi-portrait.png` | 256 x 256 RGBA | `backend/specter_arena/specters/art/vi.png` |
| `assets/hero-vi-thumbnail.png` | 96 x 96 RGBA | `backend/specter_arena/specters/scene/hero-vi-thumbnail.png` |

Staging does not register a twelfth hero or change the eleven existing ones. Runtime registration, contract/validator updates, ability support and avatar-pack decisions belong to the subsequent approved implementation plan. Update provenance paths when moving the files into runtime directories.

## Feature-planner entry point

Give the planner `feature-planner-prompt.md`, with `character-brief.md` and `asset-manifest.json` as its inputs. Follow `AGENTS.md` and the configured planning SOP. Allocate the next available FP identifier after inspecting current work; do not use a guessed number. Keep all PRs draft for human review and merging.

## What is and is not verified

The local source exports were verified as RGBA PNGs at 512, 256 and 96 pixels, with transparency and SHA-256 hashes matching the manifest. The approved 1254-pixel master matches the selected source image. Short profile lengths were checked against the baseline limits.

These are static, single-pose exports, not animation sheets or a rigged model. PNG import into GitHub, repository CI, in-app placement, browser checks and installed-Crew verification must be reported separately and remain pending until actually completed. No source crop or suggested anchor is runtime-calibrated.

Repository snapshot consulted: `fff5616c6502704161546fa53f827473f932534c`. Re-read current HEAD before implementing.
