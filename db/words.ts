import { eq } from "drizzle-orm";
import { db } from "./index";
import { trackWords, entries, playlists, tracks } from "./schema";
import { compareWords } from "../lib/lexicon";
import type { WordTrack } from "../lib/words";

export async function wordProfiles() {
  const rows = await db
    .select({
      list: playlists.id,
      id: entries.id,
      legacy: entries.legacyId,
      n: tracks.title,
      a: tracks.artistCredit,
      words: trackWords.words,
    })
    .from(playlists)
    .leftJoin(entries, eq(entries.playlistId, playlists.id))
    .leftJoin(tracks, eq(tracks.id, entries.trackId))
    .leftJoin(trackWords, eq(trackWords.trackId, tracks.id))
    .where(eq(playlists.position, 0))
    .orderBy(playlists.id, entries.position);
  const lists = new Map<string, WordTrack[]>();
  for (const row of rows) {
    const tracks = lists.get(row.list) ?? [];
    if (row.id)
      tracks.push({
        id: row.legacy ?? row.id,
        n: row.n!,
        a: row.a!,
        words: row.words,
      });
    lists.set(row.list, tracks);
  }
  return compareWords(lists);
}
