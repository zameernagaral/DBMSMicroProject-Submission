# Arena Control design

**Approved direction** — A · Tournament program.

This draft uses the project README, frontend routes, and tracked UX audit. The requested PRD, architecture, user flows, content, reference URLs, and brand/reference folders are absent from the checkout. No external references were inspected.

## Visual identity

- Give tournament names, matchups, and ranks the strongest visual weight. Use fine rules and aligned columns to make standings and results easy to scan.
- Use Instrument Serif for the homepage headline and page titles. Set the hero at 80/76 px desktop and 48/48 px mobile, with `-0.035em` tracking. Use Inter at 16/24 px for body, 14/20 px for controls, and 13/18 px for secondary data. Use tabular figures for scores and ranks and IBM Plex Mono for SQL.
- Use a 4 px spacing base. Allow 64 px between desktop sections and 40 px on mobile, 24/16 px within sections, and 8/12 px between related controls.
- Use opaque surfaces with fine rules, 6 px corners, and one restrained edge shadow on raised surfaces. Keep tables and ordinary sections flat. Reserve the single accent for active indicators, focus rings, and small controls, capped at 5% of the visible viewport. Use solid colors throughout and exclude purple and cyan gradients.
- Require at least 4.5:1 for text and 3:1 for meaningful control boundaries, icons, and focus indicators against adjacent colors. Give statuses text labels and use symbols when they help scanning. Use a 2 px accent focus ring with a 2 px offset and 44 px minimum tap targets.

## Shared top navbar

- Mount the same top shell on the homepage, signed-in user pages, and `/admin`. The tournament program is public. Signing in opens the viewer dashboard or admin overview according to the account role. Use a sticky 64 px bar at every breakpoint, an opaque surface, a 1 px bottom rule, and no resting shadow. Add a single `0 2px 8px rgb(0 0 0 / 8%)` shadow when content scrolls beneath it.
- Center the navbar and page content in a 1280 px maximum-width container with 32 px desktop gutters and 16 px below 760 px. Keep the **ARENA/CTRL** wordmark at the left as a Home link, nav links next, and the Account button right. Use Inter 16 px/700 for the wordmark and 14 px/600 for links and buttons.
- Desktop links are Overview, Tournaments, Matches, and Leaderboard. A Workspace disclosure contains Teams, Players, Sponsors, and Query Lab. Show an Admin disclosure to admins, with links to Admin overview, Tournaments, Matches, Teams & players, and Sponsors. Mark the active destination with an underline and `aria-current="page"`.
- At widths below 1024 px, show a labeled Menu button to the left of Account. It opens a full-width panel below the same bar, presenting the same destinations in order, including Admin links for admins. Support keyboard traversal, Escape to close and restore focus, and close on route selection.
- Use the same 44 px outline Account button and account menu across routes. Place task actions such as Add tournament or Schedule match in the page header. Start main content with one page title and keep it clear of the sticky header.
- Render `/admin` content inside the same container, with a page title and section actions. If an admin section has related views, use an optional 44 px subnav directly below the bar, such as Fixtures and Results within Matches. Keep admin destinations in the top navbar and omit a sidebar.

## Signature homepage hero

Pair the heading with an original SVG match sheet. Set the heading and primary link on the left and the sheet on the right, stacking them in that order on mobile. The sheet shows two seeded bracket lines meeting at a fixture. Build the sheet as a static label layer and a hinged overlay that traces one route through the bracket.

A labeled **Trace bracket** toggle swings the overlay by up to 8° on desktop and mobile. It exposes its state with `aria-pressed` and works with keyboard and touch. Animate only the overlay's transform and opacity for 220 ms on a compositor layer. Keep labels and actions steady. With `prefers-reduced-motion: reduce`, swap the highlighted path immediately. Keep the SVG decorative and use adjacent HTML for any real fixture information and links.

## Media licensing

Use original SVG or code visuals, user-provided brand assets, or media with a verified license for the intended use. Record the source, license, and required attribution before use. Exclude unlicensed stock imagery and check the font licenses before bundling.

## Visual directions

Use Direction A's tokens for implementation. Tokens below are ordered as canvas, surface, ink, muted ink, rule, and accent.

| Direction | Look | Fonts | Tokens |
| --- | --- | --- | --- |
| **A · Tournament program** | Warm paper and rust ink. The match sheet feels like a printed program with a transparent route overlay. | Instrument Serif + Inter | `#F6F3EB` `#FFFDF7` `#202920` `#515B50` `#697267` `#9C3C22` |
| **B · Fixture board** | Cool stone and deep green. Condensed headlines and squared-off bracket lines evoke a venue schedule board. | Barlow Condensed + Inter | `#EAEDEA` `#F8F9F6` `#1A2524` `#4C5A58` `#64706E` `#245746` |

Across both canvas and surface, minimum contrast is 6.39:1 for A body/muted text and 6.12:1 for B. Rules and accents are at least 4.51:1 in A and 4.36:1 in B. Use the surface token for text on filled accent controls.
