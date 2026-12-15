# AGENTS.md

Guidance for coding agents working in `burlabs/specter-arena`.

## Project

Specter Arena is a Kiro Crew app (slug `specter-arena`). It has a React UI mounted by the Crew dashboard and a Starlette backend that Crew starts on its bundled Python 3.12, with a SQLite store in the app's Crew data directory. The repository is built in planned feature sessions (FP-00 onward); the specs are under `.kiro/specs/`. Release packaging and install steps are in `docs/release/`.

## Read first

- `docs/development/adapters.md`: concrete values for the SOP provider keys (spec source, tracker, VCS, build command, CI checks, coverage).
- `docs/architecture/component-index.md`: the five logical components and who owns what.
- `spec/index.md` and `.kiro/specs/`: the spec source.
- `CONTRIBUTING.md`: lockfile rules and the local check commands.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install the locked root dependencies |
| `npm run lint` | ESLint, ruff check, ruff format check |
| `npm run typecheck` | `tsc --noEmit` over `scripts/` and `ui/`; mypy strict with `--config-file backend/pyproject.toml` |
| `npm test` | `node --test` over `scripts/__tests__/`; Vitest over `ui/src/`; pytest over `backend/` |
| `npm run coverage` | Coverage, failing under 90% lines on `scripts/*.mjs`, `ui/src/` or `backend/specter_arena` |
| `npm run check:lock` | Every native package family in the lock has a linux-x64 glibc build; `requirements.txt` matches `backend/uv.lock` |
| `npm run check:provenance` | No Dragonboat-only identifiers, `.kiro/` tracked, no env files tracked |
| `npm run build` | Vite library build to `ui/dist/index.mjs`; host modules stay external |
| `npm run build:preview` | FIXTURE preview harness to `ui/preview-dist/` |
| `npm run test:e2e` | Playwright Chromium smoke against the built harness |
| `npm run check:fixtures` | No fixture code in `ui/dist/`; backend runtime imports no tests or fixtures |
| `npm run build:diagnostic` | Dev-only diagnostic bundle to `ui/diagnostic-dist/` (never shipped; carries `SPECTER-DIAGNOSTIC-ONLY`) |
| `npm run check:diagnostic` | Positive control: the diagnostic bundle still carries its marker, so the `check:fixtures` exclusion scan is meaningful |
| `npm run probe:check` | Offline validation of the committed capability matrix and recorded payloads; not a live probe |
| `npm run probe:stage` | Assembles the git-ignored `.probe-app/` (release app plus probe overlay; `-- --phase v0\|v1\|v2\|v3`; v3 is the narrow Crew 0.13.0 grant set and takes `--extra-steps usage-turns`) for the owner to install; prints the install command, never installs |
| `npm run check:schema` | Offline: contract schemas, their cases and owner table, the FP-02-AC06 denylist over `contracts/schemas/` and store migrations, and the spec-id registry; not a runtime check |
| `npm run dev` | Vite dev server for the FIXTURE preview harness |

## Rules

- **One open PR at a time for shared files.** Root `package.json` and `package-lock.json`, `.github/workflows/ci.yml`, `infra/package*.json`, `backend/uv.lock`, and `requirements.txt` are changed by one open PR at a time. A PR that changes a manifest regenerates its lock in the same PR.
- **Draft PRs only.** Agents open draft PRs. A human publishes, reviews, and merges.
- **No settings or cloud changes.** Agents never change repository settings and never call AWS. Preview infrastructure (`infra/`) is deployed by Eric; agents may run `npm ci`, `typecheck`, `synth` and `test` in `infra/`, never `bootstrap`, `deploy` or `destroy` (`docs/ops/preview.md`).
- **No secrets.** Nothing secret is committed. `.env` files are ignored; `.env.example` holds placeholders only.
- **Nothing copied from Dragonboat.** `burlabs/dragonboat-cms` is a read-only pattern reference. See `docs/provenance.md`.
- **No root `pyproject.toml`.** Crew refuses one on the desktop interpreter. Python project config lives in `backend/pyproject.toml`.
- **Backend imports are package-relative.** Crew runs `python -s -m uvicorn backend.app:app` from the repo root with only the `requirements.txt` deps installed; the repo is never pip-installed. `from .specter_arena.routes import health` works there; `import specter_arena` does not. `backend/tests/test_importable.py` and the `backend-smoke` CI job guard this.
- **Fixtures stay out of production.** Files under `ui/fixtures/` and `ui/preview/` carry `SPECTER-FIXTURE-ONLY` and are never imported from `ui/src/`. The UI bundle leaves the host modules listed in `ui/host-modules.ts` external. Files under `ui/src/diagnostic/` carry `SPECTER-DIAGNOSTIC-ONLY` and are never imported from the release entry; `app.json` never references them. Recorded real captures live in `tests/recorded/` and are never imported by release code.
- **The Three.js spike stays out of production.** Files under `ui/src/spike/` carry `SPECTER-SPIKE-ONLY` and are imported only by `ui/src/spike/entry.tsx`, which `npm run build:spike` (`--mode spike`, scratch clones only) and `npm run build:preview:spike` build. The default build never reaches them, `check:fixtures` and the packager refuse the marker, and `ui/spike/` is excluded from the release artifact. See `docs/development/threejs-spike.md`.
- **Tests come with the code.** New handwritten code ships with tests at ≥90% line coverage on its declared scope.

## External tooling

The implementer agent, the quality-gate agents (`gate-requirements`, `gate-fit`), the planning SOPs, and the orchestration kit are development tools installed outside this repository. They are not vendored here.

## Three.js migration (FP-37 onward)

The migration records its starting point in `docs/migration/MIGRATION_BASELINE.md` and tracks each batch in `docs/migration/MIGRATION_STATUS.md`. Rules that hold in every batch:

- The app stays read-only.
- Fixtures never ship in production.
- Task credit comes only from the app's recorded facts.
- No new dependency, permission or backend contract change without the approval path.
- Each batch reports automated, browser and installed-Crew verification separately.
- Update only your own row in `MIGRATION_STATUS.md`; a cell may say `done` only with an evidence link in the same row.
