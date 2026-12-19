# Level-gated abilities: installed-Crew check (owner)

Status: PENDING (owner). The agent cannot run these steps: `kirocrew app install`, `enable` and `update` refuse an agent shell. The browser checks in `tests/e2e/ability-levels.spec.ts` ran on the fixture preview, not on the installed app.

Give each step's result as pass or fail plus anything odd.

1. Install the build: from a clean clone of `main`, `npm ci && npm run build`, then follow `docs/release/install.md`. Enable the app and open Specters of the Abyss.
2. Arena with a Bot at Level 1 (a new Bot). Watch about 30 seconds of exchanges. Expected: attacks only; no Cast and no Ultimate effect.
3. Select that Bot. Expected: the ability row shows Attack unlocked and Cast, Ultimate and Exalted Ultimate as disabled buttons reading "Unlocks at Lv. 2", "Lv. 5" and "Lv. 10".
4. Arena with a Bot at Level 2 to 4. Expected: attacks and casts, never an Ultimate. A Bot at Level 5 to 9 plays Ultimates. A Bot at Level 10 or more still plays Ultimates and plays nothing for Exalted; its Exalted slot says "Not available yet".
5. Two Bots wearing the same Specter at different levels. Expected: each follows its own level.
6. If you can make the XP read fail (for example by going offline), reload. Expected: Attack only, advanced slots read "Unavailable until the level is read", never "Level 1".
7. Open Today in the recap and press Play. Expected: Attack only. Open the footer's Operational details. Expected: "Recorded combat uses Attack only." Select a Bot. Expected: Cast, Ultimate and Exalted read "Not used in recorded combat".
8. Open Roster, then Browse Specter designs (the Specters tab is gone since FP-41). Expected: a "Practice preview" label, Attack, Cast and Ultimate all play, and "Exalted Ultimate: coming later." Level or unlocks of no Bot change.
9. Raise a Bot across a level during a poll. Expected: no unlock notification on the first load of the page.

## FP-41: hero-first Roster (owner)

Status: PENDING (owner). The browser checks in `tests/e2e/roster-profile.spec.ts` ran on the fixture preview, not on the installed app.

10. The section tabs read Arena, Roster, Data. Expected: no Specters tab.
11. Roster: select a Bot with a Specter. Expected: its hero large at the top with the Bot and Specter names, its own level and XP, the personality and the ability bar with that Bot's locks; then Current work; then the Attempts, Activity, Progression, Specter and Source details tabs. Press Attack: it plays at the practice target, and the Bot's XP and tasks do not change.
12. Two Bots wearing the same Specter at different levels. Expected: each profile shows its own level and unlocks.
13. Crew avatar: press it. Expected: the pack link and address appear only then. Nothing installs and no avatar changes.
14. Browse Specter designs. Expected: all 11 designs, a "Practice preview" label, no level or XP for a design, and "Bots with this Specter" opens that Bot's profile. Back to bots returns focus to Browse Specter designs.
15. Arena: open a Specter's inspector and the rail, choose View full profile, then return to the Arena. Expected: the inspector and the rail are still open.

