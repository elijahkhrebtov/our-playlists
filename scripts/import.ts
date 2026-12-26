import { sql } from "drizzle-orm";
import { metaQuery } from "../lib/music";
import { randomUUID as uuid } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import assert from "node:assert/strict";
import { db } from "../db";
import {
  members,
  playlists,
  entries,
  tracks,
  artists,
  albums,
  trackArtists,
  sources,
} from "../db/schema";
import { collection } from "../db/collection";
import { load } from "./legacy";
import { compare } from "../lib/compare";

async function run() {
  const people = load();
  const users: (typeof members.$inferInsert)[] = [];
  const lists: (typeof playlists.$inferInsert)[] = [];
  const songs = new Map<string, typeof tracks.$inferInsert & { id: string }>();
  const credits: (typeof trackArtists.$inferInsert)[] = [];
  const providers: (typeof sources.$inferInsert)[] = [];
  const items: (typeof entries.$inferInsert)[] = [];
  const bands = new Map<string, { id: string; name: string }>();
  const records = new Map<string, { id: string; name: string }>();
  const titles: Record<string, string> = {};
  for (const [position, m] of people.entries()) {
    const [name, telegram] = m.name.split(" - @");
    const memberId = uuid(),
      playlistId = uuid();
    const original: Record<string, string>[] = parse(
      readFileSync("data/csv/" + name + ".csv"),
      { columns: true, bom: true, skip_empty_lines: true },
    );
    const byId = new Map(original.map((r) => [r["Spotify - id"], r]));
    users.push({ id: memberId, name, telegram, position });
    lists.push({
      id: playlistId,
      memberId,
      name: original[0]["Playlist name"],
      position: 0,
    });
    for (const [i, t] of m.tracks.entries()) {
      const row = t.sp ? byId.get(t.sp) : undefined;
      if (t.sp) assert(row, "Missing original export row");
      if (row) titles[t.id] = row.Album;
      const key = t.sp ?? "legacy:" + t.id;
      let track = songs.get(key);
      if (!track) {
        const id = uuid();
        const albumKey = JSON.stringify([row?.["Artist name"], row?.Album]);
        const album = records.get(albumKey) ?? {
          id: uuid(),
          name: row?.Album ?? "",
        };
        if (row) records.set(albumKey, album);
        track = {
          id,
          title: t.n,
          artistCredit: t.a,
          albumId: row ? album.id : null,
          isrc: row?.ISRC,
        };
        songs.set(key, track);
        for (const [position, name] of t.a.split(", ").entries()) {
          const artist = bands.get(name) ?? { id: uuid(), name };
          bands.set(name, artist);
          credits.push({ trackId: id, artistId: artist.id, position });
        }
        for (const [provider, externalId] of [
          ["spotify", t.sp],
          ["youtube", t.yt],
          ["local", t.file],
        ] as const) {
          if (externalId) providers.push({ trackId: id, provider, externalId });
        }
      }
      assert.equal(track.title, t.n);
      assert.equal(track.artistCredit, t.a);
      items.push({
        legacyId: t.id,
        trackId: track.id,
        playlistId,
        position: i,
      });
    }
  }
  // Neon sends all inserts as one transaction. Existing playlists are never overwritten.
  if (!(await db.select({ id: members.id }).from(members).limit(1)).length) {
    await db.batch([
      db.insert(members).values(users),
      db.insert(playlists).values(lists),
      db.insert(artists).values([...bands.values()]),
      db.insert(albums).values([...records.values()]),
      db.insert(tracks).values([...songs.values()]),
      db.insert(trackArtists).values(credits),
      db.insert(sources).values(providers),
      db.insert(entries).values(items),
    ]);
  }

  const result = await collection();

  assert.deepEqual(result.people, people);
  for (const [id, al] of Object.entries(titles))
    assert.equal(result.metadata[id]?.al, al);
  // Only backfill missing legacy artwork after verifying the collection.
  const legacy = JSON.parse(readFileSync("data/cache.json", "utf8"));
  const artwork = people.flatMap((m) =>
    m.tracks.flatMap((t) => {
      const img = legacy["meta:" + metaQuery(t).toLowerCase()]?.img;
      return !result.metadata[t.id]?.img &&
        img?.startsWith("https://is1-ssl.mzstatic.com/")
        ? [{ id: t.id, img }]
        : [];
    }),
  );
  if (artwork.length)
    await db.execute(sql`update tracks t set fallback_image = a.img
 from playlist_tracks e join jsonb_to_recordset(${JSON.stringify(artwork)}::jsonb) as a(id text,img text) on e.legacy_id=a.id
 where t.id=e.track_id and t.fallback_image is null`);
  const matches = compare(result.people);
  console.log({
    members: users.length,
    entries: items.length,
    tracks: songs.size,
    albums: records.size,
    artists: bands.size,
    shared: matches.songs.length,
    sharedArtists: matches.artists.length,
  });
}
run().catch((e) => {
  console.error(
    "Import or verification failed",
    e.cause?.code ?? e.name,
    e.code === "ERR_ASSERTION" ? e.message.slice(0, 240) : "",
  );
  process.exitCode = 1;
});
