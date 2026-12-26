import { eq, gt, inArray, and, lt, sql } from "drizzle-orm";
import { db } from "./index";
import { providerLimits, spotifyCache } from "./schema";
import { fetchBatch, retryAfter } from "../lib/spotify";

async function load(ids: string[]) {
  const now = new Date();
  const [, limits, rows] = await db.batch([
    db.delete(spotifyCache).where(lt(spotifyCache.expiresAt, now)),
    db
      .select()
      .from(providerLimits)
      .where(
        and(
          eq(providerLimits.provider, "spotify"),
          gt(providerLimits.retryAt, now),
        ),
      ),
    db.select().from(spotifyCache).where(inArray(spotifyCache.spotifyId, ids)),
  ]);
  const data = Object.fromEntries(rows.map((r) => [r.spotifyId, r.metadata]));
  const missing = ids.filter((id) => !data[id]);
  if (!missing.length || limits.length) return data;
  try {
    const fresh = await fetchBatch(missing);
    const expiresAt = new Date(Date.now() + 24 * 3600000);
    await db
      .insert(spotifyCache)
      .values(
        missing.map((spotifyId) => ({
          spotifyId,
          metadata: fresh[spotifyId],
          expiresAt,
        })),
      )
      .onConflictDoUpdate({
        target: spotifyCache.spotifyId,
        set: { metadata: sql`excluded.metadata`, expiresAt },
      });
    return { ...data, ...fresh };
  } catch (e) {
    const seconds = retryAfter();
    if (seconds) {
      const retryAt = new Date(Date.now() + seconds * 1000);
      await db
        .insert(providerLimits)
        .values({ provider: "spotify", retryAt })
        .onConflictDoUpdate({
          target: providerLimits.provider,
          set: {
            retryAt: sql`greatest(${providerLimits.retryAt},excluded.retry_at)`,
          },
        });
      return data;
    }
    if (rows.length) return data;
    throw e;
  }
}
// Concurrent visitors share the cache and wait for the previous batch to finish.
let pending = Promise.resolve();
export function catalog(ids: string[]) {
  if (ids.length < 1 || ids.length > 50) throw Error("Invalid batch size");
  const task = pending.then(() => load(ids));
  pending = task.then(
    () => {},
    () => {},
  );
  return task;
}
