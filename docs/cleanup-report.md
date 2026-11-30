# Safe cleanup report — Phase 7 (INVESTIGATION ONLY)

Status: **no file deleted, no .gitignore change**. Awaiting explicit approval.

## A. Tracked one-off diagnostic scripts (candidates for removal)

| File | References found | Role | Reason |
|---|---|---|---|
| `scripts/debug-sheet.js` | none outside the file | One-off DOM dump for the «بیشتر» sheet bug | Temporary diagnostic; not imported by app, build, CI, or npm scripts |
| `scripts/repro-more-button.js` | none | One-off reproduction of the «بیشتر» bug | Superseded by `scripts/test-more-button.js` (regression test, kept) |
| `scripts/repro-three.js` | none | One-off reproduction of the three skin/layout bugs | Superseded by `scripts/test-three-fixes.js` (regression test, kept) |

These are **not tests**; they do not assert anything and are not in `npm test`.

## B. Local untracked artifacts (gitignored — not part of the repository)

- **378** `.tmp-*` files in repo root (`.tmp-*.js/.py/.txt`), all gitignored (`git check-ignore` confirms).
- `screenshots/` and `output/` contain old debugging artifacts; some are referenced by documentation screenshots and reports.
- No deletion proposed without a separate explicit instruction; these do not affect commits.

## C. Files reviewed and explicitly KEPT

| File / group | Reason |
|---|---|
| `tests/*.test.js` (16 tracked files, including `security.test.js`, `ai.test.js`, migrations fixtures) | Active/regression/security tests — user rule: never delete failing tests |
| `tests/security-smoke.spec.ts`, `tests/telegram-fidelity.spec.ts` | Playwright specs; not in `npm test` but may be used manually — do not delete tests |
| `docs/*.md` (all) | Technical/historical evidence; do not delete without instruction |
| `server/db/migrations/**` | Database migrations — forbidden to delete |
| `package.json`, `package-lock.json`, `.env.example`, `.github/workflows/*` | Manifests/config/CI — forbidden to delete |
| `public/future.css` | **Unlinked** by `index.html`, but referenced by `scripts/test-call-csp.js` as a CSS scan source and contains a large legacy ruleset. Removing it could change behavior if re-linked later; keep, mark as "review separately" |
| All `public/*.js`, `public/components/*.js`, `public/*.css` | Active application code |
| All `scripts/test-*.js` that assert behavior | Regression tests (even if some currently fail in this sandbox) |

## D. Duplicate/outdated test investigation (no deletion)
- `tests/phase2-functional.test.js` and `tests/settings-phase6.test.js` are not in the default `npm test` list but are real tests with historical reports — keep.
- `scripts/test-load.js` requires Playwright browser binaries unavailable in this environment; it is a real test, not a debug artifact — keep.

## Approval gate
Please approve or reject removal of **section A only** (3 files). Section B is local-only and requires a separate cleanup instruction. Until approval: **nothing has been deleted**.
