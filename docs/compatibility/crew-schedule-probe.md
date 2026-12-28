# Crew schedule probe (FP-67 T2): result not recorded

**Owner-run. An agent cannot run this on the owner's install, and nothing here is observed.** FP-67 T3 to T6 were built before this result, on the owner's instruction. The probe still decides whether the board ships.

Question: does `GET /api/crons` from the app's page return jobs the app did not create? Crew filters the list to the app's own jobs when `_app_caller(request)` names an app (`cron_board.py:165-172`, Crew 0.17.0.6).

How to run: add `=/api/crons` to `probe/manifest-overlay.json` only, never to `app.json`; stage with `npm run probe:stage` and install the staged app; open the diagnostic page and read two numbers (no names): jobs received, and jobs whose `app` is null. Compare the first with Crew's Schedule page, which also leaves out Bot check-ins.

| Field | Value |
|---|---|
| Crew version | _blank_ |
| Date | _blank_ |
| Jobs received | _blank_ |
| Jobs whose `app` is null | _blank_ |
| Jobs on Crew's Schedule page | _blank_ |
| Result (pass: jobs the app did not create are present; fail: none, or refused) | _blank_ |
| D-1 answer (accept `=/api/crons` and Crew 0.13.0 as the oldest supported version) | _blank_ |
| Recorded by | _blank_ |

## Permission text for the owner (D-1)

Specters of the Abyss asks to read Crew's schedule (`/api/crons`). Crew grants a path, not a method, so this grant technically also covers creating or changing scheduled jobs. The app only reads: its one client is GET-only, a static test (`ui/src/patrols/sourceGuards.test.ts`) fails on any other method to that path, and it keeps only the listed status fields in page memory. It never copies prompts, commands, results or errors, and stores or sends nothing to its backend.
