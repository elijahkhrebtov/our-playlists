import { catalog } from "../db/catalog";
import { db } from "../db";
import { providerLimits, sources } from "../db/schema";
import { eq } from "drizzle-orm";
async function run() {
  const rows = await db
    .select()
    .from(sources)
    .where(eq(sources.provider, "spotify"))
    .limit(1);
  const data = await catalog(rows.map((r) => r.externalId));
  const [limit] = await db
    .select()
    .from(providerLimits)
    .where(eq(providerLimits.provider, "spotify"));
  if (limit && limit.retryAt > new Date())
    console.log("Spotify paused until", limit.retryAt.toISOString());
  console.log(
    "Track metadata available:",
    !!data[rows[0].externalId]?.duration,
  );
}
run().catch((e) => {
  console.error(e.message?.startsWith("Spotify") ? e.message : e.name);
  process.exitCode = 1;
});
