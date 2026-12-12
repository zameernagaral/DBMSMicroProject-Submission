# ARENA/CTRL UX audit

**Scope:** read-only audit of the current frontend. No application code was changed for this report. Inventory covered React routes, shared components, inline query components, `title`/`aria-label` affordances, `window.confirm`/`window.alert`, and dialog-like patterns.

## Findings at a glance

| Measure | Count | Recommendation |
|---|---:|---|
| Dialog-like patterns found | 4 | Two true modals, one native confirmation, and one inline save panel named “Save Modal” |
| Keep | 1 | Create/edit form, with clearer record-specific heading and actions |
| Simplify | 1 | Native delete confirmation copy |
| Merge | 0 | No dialog currently opens another dialog; no pair needs merging |
| Inline | 1 | Keep the query save flow inline; make it read as a compact form, not a modal |
| Remove | 1 | Generic record-inspector modal; its contents repeat card data and expose raw fields |

No `window.alert`, third-party Dialog/Modal/Drawer/Popover/Toast component, or multi-step wizard was found. There is one native `window.confirm` call. CodeMirror has an autocomplete tooltip/popover. Success notices are inline banners, not transient toasts. Errors are inline notes/panels.

## Dialog and interaction inventory

| File / component | Page and trigger | Content and actions | Could avoid interruption? | Verdict | Reason / concern |
|---|---|---|---|---|---|
| `frontend/src/components/EntityTable.jsx` — `RecordForm` | Teams, Players, Tournaments, Matches, Sponsors, Sponsorship agreements. “Add …” or card pencil action. | Entity fields; validates required fields; Cancel, Create record, or Save changes. | No for a multi-field create/edit; a focused form is useful. | **KEEP + SIMPLIFY** | Useful task boundary. Title says “New record”/“Edit record” while the entity title is separate; create button says “Create record” instead of “Add tournament/team/etc.” Close icon has no accessible label or tooltip. Modal has no Escape handler or focus trap. |
| `frontend/src/components/RecordDetailDialog.jsx` — `RecordDetailDialog` | Teams/Players cards and generic `RecordCard` on Tournaments, Sponsors, Leaderboard and query result cards; clicking a card or pressing Enter/Space. | Repeats record values as a raw definition list. Team/player versions add related roster/team context and filter-by buttons. Close button. | Mostly yes: key facts can stay in the row/card; secondary context can be inline-expanded. | **REMOVE** for generic record cards; **INLINE** team/player secondary context | A click-through layer without a clear task. Most fields are duplicates; raw IDs and technical keys consume space. Team/player secondary context already has an “Inspect roster” expansion. Modal supports Escape and return focus, but does not trap focus. |
| `frontend/src/components/EntityTable.jsx` — `window.confirm` in `remove` | All admin-managed entities; trash icon. | Browser prompt “Delete {record name}?”; Continue/cancel browser controls. | No; deletion is destructive. | **KEEP + SIMPLIFY** | Confirmation is appropriate, but must explicitly name the entity type, explain the consequence, and use “Delete …” / “Keep it”. Current prompt names most records but “Match #ID” is not meaningful. |
| `frontend/src/pages/QueryLab.jsx` — `SaveModal` (actually inline panel) | Run Query; Save button in SQL editor toolbar. | Name input, Save, Cancel, validation/error. | Already inline; no modal interruption. | **KEEP INLINE + SIMPLIFY** | Saved queries are useful, but the “Save Modal” name is misleading. Title “Save query” is terse; name field is not visibly labeled; buttons are generic “Save”/“Cancel”. It does not trap or steal focus beyond input autofocus. |
| `frontend/src/components/query/SavedPanel.jsx` — inline rename | Run Query; saved query pencil. | Inline name input, check to commit, X to cancel. | Already inline. | **KEEP INLINE + SIMPLIFY** | Avoids a modal. Check/X are icon-only with no labels/tooltips; errors appear away from the edited row. |
| `frontend/src/components/query/SavedPanel.jsx` — saved query delete | Run Query; trash icon. | Deletes immediately; on failure silently refreshes. | Yes, action could offer Undo if backend supports restoration; otherwise confirm. | **SIMPLIFY / confirm policy needed** | Destructive action has no confirmation, no named target, and swallowed error. Audit recommends explicit named confirmation unless a reliable undo endpoint exists. |

### Confusing or inaccessible action affordances

- Team cards’ pencil/trash buttons have `title` text but no `aria-label`; generic `RecordCard` supplies both. Player-card pencil/trash buttons likewise use only `title`.
- Team/player detail cards are themselves clickable buttons, and the same card contains nested edit/delete buttons. This creates a layered interaction: clicking opens an inspector, while adjacent actions mutate the same record.
- `RecordDetailDialog` has a close label and Escape/return-focus behavior, but no focus trap. `RecordForm` has no dialog role/label, Escape handling, focus management, or focus trap. Save panel is inline and not modal.
- Saved query refresh, rename, delete, inline rename check/X, and tournament/SQL schema icon actions mostly have `title` but not accessible labels. Some actions are only visible on hover.
- “Create record”, “Save”, “Run”, and “Register” are generic in context; replace with entity/action-specific verbs where approved. `×` is an unlabeled notice-dismiss button.

## On-screen information audit by page

Legend: **Essential** = needed to decide or act; **Secondary** = useful when requested; **Noise** = hide/remove by default. Shared patterns are repeated in each relevant page so each screen has an actionable row.

### Shared shell and sign-in

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| Shared header — `Layout.jsx` | Page title, plain-language subtitle, API connected/offline | **Essential** | Establishes location, purpose, and backend availability. Keep the subtitle direct and task-oriented. |
| Sidebar — `Sidebar.jsx` | Eight nav destinations, active state, username/role, sign out | **Essential** | Primary navigation and account control. “SQL” badge duplicates the Run Query label and is **Noise**. |
| Login — `Login.jsx` | Username/email, password, sign-in; access-role explainer | **Essential** | Required to authenticate; access explainer is **Secondary** after first use. Decorative marketing copy, duplicate brand lockups, and “MySQL · Live data” are **Noise**. |

### Overview

| Page / component | Information | Classification / verdict | Reason |
|---|---|---|---|
| `Dashboard.jsx` | Team, player, tournament, upcoming-match totals | **Secondary** | Context is useful; totals do not by themselves flag what needs attention. |
| `Dashboard.jsx` | Completed matches, sponsorship total | **Secondary** | Useful summary; format totals as currency and provide links only where they lead to an action. |
| `Dashboard.jsx` | “Season at a glance”, “System pulse”, “Quick access”, “Operations” | **Noise / merge** | Headings repeat the purpose of nearby content. Keep one clear heading per section. |
| `Dashboard.jsx` | “Your next move, at a glance” and explanatory sentence | **Essential** | Screen orientation. |

### Teams

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| `EntityTable.jsx` | Search, region filter, sort, count, Add team | **Essential** | Main find/manage controls. Show active filters together. |
| Team card | Team name, region, game name, points, active roster | **Essential** | Core scan facts. |
| Team card | `game #…`, team ID, coach ID, roster member IDs, placeholder W/L “—” | **Noise** | IDs do not help normal operation; unavailable W/L implies data that is not present. |
| Team card | “Active roster” plus “Inspect roster” and separate modal roster list | **Secondary / duplicate** | Keep a compact roster preview and one inline expansion; remove redundant modal. |
| Team card | Region unavailable / empty coach values | **Noise** | Do not render empty placeholders as content. |
| Team card | Pencil and trash icons | **Essential action, label missing** | Keep admin actions; expose clear labels/tooltips and a named delete confirmation. |
| Team card click | `RecordDetailDialog` raw field list | **Noise; REMOVE** | Duplicates card information and adds a click layer. |
| Add/edit | `RecordForm` name, `game_id`, coach ID, region | **Essential fields; labels need simplification** | Rename foreign-key labels to “Game” and “Coach” and use readable choices if already available without API-contract changes. |

### Players

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| `EntityTable.jsx` | Search, country filter, sort, count, Add player | **Essential** | Main find/manage controls. |
| Player card | Gamer tag, country, active team, email | **Essential / Secondary** | Gamer tag/team/country are scan facts; email is secondary. |
| Player card | Full date of birth, player ID, empty email/country values | **Noise by default** | Full birth date and raw ID rarely support routine roster work; omit blanks. |
| Player card | “Active team” plus modal team list | **Duplicate** | Show team inline; expand only when there are multiple teams/details. |
| Player card click | `RecordDetailDialog` raw fields | **Noise; REMOVE** | Repeats fields, including DOB and IDs. |
| Add/edit | Gamer tag, email, DOB, country | **Essential / Secondary** | Keep edit fields; consider whether DOB is required for the product’s user-facing workflow. |

### Tournaments

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| `EntityTable.jsx` | Search, status filter, sort, count, Add tournament | **Essential** | Core event controls. |
| Tournament card | Name, game/venue names when resolvable, date range/duration, prize pool, one status badge | **Essential** | Helps decide event state, timing, location and value. |
| Tournament card | Start and end dates as separate facts when a range is present | **Noise / merge** | Present as one human-readable range with duration. |
| Tournament card | Raw `game_id`, `venue_id`, tournament ID, repeated “Tournaments” subtitle | **Noise** | Foreign keys and repeated type labels. |
| Tournament detail click | `RecordDetailDialog` including raw IDs | **Noise; REMOVE** | Adds a dialog without an additional task. |
| Add/edit | Name, game, venue, dates, prize pool, status | **Essential** | Keep fields, but show readable related names; status should be a single human phrase. |
| `Tournaments.jsx` | Standings & bracket selector, rank, team, wins/losses/played/score, round, fixture sides/scores/time/status | **Essential** | Competition follow-up information. |
| `Tournaments.jsx` | Team registration numeric Team ID and optional seed | **Essential action; simplify fields** | Registration is useful, but a team-name selector is clearer than an ID. “Register” should say “Register team”. |
| `Tournaments.jsx` | “Competition view”, “Tournament standings”, “Fixture bracket”, raw match number and ISO-like localized timestamp | **Secondary / Noise** | Keep concise section labels; round and match order matter, raw internal match number does not. Format event time in viewer timezone. |

### Matches

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| `Matches.jsx` | Schedule fixture form: tournament, team 1/2 IDs, venue ID, round, match number, date/time | **Essential action; simplify fields** | Keep direct form; replace raw IDs with names and label “Round” / “Match number” clearly. |
| `Matches.jsx` | Result form: match ID, team IDs, scores | **Essential action; simplify fields** | Keep result entry; select match/team by readable names and show the selected matchup. |
| `Matches.jsx` | “Admin tools”, “Competition operations”, “Schedule a fixture”, “Record a result” | **Secondary / merge** | Two section headings say the same thing. Keep action-specific form headings only. |
| `EntityTable.jsx` | Search, status filter, sort, Add match | **Essential** | Main browsing and CRUD controls. |
| Match card | Tournament, teams/score if available, round, scheduled local time, live/completed status | **Essential** | Users need sides, result, and timing at a glance. |
| Match card | Match ID, tournament ID, venue ID, raw timestamp | **Noise** | Internal identifiers and raw time format. |
| Match detail click | Generic raw-field `RecordDetailDialog` | **Noise; REMOVE** | Repeats fields and adds a click layer. |

### Sponsors

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| `Sponsors.jsx` | Sponsor directory plus sponsorship agreements, each with separate search/filter/sort/count/Add toolbar | **Essential data; simplify navigation** | Sponsor and agreement entities are related, but two duplicated toolbars and headings burden scanning. Keep a clear relationship view and distinct actions. |
| Sponsor record | Name, contact email, website | **Essential / Secondary** | Name and relationship are primary; email/site are secondary. Empty website should be omitted. |
| Agreement record | Sponsor name, tournament name, amount, agreement date | **Essential** | Relationship and amount are the point of the record. |
| Agreement record/form | Sponsor ID and tournament ID | **Noise in display; simplify in form** | Show readable names in view and choices in edit; IDs are metadata only. |
| Generic record click | `RecordDetailDialog` | **Noise; REMOVE** | Repeats the record fields. |

### Leaderboard

| Page / component | Information | Classification / verdict | Reason |
|---|---|---|---|
| `Leaderboard.jsx` | Game filter, team search, rank, team name, game, points | **Essential** | Main leaderboard task and comparisons. |
| `RecordCard.jsx` used for team rank | Card displays all fields from analytics row, secondary metadata, IDs and category subtitle | **Essential + Noise** | Rank and points should lead; hide raw IDs and duplicate game/category labels. |
| Team card click | Generic `RecordDetailDialog` | **Secondary at best; REMOVE** | Ranking comparisons do not need a second raw-field screen. |
| Group count (“N TEAMS”) | **Secondary** | Useful only if it helps establish result size; use normal sentence case. |

### Run Query

| Page / component | Information or dialog | Classification / verdict | Reason |
|---|---|---|---|
| `QueryLab.jsx` | Approved query/concept tabs, query builder filters, preview/run, result set | **Essential** | Distinct query workflows; explain in plain language what each mode does. |
| `QueryLab.jsx` | SQL editor, Copy, Format, Save, Clear, Explain, Run, Sandbox toggle | **Essential actions; simplify copy** | Keep controls; Clear should be labeled as clearing the editor/results. Sandbox warning and rollback behavior are essential when enabled. |
| `QueryLab.jsx` | Save query name field, Save/Cancel, error | **Essential; keep inline** | Required to save a reusable query; give the field a visible label and specific action copy. |
| `SavedPanel.jsx` | Saved name, SQL text, rename/delete, refresh, count | **Essential / Secondary** | Name and load action are primary; SQL preview/count are secondary; ID is not displayed. |
| `SavedPanel.jsx` | Immediate trash delete | **Destructive gap** | Confirmation or proven Undo is missing; delete errors are swallowed. |
| `HistoryPanel.jsx` | Query text, status, date, duration/rows | **Essential / Secondary** | Status and query name/text help identify prior work; log ID is **Noise** if exposed. ISO time should be human-readable and unambiguous. |
| `SchemaBrowser.jsx` | Table names, columns, type, PK/FK, nullable marker | **Essential for SQL work** | Preserve schema data; expand terse symbols with accessible names and reduce implementation-heavy labels where possible. |
| Query result cards / explain cards | Raw SQL fields repeated in `RecordCard`, generic result subtitle, raw IDs | **Secondary / Noise** | Prefer a table for tabular output; keep only columns that help answer the query. Detail modal is redundant. |
| Error/result banners | SQL engine error, execution state, row counts, sandbox affected rows and rollback proof | **Essential** | Needed to understand outcome and safety; use plain-language remediation alongside technical detail. |

## Top 10 changes by impact

1. Remove generic record-inspector modals where the row already contains the useful information; expose genuinely secondary team/player context inline.
2. Give create/edit forms entity-specific titles and buttons, e.g. “Add tournament” and “Save changes to Valorant Championship”.
3. Keep destructive confirmation, name the record and entity, explain consequence, and replace browser-default labels with “Delete tournament” / “Keep it”.
4. Add an explicit confirmation or reliable Undo for saved-query deletion; surface delete errors instead of silently refreshing.
5. Replace game, venue, tournament, sponsor, team, and coach IDs with readable names in lists, cards, selectors, and detail contexts; retain IDs only as small metadata where useful.
6. Make match cards and result entry show the two team names and scores prominently; change team/match selectors from numeric IDs to names.
7. Use one tournament date range with duration and localized start time; format currency and number values consistently.
8. Remove repeated headings/subtitles and empty-value placeholders, especially card category labels, IDs, duplicate status, and blank fields.
9. Merge Sponsor directory and agreement browsing into an obvious relationship workflow without duplicating the same toolbar twice.
10. Label every icon-only action accessibly, make hidden-on-hover actions discoverable, and give every remaining dialog correct labeling, Escape behavior, focus trap, and focus return.

## Estimated clicks for common tasks

Estimates count a click/activation per navigation, toolbar action, form field focus/selection, submission, and confirmation. They assume the user is signed in, knows the target record, and has no typing cost; before/after are estimates, not telemetry. “Before” reflects the current UI; “After” assumes the proposed changes are approved and implemented.

| Task | Before | After | Basis |
|---|---:|---:|---|
| Add a tournament | ~10 | ~10 | Navigate, Add, complete 7 fields, submit. Readable choices reduce lookup errors but do not reduce the number of form actions. |
| Edit a team | ~3 | ~3 | Navigate, edit icon, save form. Keep the form boundary; clearer icon label and title reduce uncertainty. |
| Check a match result | ~2 | ~1 | Navigate to Matches, then open generic match detail; proposed score-forward row surfaces the result directly. |
| Find a player | ~2 | ~2 | Navigate to Players, focus search; proposed list keeps the same efficient path. |
| Run a saved query | ~3 | ~2 | Navigate, click saved query to load it, click Run; proposed saved-query row can expose a direct Run action. |

*Click counts exclude typing and keyboard-only interactions; current clicks vary based on whether results are visible on the first page and whether the user chooses a card or a toolbar action. The implementation retains the estimated after paths above. An interactive walkthrough could not be run because the sandbox rejected local dev-server binding (`listen EPERM`), so these after counts are estimates, not observed clicks.*

## Implementation status

Statuses below map each row and top-impact item above to the completed implementation. “Changed” identifies a deliberate implementation that still meets the audit goal but uses a different interaction than the initial recommendation.

### Shared shell and sign-in

| Audit item | Status | Implementation note |
|---|---|---|
| Shared header title, subtitle, API state | Done | Added concise descriptions under all route titles; retained API health state. |
| Sidebar destinations, account, SQL badge | Done | Removed duplicate SQL badge; kept nav and account actions. |
| Login form and decorative copy | Done | Kept authentication and role explanation; removed redundant branding copy. |

### Overview

| Audit item | Status | Implementation note |
|---|---|---|
| Overview totals and sponsorship summary | Done | Kept useful totals; formatted amounts and large counts. |
| Duplicate section headings/decor | Done | Consolidated summary sections and added actionable shortcuts. |
| Overview orientation copy | Done | Replaced with a direct page description. |

### Teams

| Audit item | Status | Implementation note |
|---|---|---|
| Search, filter, sort, count, Add team | Done | Retained and labeled all controls. |
| Team scan facts | Done | Kept team, region, game, points, and roster. |
| Raw game/team/coach/member IDs and placeholder W/L | Done | Removed from cards; game/coach/player names are resolved. |
| Roster duplication/expansion | Done | Kept compact roster preview and inline full-roster expansion. |
| Empty region/coach values | Done | Suppressed when absent; coach remains in expanded details. |
| Pencil/trash actions | Done | Replaced icon-only actions with visible Edit/Delete labels and accessible names. |
| Click-through inspector | Done | Removed generic record inspector. |
| Team form foreign keys | Done | Game and coach fields use readable selectors. |

### Players

| Audit item | Status | Implementation note |
|---|---|---|
| Search, country filter, sort, count, Add player | Done | Retained the list controls. |
| Gamer tag, country, team and email | Done | Kept primary facts; email and birth date are behind inline details. |
| Birth date, ID and empty fields | Done | Hid ID and absent country/email; formatted birth date in expanded details. |
| Active team and team list | Done | Kept readable team membership inline. |
| Click-through inspector | Done | Removed generic record inspector. |
| Add/edit fields | Done | Kept existing editable fields and made the form accessible. |

### Tournaments

| Audit item | Status | Implementation note |
|---|---|---|
| Search, status filter, sort, count, Add tournament | Done | Kept the primary controls. |
| Name, game, venue, dates, prize pool, status | Done | Resolved names, formatted date range and currency, and kept one status badge. |
| Duplicate date facts, IDs and category subtitles | Done | Combined date range; removed raw IDs and repeated type labels from cards. |
| Tournament inspector | Done | Removed generic inspector. |
| Tournament form fields | Done | Kept the form with readable game/venue choices. |
| Standings/bracket and match facts | Done | Kept competition facts; localized event time and removed unnecessary internal metadata. |
| Registration team ID/seed | Changed | Team is now selected by readable name; optional seed remains because it changes bracket ordering. |
| Competition headings and time | Done | Simplified headings and formatted local time. |

### Matches

| Audit item | Status | Implementation note |
|---|---|---|
| Fixture schedule form | Done | Uses tournament, team and venue names with existing schedule route/payload. |
| Result form | Done | Uses readable match and participant selectors and keeps score entry. |
| Duplicate admin/operations headings | Done | Kept action-specific schedule and result headings. |
| Search, status filter, sort, count, Add match | Done | Retained generic list controls. |
| Match result/timing/status card facts | Done | Surfaces sides, scores, tournament, round, localized time and one status badge. |
| Raw match/tournament/venue IDs and timestamp | Done | Hidden from cards; relations are batched and timestamps localized. |
| Match inspector | Done | Removed generic inspector. |

### Sponsors

| Audit item | Status | Implementation note |
|---|---|---|
| Sponsor/agreement navigation and duplicated toolbars | Done | Added a single directory/agreement view switch with one active entity toolbar. |
| Sponsor contact details | Done | Kept name/contact/site; blank site is omitted. |
| Agreement relationship and amount/date | Done | Displays readable sponsor/tournament names, formatted amount and date. |
| Sponsor/tournament IDs | Done | Replaced with readable names in view and selectors in forms. |
| Generic inspector | Done | Removed generic inspector. |

### Leaderboard

| Audit item | Status | Implementation note |
|---|---|---|
| Game filter, team search, rank, game, points | Done | Kept main comparison facts and list controls. |
| Raw analytics fields/category labels/IDs | Done | Removed generic raw-field cards; points are formatted. |
| Team ranking inspector | Done | Removed generic inspector. |
| Group count | Done | Kept count in sentence case. |

### Run Query

| Audit item | Status | Implementation note |
|---|---|---|
| Approved/concept tabs, builder, preview/run, result | Done | Preserved both query workflows and converted outputs to compact tables. |
| Editor actions and sandbox safety | Done | Kept controls; clarified action labels, safety copy and editor accessibility. |
| Save query name, save/cancel/error | Done | Kept save as a labeled inline form with specific copy. |
| Saved name, SQL preview, actions, count | Done | Added direct Run, always-visible labeled actions and count; retained query text as secondary context. |
| Saved query deletion | Changed | Deletes immediately with a working Undo toast that recreates the saved name and SQL through the existing API; errors are surfaced. |
| Query history | Done | Kept status, relative time, row count and duration; IDs remain hidden. |
| Schema browser | Done | Kept table and column details; added accessible expand/insert/preview controls. |
| Result/explain cards and raw IDs | Done | Replaced card grids with tables and a concise access-plan table. |
| Query error/result/sandbox messaging | Done | Kept outcome and rollback details with remediation guidance. |

### Dialog inventory and top 10 changes

| Audit item | Status | Implementation note |
|---|---|---|
| Record create/edit form (KEEP + SIMPLIFY) | Done | Entity-specific title and primary action; focus trap, Escape, return focus, and one primary action. |
| Generic record detail (REMOVE/INLINE) | Done | Removed the dialog; relevant team/player details are inline. |
| Native delete confirmation (KEEP + SIMPLIFY) | Done | Replaced with named app dialog, consequences, and specific Delete/Keep actions. |
| Inline query save (KEEP INLINE + SIMPLIFY) | Done | Explicitly labeled name field and specific controls. |
| Inline saved-query rename | Done | Visible accessible controls and inline error. |
| Saved query delete (Undo/error handling) | Changed | Uses immediate delete plus functional Undo instead of confirmation; this is reversible via the existing save route. |
| Top 10 #1 inspector removal | Done | Generic inspector removed. |
| Top 10 #2 entity-specific forms | Done | Add/edit titles and actions name the record/entity. |
| Top 10 #3 destructive confirmation | Done | Entity-named destructive dialog explains the deletion. |
| Top 10 #4 saved-query delete recovery | Changed | Uses Undo and surfaces errors. |
| Top 10 #5 readable foreign-key names | Done | Batched existing list reads resolve relationships. |
| Top 10 #6 match sides and results | Done | Match cards/forms surface named sides and scores. |
| Top 10 #7 dates and number formatting | Done | Localized dates, human date ranges, currency and number separators. |
| Top 10 #8 duplicate headings/empty values/status | Done | Removed or hid repeated labels and blank values. |
| Top 10 #9 sponsor workflow | Done | Single view toggle and one active toolbar. |
| Top 10 #10 icon labels/dialog accessibility | Done | Visible action labels or accessible names; shared modal handles focus and Escape. |

### Verification status

| Check | Status | Note |
|---|---|---|
| Production build | Done | `npm run build` succeeds; Vite reports the existing bundle-size advisory (>500 kB). |
| Tests | Done | Available backend test `node --test tests/security-validator.test.js` passes (1 test); no frontend test script exists. |
| Linter and type check | Skipped | The frontend package defines neither `lint` nor `typecheck`; backend package defines neither. |
| Interactive five-task click walkthrough | Skipped | Dev-server listen failed with `EPERM` on localhost and `0.0.0.0`; after values in the table remain estimates, not observed counts. |
| Native confirm/alert and nested dialog search | Done | No `window.confirm`, `window.alert`, or generic inspector references remain; only the create/edit and destructive dialogs remain and they are mutually exclusive actions. |
