# AGENTS.md

Specter Arena is a Kiro Crew app: a React UI in `ui/` and a Starlette backend in `backend/` with a SQLite store. Search for a symbol before you open a file, and open only what your task needs.

## Pull requests

- One issue, one branch from `origin/main`, one draft PR **with base `main`**. Never base a PR on another feature branch: it then merges into that branch, not into `main`, and CI does not run, because CI runs only on PRs into `main`. No checks means not passing.
- If your work needs a PR that is still open, wait until it is on `main`.
- "Merged" does not prove it is on `main`. PRs are squashed, so look for the number: `git fetch origin && git log origin/main --oneline --grep '(#123)'`. No line means it is not there.
- Only a human publishes, merges and changes repository settings. Fill in `.github/pull_request_template.md` and say what you did not run.
- No branch name starts with `release/`. Only the owner pushes `release`.

## Commands

Use Node 26 (`.nvmrc`). On Node 22 `npm test` stops at its first step and runs no UI or backend test.

| When | Command |
|---|---|
| Install | `npm ci` |
| One UI test file or folder | `npx vitest run --config ui/vite.config.ts ui/src/arena/css.test.ts` |
| One backend test | `uv run --locked --project backend pytest -q backend/tests/test_routes_waits.py` |
| One script test | `node --test scripts/__tests__/check-lock.test.mjs` |
| Before each push | `npm run lint && npm run typecheck && npm test && npm run check:schema && npm run check:provenance` |
| Before the PR is ready | also `npm run coverage`, `npm run build && npm run check:fixtures`, `npm run test:e2e` |
| Lock or manifest changed | `npm run check:lock`, and read `CONTRIBUTING.md` first |

While you work, run only the test files next to your change. The other scripts are in `package.json`.

## Where things are

| Need | Place |
|---|---|
| Store, migrations | `backend/specter_arena/store/` |
| Services and JSON bodies; signed routes | `backend/specter_arena/work/`; `backend/specter_arena/work_routes.py` |
| Contracts and who owns them | `contracts/schemas/`, `contracts/cases/`, `contracts/OWNERS.md` |
| UI types for contracts; requests and navigation | `ui/src/contracts/types.ts`; `ui/src/host/` |
| Arena; its words | `ui/src/arena/`; `ui/src/arena/copy.ts` |
| Roster, shared parts | `ui/src/observatory/` |
| Provider keys used by planner and implementer SOPs | `docs/development/adapters.md` |
| Fixtures; browser tests | `ui/fixtures/`; `tests/e2e/` |
| Specs | `spec/index.md`. From FP-65 on, spec folders are kept outside the repository |

Too big to open whole, so search them: `ui/src/arena/arena.css`, `tests/e2e/arena.spec.ts`, `docs/migration/MIGRATION_BASELINE.md`, `docs/provenance.md`, `contracts/cases/`, lock files. Skip `ui/src/spike/`, `ui/src/diagnostic/`, `backend/specter_arena/probe/` and `docs/release/` unless the task is about them.

## Rules that fail CI

- Files directly in `ui/src/arena/`: no storage, `fetch(`, `Math.random`, `requestAnimationFrame`, raw `window.location`, or the word "post", comments included. `sourceGuards.test.ts` there has the full list and the few exceptions.
- `arena.css`: selectors start `.specter-arena-root `, classes `sa-`, keyframes `sa-arena-`. The last `@media` block is the reduced-motion one and the only place for `!important`. `recap.css` has no at-rules.
- `ui/src/` never imports `ui/fixtures/` or `ui/preview/`. Keep the markers `SPECTER-FIXTURE-ONLY`, `SPECTER-DIAGNOSTIC-ONLY` and `SPECTER-SPIKE-ONLY` in their folders. Release code never imports `tests/recorded/`.
- The built UI has a size cap in `ui/src/build-output.test.ts`. No raster art in the bundle.
- A new contract schema needs a valid case, an invalid case with the next `contractVersion`, a row in `contracts/OWNERS.md`, a producer test, and the count in `backend/tests/test_contract_producers.py`. A `FROZEN` contract never changes: add a new version.
- Never edit a merged migration. Its checksum is stored.
- New code ships with tests: 90% of lines, and 90% of branches in `ui/src/`.
- Backend imports are package-relative: `from .specter_arena.routes import health`, never `import specter_arena`. No `pyproject.toml` in the root.

## Traps

- A new route needs a fixture first. `ui/fixtures/app-sdk.ts` answers unknown paths with a canned body, which breaks every Arena test.
- Backend times are epoch milliseconds. Crew's `*_ts` fields are epoch seconds.
- Poll with `usePolled`; write no timers for reads.
- `check:schema` worked only if it prints lines ending in `ok`. Through a symlinked path it does nothing and still exits 0.

## Rules

- **Shared files, one open PR at a time:** root `package.json` and `package-lock.json`, `.github/workflows/ci.yml`, `infra/package*.json`, `backend/uv.lock`, `requirements.txt`. Regenerate a lock in the PR that changes its manifest, never by hand.
- **No cloud.** Never call AWS. In `infra/` only `npm ci`, `typecheck`, `synth` and `test`; never `bootstrap`, `deploy` or `destroy`.
- **No secrets.** `.env.example` holds placeholders only.
- **Nothing copied from Dragonboat** (`docs/provenance.md`).
- **The app stays read-only.** Task credit comes only from recorded facts. Never invent progress.
- **No new dependency, permission or backend contract change** without approval from the owner.
- **Three.js migration:** change only your own row in `docs/migration/MIGRATION_STATUS.md`; `done` needs an evidence link in that row. Report automated, browser and installed-Crew checks separately.
