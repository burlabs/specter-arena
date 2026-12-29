# Crew handoff routes for the arena inspector (FP-10+11)

Host: Kiro Crew 0.12.2, dashboard build `1.0.0-b659923`. Checked 2026-11-18 by a static read of the installed dashboard bundle. Nothing was clicked on a live host: agents cannot drive the dashboard (`docs/compatibility/host-facts.json`, fact `host-agent-owner-steps-refused`). Machine-readable twin: `handoff-routes.json`. The inspector's `CREW_HANDOFFS` list (`ui/src/arena/handoff.ts`) may only contain ids that this record marks `allowed`; `ui/src/arena/handoff.test.ts` enforces it.

Evidence paths below are inside the installed app at `/Applications/KiroCrew.app/Contents/Resources/backend-dist/kirocrew-backend-arm64/lib/python3.12/site-packages/kiro_crew/static/dist/`. The bundle is minified onto one line, so evidence is a byte offset into `assets/App-B9URHfh3.js` (2,209,394 bytes), found by searching for the quoted string.

## What ships

One handoff: **Open Bots in Crew** (`open-bots`, route `/members`). The app calls it through `useHostNavigate` (`ui/src/host/useHostNavigate.ts`). That hook imports the SDK as a namespace, so a host without `useNavigate` cannot break app load; it uses the host router when present and `window.location.assign` otherwise, and it accepted only the literal `'/members'` until FP-65, which adds one validated chat path (below).

The route is generic. It cannot open a particular bot's chat or a pending approval, and the inspector says so: "Opens the Bots page in Crew. It cannot open this bot's chat or approvals directly." "Copy diagnostic summary" is always offered beside it.

## Route table

| Handoff | State | Evidence |
|---|---|---|
| `open-bots`: route `/members` (the Bots page) | allowed (static read) | `App-B9URHfh3.js` offset 2205779, `path:` `/members`; page chunk `assets/MembersPage-BUaw6kpn.js` |
| `open-schedule`: route `/schedule` (the Crew schedule page) | allowed (static read), live click untested; used by the night patrols (FP-67), never by the inspector | the router table below lists `/schedule`; `ui/src/host/useHostNavigate.ts` accepts it beside `/members` |
| `open-sessions`: route `/sessions` (session list) | allowed (static read), not offered | `App-B9URHfh3.js` offset 2205405; it adds nothing the Bots page does not |
| Route `/tasks` | exists, not a bot or approval view, not used | `App-B9URHfh3.js` offset 2206428 |
| `open-bot-chat`: `/chat?sid=<chatKey>` (one chat, own or helper) | allowed (source read of Crew 0.17.0.6, FP-65), live click untested | Crew builds the same link in `kiro_crew/dashboard/automations_inventory.py:538` (drops one leading `dashboard:`, then `/chat?sid=` and `encodeURIComponent(key)`); the key reaches the page in `wait-item.v1` `chatKey` and no other contract (FP-65-AC07); `chatPath` in `ui/src/host/useHostNavigate.ts` validates it (`^[A-Za-z0-9_.:-]{1,256}$`) and falls back to `/members`; used only by the Needs you panel, never listed in `CREW_HANDOFFS`. Whether a Bot's own chat key (`member-...`) opens like a helper key (`chat-<n>-<time>`) is checked by the FP-65 owner runbook (`fp-65-needs-you-runbook.md`, FP-65-AC16) |
| `open-bot-by-name`: `/members?member=<name>` | denied by design | the Members page reads a `member` query parameter (`MembersPage-BUaw6kpn.js`) and the host links by display name; joining by name is forbidden by `docs/compatibility/monitoring-scope.md` D-P10 rule 2 |
| `open-approval` | unsupported | no approvals route in the router table; `pending_approval` appears in the bundle only as in-chat state; matrix cell `user-signal-approval` is UNTESTED; nothing may say "waiting on you" |
| `open-session` (one session) | unsupported | the sessions route takes no session id, and the app holds no Crew session id (attempt ids are opaque hashes) |

Router table, from `App-B9URHfh3.js` offsets 2205160 to 2206428: `/agents`, `/apps`, `/apps/-/updates`, `/apps/:name`, `/apps/detail/:name`, `/apps/library`, `/apps/migrate/:name`, `/artifacts`, `/artifacts/:slug`, `/artifacts/deploy`, `/artifacts/remote/:provider/:externalId`, `/capabilities`, `/chat/:slug?`, `/connections`, `/crew-board`, `/deploy`, `/developer`, `/developer/layout-editor`, `/embed/chat/:slug?`, `/embed/sessions`, `/embed/settings`, `/hooks`, `/instances`, `/knowledge`, `/logs`, `/mc-agents`, `/members`, `/notifications`, `/orchestrated/:slug?`, `/overview`, `/popout/artifact/:slug`, `/popout/chat/:slug?`, `/popout/terminal`, `/schedule`, `/session-dashboards`, `/sessions`, `/settings/*`, `/tasks`, `/webhooks`. There is no `/members/:slug`, no approvals route and no session-detail route.

## FP-65 chat link

The Needs you panel (`ui/src/arena/NeedsYouPanel.tsx`) opens the waiting chat through `useHostNavigate(chatPath(chatKey))`. The hook now accepts `/members` and a chat path matching `^/chat\?sid=[A-Za-z0-9_.%-]{1,768}$`, nothing else. The record's top-level `hostVersion` stays 0.12.2 (a test pins it); the `open-bot-chat` row carries its own host version, 0.17.0.6, the source it was read from. Approving or answering stays in Crew (FP-65 D-2).

## Navigation mechanisms

| Mechanism | State | Evidence |
|---|---|---|
| Host SDK `useNavigate` | allowed (static read), live click untested | the SDK exports `useNavigate`; `App-B9URHfh3.js` offset 1003058 (`function LG(){return $U().navigate}`); the host passes the router's navigate to the app, so it is an in-page navigation with no path allowlist in the SDK, which is why the app keeps its own literal allowlist |
| Plain `<a href="/members">` | allowed (static read), live click untested | the app is a lazy-imported component in the host document, not an iframe; the gateway answers any non-`/api`, non-`/v1` GET with the SPA shell (`dashboard/token_auth_paths.py` lines 225 to 240); a plain link is a full page load, so the inspector uses it only for modified clicks (new tab) and the SDK function otherwise |
| `useChatLauncher().openChat({ slotKey })` | allowed in the SDK, unusable here | needs a slot key the app does not hold |

## Owner check OA-4 (optional, blocks nothing)

On the installed Crew 0.12.2 app, open the Arena tab, select any enemy or Specter, and click "Open Bots in Crew". Report whether the Bots page opens. Optionally confirm that the arena map (a 2.8 MB response) loads through the real proxy. Record the answer here as one line, `live-clicked` or `live-failed`, with the date and Crew version.

Result: not run. Tracked as issue #124.
