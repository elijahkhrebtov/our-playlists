import "server-only";

type Result = { id: string };
const cache = new Map<string, { expires: number; value: Result }>();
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
export async function youtubeVideo(q: string) {
  const k = q.toLowerCase(),
    hit = cache.get(k);
  if (hit && hit.expires > Date.now()) return hit.value;
  const html = await fetchText(
    "https://www.youtube.com/results?search_query=" + encodeURIComponent(q),
  );
  const id = html.match(/"videoRenderer":\{"videoId":"([\w-]{11})"/)?.[1];
  if (!id) throw Error("Не найдено на YouTube");
  const result = { id };
  cache.set(k, { value: result, expires: Date.now() + 3600000 });
  return result;
}
