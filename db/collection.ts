import { eq, and } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "./index";
import { members, playlists, entries, tracks, sources, albums } from "./schema";
import type { Member, Meta, Playlist } from "../lib/music";

export async function collection() {
  const sp = alias(sources, "spotify"),
    yt = alias(sources, "youtube"),
    file = alias(sources, "local");
  const rows = await db
    .select({
      member: members.id,
      playlistId: playlists.id,
      slug: playlists.slug,
      cover: playlists.cover,
      spotifyId: playlists.spotifyId,
      titleOfList: playlists.name,
      name: members.name,
      telegram: members.telegram,
      id: entries.id,
      trackId: entries.trackId,
      legacy: entries.legacyId,
      title: tracks.title,
      artist: tracks.artistCredit,
      album: albums.name,
      img: tracks.fallbackImage,
      spotify: sp.externalId,
      youtube: yt.externalId,
      file: file.externalId,
    })
    .from(members)
    .innerJoin(
      playlists,
      and(eq(playlists.memberId, members.id), eq(playlists.position, 0)),
    )
    .leftJoin(entries, eq(entries.playlistId, playlists.id))
    .leftJoin(tracks, eq(entries.trackId, tracks.id))
    .leftJoin(albums, eq(albums.id, tracks.albumId))
    .leftJoin(sp, and(eq(sp.trackId, tracks.id), eq(sp.provider, "spotify")))
    .leftJoin(yt, and(eq(yt.trackId, tracks.id), eq(yt.provider, "youtube")))
    .leftJoin(
      file,
      and(eq(file.trackId, tracks.id), eq(file.provider, "local")),
    )
    .orderBy(members.position, entries.position);
  const trackIds: Record<string, string> = {};
  const lists: Playlist[] = [];
  const people = new Map<string, Member>();
  const metadata: Record<string, Meta> = {};
  for (const r of rows) {
    if (!people.has(r.member))
      lists.push({
        id: r.playlistId,
        slug: r.slug ?? r.playlistId,
        cover: r.cover,
        spotifyId: r.spotifyId,
        title: r.titleOfList.trim(),
        owner: r.name,
        telegram: r.telegram,
      });
    const m = people.get(r.member) ?? {
      name: r.name + (r.telegram ? " - @" + r.telegram : ""),
      tracks: [] as Member["tracks"],
    };
    people.set(r.member, m);
    if (!r.id) continue;
    const id = r.legacy ?? r.id;
    trackIds[id] = r.trackId!;
    m.tracks.push({
      id,
      n: r.title!,
      a: r.artist!,
      ...(r.spotify && { sp: r.spotify }),
      ...(r.youtube && { yt: r.youtube }),
      ...(r.file && { file: r.file }),
    });
    if (r.album || r.img)
      metadata[id] = { al: r.album ?? undefined, img: r.img ?? undefined };
  }
  return { trackIds, playlists: lists, people: [...people.values()], metadata };
}
