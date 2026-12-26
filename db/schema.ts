import type { Meta } from "../lib/music";
import {
  pgTable,
  jsonb,
  uuid,
  text,
  integer,
  timestamp,
  primaryKey,
  unique,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
const id = () => uuid().defaultRandom().primaryKey();
const created = () => timestamp({ withTimezone: true }).defaultNow().notNull();
export const members = pgTable("members", {
  id: id(),
  name: text().notNull(),
  telegram: text().unique(),
  position: integer().notNull().unique(),
  createdAt: created(),
});
export const playlists = pgTable(
  "playlists",
  {
    id: id(),
    memberId: uuid()
      .notNull()
      .references(() => members.id),
    name: text().notNull(),
    spotifyId: text().unique(),
    slug: text().unique(),
    cover: text(),
    position: integer().notNull(),
    createdAt: created(),
  },
  (t) => [unique().on(t.memberId, t.position)],
);
export const artists = pgTable("artists", {
  id: id(),
  name: text().notNull(),
  spotifyId: text().unique(),
});
export const albums = pgTable("albums", {
  id: id(),
  name: text().notNull(),
  spotifyId: text().unique(),
});
export const tracks = pgTable(
  "tracks",
  {
    id: id(),
    title: text().notNull(),
    artistCredit: text().notNull(),
    fallbackImage: text(),
    albumId: uuid().references(() => albums.id),
    isrc: text(),
    createdAt: created(),
  },
  (t) => [index().on(t.albumId), index().on(t.isrc)],
);
export const trackArtists = pgTable(
  "track_artists",
  {
    trackId: uuid()
      .notNull()
      .references(() => tracks.id),
    artistId: uuid()
      .notNull()
      .references(() => artists.id),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.trackId, t.position] }),
    index().on(t.artistId),
  ],
);
export const entries = pgTable(
  "playlist_tracks",
  {
    id: id(),
    legacyId: text().unique(),
    playlistId: uuid()
      .notNull()
      .references(() => playlists.id),
    trackId: uuid()
      .notNull()
      .references(() => tracks.id),
    position: integer().notNull(),
    createdAt: created(),
  },
  (t) => [unique().on(t.playlistId, t.position), index().on(t.trackId)],
);
export const provider = pgEnum("provider", ["spotify", "youtube", "local"]);
export const sources = pgTable(
  "track_sources",
  {
    trackId: uuid()
      .notNull()
      .references(() => tracks.id),
    provider: provider().notNull(),
    externalId: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.trackId, t.provider] }),
    unique().on(t.provider, t.externalId),
  ],
);

export const providerLimits = pgTable("provider_limits", {
  provider: provider().primaryKey(),
  retryAt: timestamp({ withTimezone: true }).notNull(),
});
export const spotifyCache = pgTable(
  "spotify_cache",
  {
    spotifyId: text().primaryKey(),
    metadata: jsonb().$type<Meta>().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.expiresAt)],
);
