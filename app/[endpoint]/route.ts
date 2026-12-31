import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import "server-only";
import { collection } from "../../db/collection";
import { taste } from "../../db/taste";
import { genreProfiles } from "../../db/genres";
import { wordProfiles } from "../../db/words";
import { db } from "../../db";
import { sources, tracks } from "../../db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { catalog } from "../../db/catalog";

import { youtubeVideo } from "../../lib/providers";
const json = Response.json;
async function audio(req: Request, path: string) {
  const f = await open(path).catch(() => null);
  if (!f) return new Response(null, { status: 404 });
  const { size } = await f.stat();
  const range = req.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  const start = Number(range?.[1] || 0),
    end = Math.min(Number(range?.[2] || size - 1), size - 1);
  if (start > end) {
    await f.close();
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  }
  const { buffer } = await f.read(Buffer.alloc(4), 0, 4, 0);
  const stream = Readable.toWeb(
    f.createReadStream({ start, end }),
  ) as ReadableStream;
  return new Response(stream, {
    status: range ? 206 : 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Content-Type":
        buffer.toString() === "fLaC" ? "audio/flac" : "audio/mpeg",
      ...(range && {
        "Content-Range": "bytes " + start + "-" + end + "/" + size,
      }),
    },
  });
}
export async function GET(
  req: Request,
  { params }: { params: Promise<{ endpoint: string }> },
) {
  const { endpoint } = await params;
  const url = new URL(req.url),
    p = url.searchParams,
    q = p.get("q") || "",
    id = p.get("id") || "";
  const path = /^[a-z0-9]+$/.test(id) ? "data/files/" + id : null;
  try {
    if (endpoint === "state" || endpoint === "collection") {
      const data = await collection();
      return json(endpoint === "state" ? data.people : data);
    }
    if (endpoint === "taste") return json(await taste());
    if (endpoint === "genres") return json(await genreProfiles());
    if (endpoint === "words") return json(await wordProfiles());
    if (endpoint === "file" && path) return await audio(req, path);
    if (endpoint === "catalog") {
      const ids = [...new Set(q.split(","))];
      if (ids.length > 50 || ids.some((id) => !/^[A-Za-z0-9]{22}$/.test(id)))
        return new Response(null, { status: 400 });
      const known = await db
        .select({ id: sources.externalId })
        .from(sources)
        .where(
          and(
            eq(sources.provider, "spotify"),
            inArray(sources.externalId, ids),
          ),
        );
      if (known.length !== ids.length)
        return new Response(null, { status: 403 });

      return json(await catalog(ids));
    }
    if (endpoint === "yt") {
      const known = await db
        .select({ id: tracks.id })
        .from(tracks)
        .where(
          sql`trim(${tracks.artistCredit} || ' ' || ${tracks.title}) = ${q}`,
        )
        .limit(1);
      if (!known.length) return new Response(null, { status: 403 });
      return json(await youtubeVideo(q));
    }
    return new Response(null, { status: 404 });
  } catch {
    return json({ error: "Сервис временно недоступен" }, { status: 503 });
  }
}
