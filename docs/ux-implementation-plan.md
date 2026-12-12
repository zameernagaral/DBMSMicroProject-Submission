# UX implementation plan

Source of truth: `docs/ux-audit.md`. Implement in the requested page order. API routes, payload shapes, auth, and data models remain unchanged; readable selectors will use existing list/read endpoints in batched requests. The current worktree contains pre-existing modifications across the frontend and backend. To avoid capturing those unrelated edits, I will not create commits from this shared dirty worktree; changes will remain reviewable as a diff. This is a workflow constraint, not a product change.

## Shared components

- [x] Replace inspector dialogs with inline detail/expansion where useful; remove generic raw-field inspector and avoid nested modal flows. Files: `frontend/src/components/RecordCard.jsx`, `RecordDetailDialog.jsx` (removed), `EntityTable.jsx`.
- [x] Keep create/edit form; add entity-specific title/button copy, accessible dialog semantics, focus trap, Escape, and focus return. Files: `frontend/src/components/EntityTable.jsx`, `ModalFrame.jsx`.
- [x] Replace native delete prompt with named app confirmation and clear consequence; retain confirmation for destructive deletes. Files: `frontend/src/components/EntityTable.jsx`, `frontend/src/components/ConfirmDialog.jsx`.
- [x] Add reusable accessible status badges, toast/undo infrastructure for supported reversible changes, sentence-case empty/error/notice patterns, visible icon labels/tooltips, and hide empty values. Files: `frontend/src/components/Panel.jsx`, `EntityTable.jsx`, `RecordCard.jsx`, `Toast.jsx`, `ConfirmDialog.jsx`, `frontend/src/index.css`.
- [x] Resolve relationship labels with batched existing reads and format dates/numbers/currency; retain IDs only as subdued metadata. Files: `frontend/src/components/EntityTable.jsx`, `RecordCard.jsx`, `frontend/src/pages/entities.js`.
- [x] Ensure every remaining dialog has a single primary action, title, focus trap, Esc close, and focus restoration; audit all icon actions. Files: shared components and touched page components.

## Tournaments

- [x] Keep the tournament form but use readable game/venue options and named create/edit copy. Files: `frontend/src/components/EntityTable.jsx`, `frontend/src/pages/entities.js`.
- [x] Show event name, readable game/venue, one status badge, human date range, duration, prize pool; remove duplicate category labels and IDs. Files: `EntityTable.jsx`, `RecordCard.jsx`.
- [x] Change team registration to a team-name selector and “Register team”; remove redundant headings and internal match number; localize fixture times and keep scores/rounds clear. File: `frontend/src/pages/Tournaments.jsx`.

## Matches

- [x] Make fixture/result forms use tournament, team, venue, and match names while preserving endpoints/payloads; use specific form/action copy and remove duplicate heading. File: `frontend/src/pages/Matches.jsx`.
- [x] Surface sides, scores, event, local time, round, and one semantic status in the match list; hide IDs/raw timestamps. Files: `frontend/src/pages/Matches.jsx`, `frontend/src/components/EntityTable.jsx`, `RecordCard.jsx`, `frontend/src/pages/entities.js`.

## Teams

- [x] Keep team/game/region/points/roster; resolve game/coach/roster names, remove IDs and placeholder W/L, hide blanks, keep one inline roster expansion, label icon actions. File: `frontend/src/components/EntityTable.jsx`.
- [x] Remove team inspector modal and use inline secondary context; keep named delete confirmation and useful edit form. Files: `EntityTable.jsx`, `RecordDetailDialog.jsx` (removed).

## Players

- [x] Keep gamer tag/country/team; move email and DOB to inline secondary details or edit form, omit IDs/blanks, remove inspector modal, label icon actions. Files: `frontend/src/components/EntityTable.jsx`, `RecordDetailDialog.jsx` (removed).

## Sponsors

- [x] Present sponsor and agreement data as a clear relationship workflow without duplicated toolbar burden; resolve sponsor/tournament names, format amounts/dates, hide empty website/IDs, remove inspector modal. Files: `frontend/src/pages/Sponsors.jsx`, `frontend/src/components/EntityTable.jsx`, `RecordCard.jsx`, `frontend/src/pages/entities.js`.

## Leaderboard

- [x] Lead with rank/team/game/points, format points, remove duplicate game subtitles/raw IDs and inspector modal; keep search/game filter and useful counts. Files: `frontend/src/pages/Leaderboard.jsx`, `frontend/src/components/RecordCard.jsx`.

## Overview

- [x] Remove duplicate headings and decorative counts; keep useful totals/funding with number formatting and actionable links. File: `frontend/src/pages/Dashboard.jsx`.

## Run Query

- [x] Keep Save inline; make the name field visible/labeled and actions specific; add direct Run action for saved queries. Files: `frontend/src/pages/QueryLab.jsx`, `frontend/src/components/query/SavedPanel.jsx`.
- [x] Keep rename inline with labeled accessible controls/errors; replace delete confirmation with working Undo and surface errors. File: `frontend/src/components/query/SavedPanel.jsx`.
- [x] Use compact table results instead of repeated raw-field cards where possible; preserve SQL features and schema data while clarifying labels, status, dates, errors, and action names. Files: `frontend/src/pages/QueryLab.jsx`, `frontend/src/components/query/ResultTable.jsx`, `HistoryPanel.jsx`, `SchemaBrowser.jsx`, `ExplainPanel.jsx`, `SandboxPanel.jsx`, `SqlEditor.jsx`.

## Shared shell and visual theme

- [x] Add concise plain-language descriptions under every page title and simplify nav/account copy. Files: `frontend/src/components/Layout.jsx`, `Sidebar.jsx`, `Login.jsx`.
- [x] Replace dark palette with approved light tokens and semantic status tokens; ensure components consume tokens rather than hardcoded colors, preserve contrast/focus/reduced motion/responsive layout. Files: `frontend/src/index.css`, `frontend/tailwind.config.js`, touched component/page files.

## Verification

- [x] Run available tests and production build; lint/type-check commands are unavailable in package scripts (recorded below).
- [ ] Manually walk the five tasks and record actual activation counts against the audit estimates. **Skipped:** dev server bind failed with `listen EPERM` on both `0.0.0.0:5173` and `127.0.0.1:5173`, so an interactive browser walkthrough was unavailable. Static activation paths match the audit estimates; these are not reported as observed clicks.
- [x] Search repository for `window.confirm`/`window.alert` and inspect that dialogs do not nest.
- [x] Mark each audit item Done, Skipped with reason, or Changed with a note in `docs/ux-audit.md`.

### Verification notes

- `frontend`: `npm run build` succeeds. No `lint`, `typecheck`, or `test` scripts exist.
- `backend`: `node --test tests/security-validator.test.js` passes (1 test).
- No commit was created because the shared worktree already contained unrelated modifications. Stage and commit this diff from a clean review worktree to satisfy the requested per-page commit structure without capturing other edits.
