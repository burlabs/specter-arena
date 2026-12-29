# FP-65 owner runbook (Needs-you rescue live check)

Total time: at most 20 minutes. Eric performs every owner step. Agents never install or uninstall the app, never restart the gateway, never approve a card and never read tokens. The two recorded results stay blank until the owner runs this runbook; FP-65-AC16 blocks release until they are filled in.

Preconditions:

- `kirocrew --version` prints at least 0.12.2.
- The release build of this branch is installed under the same app name as the current release app (see `docs/release/install.md`). Press Export on the Data tab first as a precaution.
- The Arena tab is open in the Crew dashboard while the steps run.
- At least one bot is running, so a helper chat can be started from it.

## Steps

1. (2 min) Permission diff: in the clone run `git diff main -- app.json`. It must be empty; any line means the feature added a grant and the branch must not ship. The build agent records this check's output below; the owner only confirms the install screen lists no grant that `app.json` does not already name.
2. (5 min) Own-chat approval: ask a bot to run a shell command that needs approval and leave the card open. Within 20 seconds the Arena must show the bot's Specter in the rune circle with chains and a Needs you row naming the bot and the approval emblem. Click the row: Crew must open that bot's own chat (`member-...` sid). Resolve the card. Within one poll the chains break, the row turns green with "No longer waiting" and disappears after 8 seconds.
3. (5 min) Helper-chat approval: from the same bot, start a helper chat and make it wait on an approval. Within 20 seconds the Arena must show the captured wisp in chains beside the owning bot's Specter and a Needs you row for the helper wait. Click the row: Crew must open the helper chat (`chat-...` sid). Resolve the card and watch the freed state.
4. (3 min) Reduced motion and pause: with the motion toggle paused (and once with the OS reduced-motion setting), the captured state shows the static emblem and the same row text, and nothing animates.
5. (3 min) Width: check the Arena at 1360, 1920 and 2560 px. The page fills the available width with only the page padding at the sides.

## Agent record

- `git diff fa0e2c6 -- app.json` on branch `fp/65-needs-you-rescue`: empty (0 lines), so no grant changed (FP-65-AC15).

## Recorded results (owner fills)

- Own-chat approval appeared, opened the right chat and cleared: ____
- Helper approval appeared, opened the right chat and cleared: ____
- Reduced motion and pause showed the static state: ____
- Width held at 1360, 1920 and 2560 px: ____
- Permission diff clean, install screen lists no new grant: ____

## Stop rules

- Stop if the install screen lists a grant that is not already in `app.json` on main.
- Stop if a wait appears with any tool name, command or question text; that is FP-65-AC06 failing, not a fluke.
