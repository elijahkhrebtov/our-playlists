import { eq } from "drizzle-orm";
import { db } from "./index";
import { audioFeatures, entries, playlists, tracks } from "./schema";
import { compareTaste } from "../lib/compare";
import type { TasteTrack } from "../lib/taste";

export async function taste() {
  const rows = await db
    .select({
      list: playlists.id,
      id: entries.id,
      legacy: entries.legacyId,
      n: tracks.title,
      a: tracks.artistCredit,
      features: audioFeatures.features,
    })
    .from(playlists)
    .leftJoin(entries, eq(entries.playlistId, playlists.id))
    .leftJoin(tracks, eq(tracks.id, entries.trackId))
    .leftJoin(audioFeatures, eq(audioFeatures.trackId, tracks.id))
    .where(eq(playlists.position, 0))
    .orderBy(playlists.id, entries.position);
  const lists = new Map<string, TasteTrack[]>();
  for (const row of rows) {
    const tracks = lists.get(row.list) ?? [];
    if (row.id)
      tracks.push({
        id: row.legacy ?? row.id,
        n: row.n!,
        a: row.a!,
        features: row.features,
      });
    lists.set(row.list, tracks);
  }
  return compareTaste(lists);
}
