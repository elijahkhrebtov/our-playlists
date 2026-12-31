import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { tracks, trackWords } from "../db/schema";
import { countWords } from "../lib/lexicon";
import type { WordCounts } from "../lib/words";
import { cache } from "./genre-sources";
import { lrclib, lyricsKey, matchLyrics } from "./lyrics";

async function main() {
  const store = cache(process.env.LYRICS_CACHE ?? ".lyrics-cache");
  const rows = await db
    .select({
      id: tracks.id,
      n: tracks.title,
      a: tracks.artistCredit,
      previous: trackWords.trackId,
    })
    .from(tracks)
    .leftJoin(trackWords, eq(tracks.id, trackWords.trackId));
  if (!process.argv.includes("--offline")) {
    const songs = new Map(
      rows.filter((t) => !t.previous).map((t) => [lyricsKey(t), t]),
    );
    // Busy responses are transient. Each pass skips completed songs.
    for (let pass = 0; pass < 3; pass++) {
      const missing = [...songs].filter(([key]) => !store.lyrics(key));
      if (!missing.length) break;
      await lrclib(
        missing.map(([, t]) => t),
        store,
      );
    }
  }
  const values: { trackId: string; words: WordCounts }[] = [];
  let known = 0;
  for (const t of rows) {
    const text = matchLyrics(t, store.lyrics(lyricsKey(t)));
    if (text) values.push({ trackId: t.id, words: countWords(text) });
    if (text || t.previous) known++;
  }
  console.log("Тексты есть у", known, "из", rows.length);
  if (!values.length || process.argv.includes("--dry-run")) return;
  await db
    .insert(trackWords)
    .values(values)
    .onConflictDoUpdate({
      target: trackWords.trackId,
      set: { words: sql`excluded.words`, importedAt: sql`now()` },
      setWhere: sql`${trackWords.words} is distinct from excluded.words`,
    });
}
main().catch(() => {
  console.error(
    "Не удалось импортировать слова. Проверьте подключение, миграции и кэш.",
  );
  process.exitCode = 1;
});
