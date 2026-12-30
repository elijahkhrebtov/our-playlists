import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { albums, tracks, trackGenres } from "../db/schema";
import { confidenceRank, type Classification } from "../lib/genres";
import {
  apple,
  cache,
  deezer,
  musicBrainz,
  type Lookup,
} from "./genre-sources";
import { byAlbum, byRecording, bySong } from "./genre-match";

async function main() {
  const store = cache(process.env.GENRE_CACHE ?? ".genre-cache");
  const rows = await db
    .select({
      id: tracks.id,
      n: tracks.title,
      a: tracks.artistCredit,
      isrc: tracks.isrc,
      album: albums.name,
      previous: trackGenres.classification,
    })
    .from(tracks)
    .leftJoin(albums, eq(tracks.albumId, albums.id))
    .leftJoin(trackGenres, eq(tracks.id, trackGenres.trackId));
  for (const t of rows) t.isrc = t.isrc?.toUpperCase() ?? null;
  function codes(list: Lookup[]) {
    return [...new Set(list.flatMap((t) => (t.isrc ? [t.isrc] : [])))];
  }
  function classify(t: Lookup) {
    return (
      (t.isrc ? byRecording(t, store.mb(t.isrc)) : null) ??
      bySong(t, store.apple(t.id)) ??
      (t.isrc ? byAlbum(t, store.dz(t.isrc)) : null)
    );
  }
  if (!process.argv.includes("--offline")) {
    const pending = rows.filter((t) => !t.previous);
    // Busy responses are transient. Each pass skips completed batches.
    const isrcs = codes(pending);
    for (let pass = 0; pass < 4; pass++) {
      const missing = isrcs.filter((code) => !store.mb(code));
      if (!missing.length) break;
      await musicBrainz(missing, store);
    }
    await deezer(codes(pending.filter((t) => !classify(t))), store);
    await apple(
      pending.filter((t) => !classify(t)),
      store,
    );
  }
  const counts = { musicbrainz: 0, itunes: 0, deezer: 0, unknown: 0 };
  const values: { trackId: string; classification: Classification }[] = [];
  for (const t of rows) {
    const match = classify(t);
    if (
      match &&
      (!t.previous ||
        confidenceRank[match.confidence] >=
          confidenceRank[t.previous.confidence])
    ) {
      counts[match.source]++;
      values.push({ trackId: t.id, classification: match });
    } else counts[t.previous?.source ?? "unknown"]++;
  }
  console.log("Всего", rows.length, counts);
  if (!values.length || process.argv.includes("--dry-run")) return;
  await db
    .insert(trackGenres)
    .values(values)
    .onConflictDoUpdate({
      target: trackGenres.trackId,
      set: {
        classification: sql`excluded.classification`,
        importedAt: sql`now()`,
      },
      setWhere: sql`${trackGenres.classification} is distinct from excluded.classification`,
    });
}
main().catch(() => {
  console.error(
    "Не удалось импортировать жанры. Проверьте подключение, миграции и кэш.",
  );
  process.exitCode = 1;
});
