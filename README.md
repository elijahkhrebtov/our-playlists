# Наша сотня

Run on Node 24 with `npm ci` and `npm run dev`. Open http://localhost:3000.

## Local data

The app is read-only. Change `data/playlists.csv` and refresh the page. Each row contains the participant name, unique track ID, title, artist, Spotify ID, YouTube ID and local audio filename. Keep unused service fields empty. Row order controls playlist order. An empty track ID represents a participant with no songs.

- `data/csv/` contains the original exports for reference.
- `data/cache.json` stores lookup results. Missing artwork, Spotify colors and YouTube searches use external services. Playback depends on provider availability and browser permissions.
- `data/files/` can hold local MP3 or FLAC files named with lowercase letters and digits, without an extension. JSON downloads omit local file references.

## Checks

Run `npm run typecheck` and `npm run build`. Install Chromium with `npx playwright install chromium`, then run `npm test` against the production build. Set CHROME to use an existing Chromium executable.
