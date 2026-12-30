import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { audioFeatures, sources, tracks } from "../db/schema";
import { matchFeatures } from "../lib/reccobeats";

async function lookup(ids: (string | null)[]) {
  const keys = [...new Set(ids.filter((x): x is string => !!x))].sort();
  const result: unknown[] = [];
  for (let i = 0; i < keys.length; i += 40) {
    const batch = keys.slice(i, i + 40);
    await wait(750);
    const response = await fetch(
      "https://api.reccobeats.com/v1/audio-features?ids=" + batch.join(","),
      { signal: AbortSignal.timeout(30000) },
    );
    if (response.status === 404) continue;
    if (!response.ok)
      throw new Error(
        "ReccoBeats HTTP " +
          response.status +
          " · Retry-After " +
          (response.headers.get("retry-after") ?? "—"),
      );
    const data = await response.json();
    if (!Array.isArray(data?.content))
      throw new Error("Неожиданный ответ ReccoBeats");
    result.push(...data.content);
  }
  return result;
}

async function run() {
  const pending = await db
    .select({
      trackId: tracks.id,
      spotify: sources.externalId,
      isrc: tracks.isrc,
    })
    .from(tracks)
    .leftJoin(
      sources,
      and(eq(sources.trackId, tracks.id), eq(sources.provider, "spotify")),
    )
    .leftJoin(audioFeatures, eq(audioFeatures.trackId, tracks.id))
    .where(isNull(audioFeatures.trackId));
  const file = process.argv[2];
  const records: unknown[] = file
    ? JSON.parse(await readFile(file, "utf8"))
    : await lookup(
        pending.map((t) =>
          t.spotify && /^[a-zA-Z0-9]{22}$/.test(t.spotify) ? t.spotify : null,
        ),
      );
  if (!Array.isArray(records))
    throw new Error("Нужен массив записей ReccoBeats");
  if (!file) {
    const direct = matchFeatures(pending, records);
    const missing = pending.filter((t) => !direct.has(t.trackId));
    records.push(
      ...(await lookup(
        missing.map((t) =>
          t.isrc && /^[A-Z0-9]{12}$/i.test(t.isrc)
            ? t.isrc.toUpperCase()
            : null,
        ),
      )),
    );
  }
  const values = Array.from(
    matchFeatures(pending, records),
    ([trackId, match]) => ({ trackId, ...match }),
  );
  const added = values.length
    ? await db
        .insert(audioFeatures)
        .values(values)
        .onConflictDoNothing()
        .returning({ id: audioFeatures.trackId })
    : [];
  console.log("Добавлено записей:", added.length, "из", pending.length);
}
run().catch((e) => {
  console.error(
    "Не удалось загрузить характеристики",
    e.message?.startsWith("ReccoBeats HTTP")
      ? e.message
      : (e.cause?.code ?? e.name),
  );
  process.exitCode = 1;
});
