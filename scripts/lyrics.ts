import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { catalogueKey, songKey, type Song } from "../lib/music";
import { request, warn, type Cache } from "./genre-sources";

const lyrics = z.object({
  artistName: z.string().nullish(),
  trackName: z.string().nullish(),
  plainLyrics: z.string().nullish(),
});
export type Lyrics = z.infer<typeof lyrics>;

// Versions of one composition share a lookup.
export const lyricsKey = (t: Song) =>
  createHash("sha1").update(songKey(t)).digest("hex");

const plain = (t: Song) =>
  catalogueKey({ a: t.a, n: t.n.replace(/['’]/g, "") });
export function matchLyrics(t: Song, results: Lyrics[] = []) {
  return (
    results.find(
      (r) =>
        r.plainLyrics &&
        plain({ a: r.artistName ?? "", n: r.trackName ?? "" }) === plain(t),
    )?.plainLyrics ?? null
  );
}

export async function lrclib(songs: Song[], store: Cache) {
  async function search(query: Record<string, string>) {
    // The service rejects bursts, so requests go one at a time.
    await wait(1000);
    const url =
      "https://lrclib.net/api/search?" + new URLSearchParams(query).toString();
    return z.array(lyrics).parse(await request(url));
  }
  for (const [i, t] of songs.entries()) {
    const a = t.a.split(/[,;]/)[0];
    const n = t.n.replace(/\s[-–—]\s.*$|\s*[([].*?[)\]]/g, "").trim() || t.n;
    try {
      const found = await search({ track_name: n, artist_name: a });
      if (!matchLyrics(t, found))
        found.push(...(await search({ q: a + " " + n })));
      store.save("lrclib-" + lyricsKey(t), found);
    } catch (e) {
      warn("LRCLIB", e);
      await wait(3000);
    }
    if ((i + 1) % 50 === 0) console.log("LRCLIB", i + 1, "/", songs.length);
  }
}
