# Vi — Keeper of Lost Things

Status: approved visual reference and proposed character/lore handoff. Vi is not yet registered in the app. Three static PNG exports exist; no animation sheets, audio or rigged model have been produced. See the README for asset import status.

This brief supersedes the earlier appearance proposal. The user selected the **second compact helmet variation**, not the tall-feather, wide-wing or ornate-mask versions. Preserve the approved source pixels.

## Identity and approved visual direction

**Name:** Vi (Vee). **Lineage:** crow-influenced Kiro specter. **Epithet:** Small wings, a very long memory. **Signature line:** “Not lost. Just out of sight.”

A little specter that learned to fly because floating was not enough to bring everyone home. Watchful, mischievous, quietly affectionate and fiercely loyal; a scout and retriever in the fiction, not a new operational bot role.

Compact charcoal crow helmet with low swept-back side plates and two restrained purple inset accents; pale lavender face with two black oval eyes; compact folded feather mantle; dark wrapped scarf; silver buckle and hanging ring. Preserve the soft, rounded, matte 3D-like rendering of the supplied Reeve reference and the approved Vi image. The beak-like brow is helmet geometry, not an anatomical beak.

No tall head plume, oversized spread resting wings, cream ornamental crest, ear discs, literal reproduction of the inspiration mask, bird legs, talons, human anatomy or new accessories. The earlier text describing swept-back head wisps and a ring hidden in plumage is superseded by this approved image. Do not “correct” the artwork to match that rejected text.

## Full backstory — The Bell That Never Rang

Before Vi had wings, it lived in a bell tower overlooking the Abyss.

The bell had no clapper. The stairs ended halfway up. The tower was not useful to anyone, which made it an excellent home for a small Kiro specter and several extremely opinionated crows.

The crows arrived first. Vi arrived because one of them dropped a bent silver ring through its head.

Vi returned the ring. The crow brought it back the next morning.

This continued for six days before Vi understood that it was a gift.

After that, the tower filled with an unusual collection: a blue thread, a cracked bead, a key too small for any visible door. Vi kept each object in a different crack in the stone. It remembered which crow had brought it, where that crow liked to sit, and which one disliked being watched while eating.

The flock taught Vi other things. How to look sideways at a problem. How to sound unimpressed. How to leave something useful where a friend would find it without making a fuss.

They also tried to teach it to fly.

Vi was very good at floating and very bad at understanding the difference. Its early attempts mostly involved leaning forward and arriving, slowly, at the floor.

Then the tower broke.

A storm tore through the upper stones and sent the silent bell sliding into the dark. The flock scattered. Vi counted them from the broken window: one, two, three—and stopped.

One was missing.

Below the tower, the smallest crow hung from a length of thread snagged beneath the fallen bell. Vi recognized the thread. It had been a gift. It remembered exactly how the knot had been tied.

Vi drifted down, loosened it, and caught the bird.

There was no longer anything beneath them to float above.

For the first time, Vi understood the difference between drifting and flying.

It spread its little arms anyway.

The feathers it had saved in the tower rose out of the cracks. They crossed the storm, gathered along its shoulders, and opened into two dark wings. Perhaps the Abyss took pity. Perhaps a specter that had spent so long caring for a flock had simply begun to take its shape.

Vi never offers an explanation. It remembers that the crow was cold, and that there was a long way back up.

When they reached the broken window, the whole flock was waiting.

Vi no longer lives in the tower. There are too many missing things elsewhere: dropped keepsakes, paths no one remembers, small voices calling from places too dark to approach alone.

It carries the bent silver ring, keeps a careful count, and returns for whoever comes last.

Some specters think Vi collects shiny things.

Vi lets them think that. It is easier than explaining that every object is a way to remember someone.

## Personality and character arc

Vi studies a room before entering and chooses the highest socially inconvenient place to sit. It leaves useful gifts instead of announcing affection. It occasionally repeats the last word someone said in an excellent imitation, usually after pretending not to listen.

Its flaw is attachment: it struggles to distinguish something lost from something deliberately left behind. Its arc is learning that remembering a friend does not require carrying everything that friend ever touched.

## Proposed abilities

These are creative presentation concepts, not implemented damage, flight navigation, task or XP mechanics. Follow actual slot eligibility and asset readiness in the app.

**Crow Memory — narrative trait.** Remembers encountered routes, voices, kindnesses and promises. Not omniscience, prediction, a scan of unseen information, or a fifth progression slot.

**Attack, level 1 — Quill Dart.** A precise ink-violet spectral feather strikes the existing target and dissolves into a small three-feather burst. Keep the face readable. A static-sprite tilt plus a separate effect is a viable initial treatment; no wing animation sheet is supplied.

**Cast, level 2 — Slipstream.** A short updraft, local rise, bank and settle, with a feather wake directed toward the existing target. The ground anchor stays stable. In fiction, short aerial evasion; in the app, visual presentation only, never invulnerability, approval bypass or a task-state change.

**Ultimate, level 5 — Murder of Echoes.** Crow-shaped memory echoes gather, form a clear leading silhouette with a compact flock, converge into one readable impact, then wheel home. Charge: orbiting feathers. Launch: one crow-shaped leader. Flight: coordinated wingbeat echoes. Impact: feather ring. Dissipate: a homeward arc and the last feather returning to the mantle. Distinct from Moss's diffuse Spore Swarm. These are not separately managed pets or agents. No Vi ultimate sheets exist yet.

**Exalted Ultimate, level 10 — Murder of Echoes: The Unforgotten Sky.** A translucent crow outline forms above Vi, bearing a silver-ring motif. It descends in a bounded spiral, resolves as one impact, then disperses into rising feathers. One feather returns last. Future design only: no Exalted implementation or artwork is supplied. Do not enable the global Exalted flag.

## Proposed animation language

Short lift, bank, glide and settle; compact resting silhouette. Preserve the current source pose, frame and pivot in initial transforms. An unlayered static PNG cannot produce articulated wingbeats. Any true wing-opening/body animation is a separately scoped asset requirement using the approved design, not permission to redesign it. Reduced motion gets a stable, readable presentation.

The proposed summoning image is a drifting feather followed by a gentle descent; initially reuse the existing summoning system unless a separate treatment is approved. Idle suggests a slight head tilt, a brief hover and a glance toward a glint. A hit is a startled feather puff; victory is a modest rise and a returning feather. Audio is a future direction only: soft feather rustle and a silver chime, never the sole state cue.

## Proposed relationships

Rattle: Vi knows where the missing buttons are and does not correct Rattle's belief that this is impressive magic. Shard: every gifted crystal has its own place and remembered occasion. Reeve: comfortable silence, with an occasional feather left on the scythe. Lume: the light Vi checks before flying farther. Poly: Poly explains why a shortcut works; Vi remembers where it goes. bur: a warm place to dry feathers while “keeping watch.”

## Candidate short profile

Use these existing field names only after the roster/contract plan is approved. The profile is not a drop-in twelfth entry: the baseline roster validator requires exactly eleven heroes. Text lengths were checked against the baseline limits (name 6, epithet 60, personality 220, appearance 200).

```json
{
  "id": "vi",
  "name": "Vi",
  "epithet": "Small wings, a very long memory",
  "personality": "Watchful, mischievous and fiercely loyal. Vi remembers every kindness, keeps small lost things, and leaves gifts instead of saying thank you. Tilts its head before answering. Always goes back for the last one.",
  "appearance": "Pale lavender ghost with black oval eyes, a compact charcoal crow helmet with purple insets, folded dark feather mantle, a wrapped scarf and a silver buckle with a hanging ring.",
  "portraitSlug": "vi",
  "spriteKey": "hero-vi-sprite",
  "thumbnailKey": "hero-vi-thumbnail"
}
```

## Source distinction

Repository baseline: `fff5616c6502704161546fa53f827473f932534c`. Existing roster/validation: `backend/specter_arena/specters/heroes.json` and `heroes.py`. Existing progression and presentation: `ui/src/specters/abilitySlots.ts`, `ui/src/arena/abilityEligibility.ts`, `heroCombat.ts`, `ultimateManifest.ts` and `effectMap.ts`. The story, relationships and Vi ability names above are newly proposed creative content, not pre-existing repository canon. The final image selection is approved by the user; earlier rejected visual descriptions do not override it.
