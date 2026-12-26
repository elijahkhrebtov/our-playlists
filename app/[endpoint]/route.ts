import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import { load } from "../../lib/storage";
import { query, metaQuery } from "../../lib/music";
import { metadata, lookup } from "../../lib/providers";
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
    if (endpoint === "state") return json(load());
    if (endpoint === "allmeta") return json(metadata());
    if (endpoint === "file" && path) return await audio(req, path);
    if (["color", "yt", "meta"].includes(endpoint)) {
      if (
        !load().some((m) =>
          m.tracks.some(
            (t) =>
              (endpoint === "color"
                ? t.sp
                : endpoint === "yt"
                  ? query(t)
                  : metaQuery(t)) === q,
          ),
        )
      )
        return new Response(null, { status: 403 });
      return json(await lookup(endpoint, q));
    }
    return new Response(null, { status: 404 });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Ошибка" },
      { status: 400 },
    );
  }
}
