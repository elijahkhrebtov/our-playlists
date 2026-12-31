import { sql } from "drizzle-orm";
import type { Meta } from "../lib/music";
import {
  boolean,
  check,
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

export const users = pgTable("users", {
  id: id(),
  subject: text().notNull().unique(),
  name: text().notNull(),
  username: text(),
  avatar: text(),
  publicListens: boolean().notNull().default(false),
  publicLikes: boolean().notNull().default(false),
  publicComments: boolean().notNull().default(false),
  createdAt: created(),
});
const userId = () =>
  uuid()
    .notNull()
    .references(() => users.id);
export const owners = pgTable("playlist_owners", {
  userId: userId().primaryKey(),
  memberId: uuid()
    .notNull()
    .unique()
    .references(() => members.id),
});
const reaction = () => ({
  userId: userId(),
  trackId: uuid()
    .notNull()
    .references(() => tracks.id),
});
export const listens = pgTable(
  "listens",
  {
    ...reaction(),
    viaPlaylist: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.trackId] })],
);
export const likes = pgTable("likes", reaction(), (t) => [
  primaryKey({ columns: [t.userId, t.trackId] }),
]);
export const trackPrivacy = pgTable(
  "track_privacy",
  {
    ...reaction(),
    hideLike: boolean().notNull().default(false),
    hideComments: boolean().notNull().default(false),
    showLike: boolean().notNull().default(false),
    showComments: boolean().notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.trackId] }),
    check("like_visibility", sql`not (${t.hideLike} and ${t.showLike})`),
    check("comment_visibility", sql`not (${t.hideComments} and ${t.showComments})`),
  ],
);
export const comments = pgTable(
  "comments",
  {
    id: id(),
    userId: userId(),
    playlistId: uuid().references(() => playlists.id),
    trackId: uuid().references(() => tracks.id),
    body: text().notNull(),
    hidden: boolean().notNull().default(false),
    shown: boolean().notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    check("one_target", sql`num_nonnulls(${t.trackId}, ${t.playlistId}) = 1`),
    check("note_visibility", sql`not (${t.hidden} and ${t.shown})`),
    index().on(t.userId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text().primaryKey(),
    userId: userId(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.expiresAt)],
);

export const audioFeatures = pgTable("audio_features", {
  trackId: uuid()
    .primaryKey()
    .references(() => tracks.id, { onDelete: "cascade" }),
  features: jsonb().$type<import("../lib/taste").Features>().notNull(),
  matchedBy: text().$type<"spotify" | "isrc">().notNull(),
  importedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

// Word counts only. The lyrics themselves are never stored.
export const trackWords = pgTable("track_words", {
  trackId: uuid()
    .primaryKey()
    .references(() => tracks.id, { onDelete: "cascade" }),
  words: jsonb().$type<import("../lib/words").WordCounts>().notNull(),
  importedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

export const trackGenres = pgTable("track_genres", {
  trackId: uuid()
    .primaryKey()
    .references(() => tracks.id, { onDelete: "cascade" }),
  classification: jsonb().$type<import("../lib/genres").Classification>().notNull(),
  importedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
