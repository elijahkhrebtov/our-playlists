import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { Meta } from "./music";
type Result = Meta & { c?: string; id?: string };
const path = "data/cache.json";
function cache(): Record<string, Result> {
  return JSON.parse(readFileSync(path, "utf8"));
}
export function metadata() {
  return Object.fromEntries(
    Object.entries(cache())
      .filter(([k]) => k.startsWith("meta:"))
      .map(([k, v]) => [k.slice(5), v]),
  );
}
async function fetchText(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(20000),
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400)
    return res.headers.get("location") || "";
  if (!res.ok) throw Error("HTTP " + res.status);
  return res.text();
}
function find(data: unknown, key: string): unknown {
  if (data && typeof data === "object") {
    if (Object.hasOwn(data, key)) return (data as Record<string, unknown>)[key];
    for (const v of Object.values(data)) {
      const r = find(v, key);
      if (r != null) return r;
    }
  }
}
async function embed(path: string, key: string) {
  const html = await fetchText("https://open.spotify.com/embed/" + path);
  const data = html.match(/id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  return data && find(JSON.parse(data[1]), key);
}
export async function lookup(kind: string, q: string) {
  const k = kind + ":" + q.toLowerCase(),
    hit = cache()[k];
  if (hit) return { ...hit, cached: true };
  let result: Result;
  if (kind === "color") {
    if (!/^[A-Za-z0-9]{22}$/.test(q)) throw Error("bad id");
    const c = z
      .object({ red: z.number(), green: z.number(), blue: z.number() })
      .parse(await embed("track/" + q, "backgroundBase"));
    result = { c: "rgb(" + [c.red, c.green, c.blue].join(",") + ")" };
  } else if (kind === "yt") {
    const html = await fetchText(
      "https://www.youtube.com/results?search_query=" + encodeURIComponent(q),
    );
    const id = html.match(/"videoRenderer":\{"videoId":"([\w-]{11})"/)?.[1];
    if (!id) throw Error("Не найдено на YouTube");
    result = { id };
  } else {
    const r = JSON.parse(
      await fetchText(
        "https://itunes.apple.com/search?entity=song&limit=1&term=" +
          encodeURIComponent(q),
      ),
    ).results[0];
    result = r
      ? { al: r.collectionName || "", img: r.artworkUrl100 || "" }
      : {};
  }
  writeFileSync(path + ".tmp", JSON.stringify({ ...cache(), [k]: result }));
  renameSync(path + ".tmp", path);
  return result;
}
