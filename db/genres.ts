import { eq } from "drizzle-orm";
import { db } from "./index";
import { trackGenres, entries, playlists, tracks } from "./schema";
import { compareGenres } from "../lib/compare";
import type { GenreTrack } from "../lib/genres";

export async function genreProfiles() {
  const rows = await db
    .select({
      list: playlists.id,
      id: entries.id,
      legacy: entries.legacyId,
      n: tracks.title,
      a: tracks.artistCredit,
      classification: trackGenres.classification,
    })
    .from(playlists)
    .leftJoin(entries, eq(entries.playlistId, playlists.id))
    .leftJoin(tracks, eq(tracks.id, entries.trackId))
    .leftJoin(trackGenres, eq(trackGenres.trackId, tracks.id))
    .where(eq(playlists.position, 0))
    .orderBy(playlists.id, entries.position);
  const lists = new Map<string, GenreTrack[]>();
  for (const row of rows) {
    const tracks = lists.get(row.list) ?? [];
    if (row.id)
      tracks.push({
        id: row.legacy ?? row.id,
        n: row.n!,
        a: row.a!,
        classification: row.classification,
      });
    lists.set(row.list, tracks);
  }
  return compareGenres(lists);
}
