# Фонотека

This guide applies to the whole repository. Keep the generated Next.js blocks below intact.

## Development

- Use Node 24 and npm. Install dependencies with `npm ci` and start the local server with `npm run dev`. To choose a port, use `npm run dev -- -p 3210`.
- Keep `NEON_CONN_STRING`, `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in the ignored root `.env`. Keep credentials server-side and out of logs, fixtures and commits.
- The app is a read-only music library. Visitors can browse, play and compare playlists without signing in.

## UI and playback

- Write interface text, accessibility labels and errors in Russian. Preserve original playlist titles and artist credits. Use the existing Russian pluralization helpers for counts.
- Design for phones first. Reuse Golos Text, Lucide icons, Radix controls and the theme variables in `app/globals.css`. Keep surfaces flat, avoid gradients and promotional copy, and support system, light and dark themes.
- Keep the shared player mounted across navigation. The library layout and `app/collection.tsx` own the shell and TanStack Query client. `app/player.tsx` owns the queue, provider controls and playback lifecycle.
- Keep the Spotify and YouTube selector visible before playback. Spotify embeds handle playback independently of server-side catalog credentials. A preview is a valid playback result.
- Preserve shareable playlist slugs, track anchors and comparison URLs. Check that direct navigation, refresh and browser history work after routing changes.

## Data and matching

- Neon PostgreSQL is the runtime source of truth. Read through Drizzle in `db/` and expose data through `app/[endpoint]/route.ts`. The CSV exports and legacy cache are import fixtures.
- Change `db/schema.ts`, run `npm run db:generate` and review the generated SQL. Commit migrations and Drizzle metadata together. Check which database the environment targets before running commands that write to it.
- For a fresh database, run `npm run db:migrate`, `npm run db:import`, then `npm run db:links`. See `README.md` for the behavior on an existing collection.
- Keep Spotify lookups limited to known track IDs. Reuse the cache and persisted rate limits in `db/catalog.ts`. Keep browsing functional when Spotify is unavailable.
- Use imported titles and artist credits for comparisons. Keep normalization in `lib/music.ts` and matching in `lib/compare.ts`. Count each composition and primary artist once per playlist. Preserve the distinction between symmetric Jaccard similarity and each playlist's directional overlap.

## Changelog and Telegram announcements

- When finishing a user-facing feature or significant fix, prepend one `##` entry to `CHANGELOG.md` in the same commit as the change. Combine related changes shipping together in the top entry. Leave the file untouched for internal changes.
- Start each entry with a version and a short Russian headline, for example `## 0.12.1 · Новые плейлисты`. Treat the original unversioned «Личный профиль и приватность» entry as 0.11.1. Leave published entries unchanged.
- Bump the version once per new announcement. For a feature release, increment the minor number and reset the patch to 1 (0.12.3 → 0.13.1). For a release with only small fixes, increment the patch (0.12.3 → 0.12.4). Keep the major number at 0. Deployments without an announcement keep the current version.
- After a blank line, write a plain-text list in Russian for listeners. Start each item with a relevant emoji as the bullet, one feature or fix per item. Say what changed and where to find it. Separate items with a blank line.
- The sender adds «Фонотека · » and an «Открыть Фонотеку» button linking to the live app. Only the first entry is published. Keep the whole message within 4096 characters and omit private data and implementation details.
- Preview with `node scripts/announce.mjs` and run `node --test scripts/announce.test.mjs`. Use `node --env-file=.env scripts/announce.mjs --check` to verify the local destination without posting.
- Keep `TG_API_TOKEN`, `TG_CHAT_ID` and optional `TG_THREAD_ID` in the ignored local `.env` and GitHub Actions secrets. The Actions variable `TG_AUTO_ANNOUNCE=true` enables automatic posting after Vercel reports success for the current `main` commit.
- After a release push, check the Telegram announcements workflow and the `telegram/announcement` status on the latest commit touching `CHANGELOG.md`. Editing an older entry can resend the top entry. Local `--send` bypasses duplicate protection. If delivery is uncertain, check the chat before retrying manually.

## Verification

- For application changes, run `npm run build`, `npm run typecheck`, then `npm test`. Playwright starts the production build on port 3202, so rebuild after code changes. Use `CHROME` to select an existing Chromium executable.
- Browser tests expect the migrated collection and mock external music services. Keep provider tests deterministic and distinguish simulated playback from live playback in reports.
- For UI changes, check narrow mobile and desktop layouts, both color themes, long titles and the bottom player. For matching changes, cover duplicate versions, zero overlap and group selections in `tests/matches.spec.ts`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
