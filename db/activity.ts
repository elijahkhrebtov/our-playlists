import { createHash, randomBytes } from "node:crypto";
import { gt, lte, and, eq, or, sql, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import {
  sessions,
  users,
  owners,
  members,
  playlists,
  entries,
  likes,
  trackPrivacy,
  listens,
  comments,
} from "./schema";

type Database = PgDatabase<PgQueryResultHKT>;
const profile = { name: users.name, avatar: users.avatar };
const settings = {
  publicLikes: users.publicLikes,
  publicListens: users.publicListens,
  publicComments: users.publicComments,
};
export async function signIn(db: Database, claims: Record<string, unknown>) {
  const {
    sub,
    name,
    picture,
    preferred_username: username,
  } = z
    .object({
      sub: z.string().min(1),
      name: z.string().optional(),
      picture: z.string().optional(),
      preferred_username: z.string().optional(),
    })
    .parse(claims);
  const values = {
    name: name?.trim() || username || "Пользователь Telegram",
    username: username || null,
    avatar: picture?.startsWith("https://") ? picture : null,
  };
  const [account] = await db
    .insert(users)
    .values({ subject: sub, ...values })
    .onConflictDoUpdate({ target: users.subject, set: values })
    .returning({ id: users.id });
  if (username) {
    const match = await db
      .select({ memberId: members.id })
      .from(members)
      .where(sql`lower(${members.telegram})=lower(${username})`)
      .limit(2);
    // Neither a renamed account nor a recycled handle may move an existing link.
    if (match.length === 1)
      await db
        .insert(owners)
        .values({ userId: account.id, memberId: match[0].memberId })
        .onConflictDoNothing();
  }

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
  await db.insert(sessions).values({
    tokenHash: digest(token),
    userId: account.id,
    expiresAt: expires,
  });
  return { token, expires };
}
function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export async function signOut(db: Database, token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, digest(token)));
}
export async function account(db: Database, token: string) {
  const [me] = await db
    .select({ ...profile, ...settings, id: users.id, playlistId: playlists.id })
    .from(users)
    .innerJoin(sessions, eq(sessions.userId, users.id))
    .leftJoin(owners, eq(owners.userId, users.id))
    .leftJoin(
      playlists,
      and(eq(playlists.memberId, owners.memberId), eq(playlists.position, 0)),
    )
    .where(
      and(
        eq(sessions.tokenHash, digest(token)),
        gt(sessions.expiresAt, sql`now()`),
      ),
    );
  return me;
}
type Account = Awaited<ReturnType<typeof account>>;
// A missing row and a pair of unset flags both inherit the account default.
const likeOverride = sql<
  boolean | null
>`case when ${trackPrivacy.hideLike} then false when ${trackPrivacy.showLike} then true end`;
const trackCommentOverride = sql<
  boolean | null
>`case when ${trackPrivacy.hideComments} then false when ${trackPrivacy.showComments} then true end`;
const noteOverride = sql<
  boolean | null
>`case when ${comments.hidden} then false when ${comments.shown} then true end`;
function noteVisibility(visibility: boolean | null) {
  return { hidden: visibility === false, shown: visibility === true };
}
export async function activity(db: Database, me?: Account) {
  const mine = me ? eq(users.id, me.id) : sql`false`;
  const author = { ...profile, mine: sql<boolean>`${mine}`.as("mine") };
  const [profiles, hearts, marks, notes, exceptions] = await Promise.all([
    db
      .select({
        ...profile,
        username: users.username,
        playlistId: playlists.id,
      })
      .from(users)
      .innerJoin(owners, eq(users.id, owners.userId))
      .innerJoin(playlists, eq(playlists.memberId, owners.memberId)),
    db
      .select({ ...author, trackId: likes.trackId })
      .from(likes)
      .innerJoin(users, eq(users.id, likes.userId))
      .leftJoin(
        trackPrivacy,
        and(
          eq(trackPrivacy.userId, likes.userId),
          eq(trackPrivacy.trackId, likes.trackId),
        ),
      )
      .where(or(mine, sql`coalesce(${likeOverride}, ${users.publicLikes})`)),
    db
      .select({
        ...author,
        trackId: listens.trackId,
        viaPlaylist: listens.viaPlaylist,
      })
      .from(listens)
      .innerJoin(users, eq(users.id, listens.userId))
      .where(or(mine, users.publicListens)),
    db
      .select({
        ...author,
        id: comments.id,
        body: comments.body,
        visibility: sql<
          boolean | null
        >`case when ${mine} then ${noteOverride} end`,
        trackId: comments.trackId,
        playlistId: comments.playlistId,
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .leftJoin(
        trackPrivacy,
        and(
          eq(trackPrivacy.userId, comments.userId),
          eq(trackPrivacy.trackId, comments.trackId),
        ),
      )
      .where(
        or(
          mine,
          sql`coalesce(${noteOverride}, ${trackCommentOverride}, ${users.publicComments})`,
        ),
      )
      .orderBy(comments.createdAt),
    me
      ? db
          .select({
            trackId: trackPrivacy.trackId,
            publicLikes: likeOverride,
            publicComments: trackCommentOverride,
          })
          .from(trackPrivacy)
          .where(
            and(
              eq(trackPrivacy.userId, me.id),
              or(
                trackPrivacy.hideLike,
                trackPrivacy.hideComments,
                trackPrivacy.showLike,
                trackPrivacy.showComments,
              ),
            ),
          )
      : [],
  ]);
  return { me: me ?? null, profiles, hearts, marks, notes, exceptions };
}
export type Activity = Awaited<ReturnType<typeof activity>>;
const body = z.string().trim().min(1).max(2000);
export const command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("privacy"),
    key: z.enum(["publicLikes", "publicListens", "publicComments"]),
    value: z.boolean(),
  }),
  z.object({ type: z.literal("like"), trackId: z.uuid(), value: z.boolean() }),
  z.object({
    type: z.literal("trackPrivacy"),
    trackId: z.uuid(),
    key: z.enum(["publicLikes", "publicComments"]),
    value: z.boolean().nullable(),
  }),
  z.object({
    type: z.literal("listen"),
    trackId: z.uuid(),
    value: z.boolean(),
  }),
  z.object({
    type: z.literal("bulk"),
    playlistId: z.uuid(),
    value: z.boolean(),
  }),
  z.object({
    type: z.literal("comment"),
    target: z.enum(["track", "playlist"]),
    id: z.uuid(),
    body,
    visibility: z.boolean().nullable(),
  }),
  z.object({
    type: z.literal("edit"),
    id: z.uuid(),
    body,
    visibility: z.boolean().nullable().optional(),
  }),
  z.object({
    type: z.literal("commentPrivacy"),
    id: z.uuid(),
    visibility: z.boolean().nullable(),
  }),
  z.object({ type: z.literal("delete"), id: z.uuid() }),
]);
export type Command = z.infer<typeof command>;
export async function change(db: Database, me: Account, c: Command) {
  const userId = me.id;
  if ((c.type === "listen" || c.type === "bulk") && !me.playlistId)
    return false;
  switch (c.type) {
    case "privacy":
      await db
        .update(users)
        .set({ [c.key]: c.value })
        .where(eq(users.id, userId));
      break;
    case "trackPrivacy": {
      const setting =
        c.key === "publicLikes"
          ? { hideLike: c.value === false, showLike: c.value === true }
          : { hideComments: c.value === false, showComments: c.value === true };
      await db
        .insert(trackPrivacy)
        .values({ userId, trackId: c.trackId, ...setting })
        .onConflictDoUpdate({
          target: [trackPrivacy.userId, trackPrivacy.trackId],
          set: setting,
        });
      break;
    }
    case "like":
      if (c.value)
        await db
          .insert(likes)
          .values({ userId, trackId: c.trackId })
          .onConflictDoNothing();
      else
        await db
          .delete(likes)
          .where(and(eq(likes.userId, userId), eq(likes.trackId, c.trackId)));
      break;
    case "listen":
      if (c.value)
        await db
          .insert(listens)
          .values({ userId, trackId: c.trackId })
          .onConflictDoUpdate({
            target: [listens.userId, listens.trackId],
            set: { viaPlaylist: false },
          });
      else
        await db
          .delete(listens)
          .where(
            and(eq(listens.userId, userId), eq(listens.trackId, c.trackId)),
          );
      break;
    case "bulk": {
      const tracks = db
        .select({ trackId: entries.trackId })
        .from(entries)
        .where(eq(entries.playlistId, c.playlistId));
      if (c.value)
        await db
          .insert(listens)
          .select(
            db
              .select({
                userId: sql<string>`${userId}::uuid`.as("user_id"),
                trackId: entries.trackId,
                viaPlaylist: sql<boolean>`true`.as("via_playlist"),
              })
              .from(entries)
              .where(eq(entries.playlistId, c.playlistId)),
          )
          .onConflictDoNothing();
      else
        await db
          .delete(listens)
          .where(
            and(
              eq(listens.userId, userId),
              listens.viaPlaylist,
              inArray(listens.trackId, tracks),
            ),
          );
      break;
    }
    case "comment":
      await db.insert(comments).values({
        userId,
        body: c.body,
        ...noteVisibility(c.visibility),
        ...(c.target === "track" ? { trackId: c.id } : { playlistId: c.id }),
      });
      break;
    case "edit":
    case "commentPrivacy":
    case "delete": {
      const own = and(eq(comments.id, c.id), eq(comments.userId, userId));
      const query =
        c.type === "delete"
          ? db.delete(comments)
          : db.update(comments).set({
              ...(c.type === "edit" && { body: c.body }),
              ...(c.visibility !== undefined && noteVisibility(c.visibility)),
            });
      return (await query.where(own).returning()).length === 1;
    }
  }
  return true;
}
