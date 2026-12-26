import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { collection } from "../db/collection";
import links from "../data/links.json";
async function run() {
  const { playlists } = await collection();
  for (const link of links) {
    const p = playlists.find((p) => p.telegram === link.telegram);
    assert(
      p &&
        p.title === link.title.trim() &&
        (!p.spotifyId || p.spotifyId === link.spotifyId),
      "Check playlist mapping for " + link.slug,
    );
  }
  const result =
    await db.execute(sql`update playlists p set slug=l.slug, cover=l.cover, spotify_id=l."spotifyId"
 from members m, jsonb_to_recordset(${JSON.stringify(links)}::jsonb) l(telegram text,slug text,cover text,"spotifyId" text)
 where m.id=p.member_id and m.telegram=l.telegram and p.position=0
 returning p.slug`);
  assert.equal(result.rows.length, links.length);
  console.log("Linked playlists:", result.rows.length);
}
run().catch((e) => {
  console.error(
    e.code === "ERR_ASSERTION" ? e.message : "Unable to link playlists",
  );
  process.exitCode = 1;
});
