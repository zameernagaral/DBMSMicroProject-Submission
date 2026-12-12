# Arena Control frontend

React + Vite + Tailwind client for the Esports Management System.

## Run locally

1. Start the MySQL database and API using the steps in `../backend/README.md`.
2. In this directory, run `npm install`.
3. Copy `.env.example` to `.env` if the API is not at `http://localhost:3000/api`; update `VITE_API_URL`.
4. Run `npm run dev` and open the Vite URL (normally `http://localhost:5173`).
5. Sign in with a bootstrapped admin to manage records, or an account with the `viewer` role to browse read-only.

## Pages

Overview dashboard, teams, players, tournaments with standings/bracket, matches, sponsors, leaderboard, and Run Query. CRUD forms are shown only to admins. Tables support search, filtering where the entity has a status/region/country field, and pagination. The query lab displays a curated set of fixed read-only SQL statements and their output; it does not accept arbitrary SQL.

## Development kit and QA

- Open `http://localhost:5173/dev/kit` on the Vite development server. The kit uses sample data and runs without the API or MySQL.
- Run `npm exec -- playwright install chromium` once in `frontend/`, then run `npm run vql` for both viewports. The command starts Vite when needed and saves screenshots to `frontend/shots/`.
- Run `npm run test`, `npm run typecheck`, and `npm run lint` for the scaffold. Run `npm run format` to format TypeScript sources.
- Instrument Serif, Inter, and IBM Plex Mono are served locally from `public/fonts/`. The font files are Google Fonts Latin WOFF2 distributions. Their SIL Open Font License notices are in the same directory.
- `AppShell` accepts a CSS-token palette from a future `site_settings` response. The shell validates allowed hex colors and contrast before applying the palette.

## Production

Build the frontend with `npm run build`. Run the existing backend with `NODE_ENV=production` behind HTTPS to serve `frontend/dist` and `/api` together, with enforced CSP, HSTS, and HTTP 404 responses for unknown pages and the development kit.
