# Наша сотня

Read-only playlist browser built with Next.js, TypeScript, TanStack Query, Tailwind, Drizzle and Neon PostgreSQL. Browsing and comparisons require no visitor login.

## Run locally

Use Node 24 and run `npm ci`. Create an ignored `.env` in the project root with `NEON_CONN_STRING`, `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`. Keep all three server-side. Run `npm run dev` and open http://localhost:3000.

## Database

- Run `npm run db:migrate` to apply checked-in migrations. After changing db/schema.ts, use `npm run db:generate` and review the SQL first.
- On a fresh database run `npm run db:import`. The importer reads data/playlists.csv for membership, order and credits, the individual exports in data/csv for album names, playlist names and ISRCs, and data/cache.json for fallback artwork. These files are migration fixtures only.
- The initial inserts run in a single transaction. With existing members the importer verifies the original snapshot and only fills missing artwork. It never resets or synchronizes edited playlists.
- The UI shows each member's first playlist. Entries retain their legacy IDs for JSON exports. Identical Spotify track IDs share one track. Artist names and album titles with primary artist are provisional identities from the exports. Comparisons use the original credits and titles.

## Spotify

The server uses client credentials for catalog requests. Only Spotify IDs already in the database can be requested. Opening a playlist loads up to 50 tracks per batch. Successful metadata is cached in Neon for 24 hours and expired records are removed on subsequent catalog access. Spotify rate limits persist in provider_limits across restarts. While paused the app uses available cached metadata and imported album names and images. No background sync or Spotify user login is required.

Run `npm run spotify:check` to check one track through the same cache and cooldown. Playback uses Spotify embeds, YouTube or local audio under data/files. The optional header tint and YouTube video search depend on external page markup.

## Checks

Run `npm run typecheck`, `npm run build`, then `npm test`. Playwright uses the migrated snapshot and mocks external music requests. Install Chromium with `npx playwright install chromium` or set CHROME to an existing executable.
