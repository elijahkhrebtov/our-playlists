import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import type { Lyrics } from "./lyrics";

export type Lookup = {
  id: string;
  n: string;
  a: string;
  album: string | null;
  isrc: string | null;
};
const recording = z.object({
  title: z.string(),
  isrcs: z.array(z.string()).default([]),
  "artist-credit": z
    .array(
      z.object({
        name: z.string().optional(),
        artist: z.object({ name: z.string() }),
      }),
    )
    .default([]),
  tags: z.array(z.object({ name: z.string(), count: z.number() })).default([]),
});
export type Recording = z.infer<typeof recording>;
export type Album = {
  artist: string;
  title: string;
  album: string;
  genres: string[];
};
export type Song = {
  artistName: string;
  trackName: string;
  collectionName?: string;
  primaryGenreName: string;
};

export function cache(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  function file(key: string) {
    if (!/^[a-z0-9-]+$/i.test(key)) throw Error("Некорректный идентификатор");
    return join(dir, key + ".json");
  }
  function read<T>(key: string): T | undefined {
    return existsSync(file(key))
      ? JSON.parse(readFileSync(file(key), "utf8"))
      : undefined;
  }
  function save(key: string, value: unknown) {
    const tmp = file(key) + "." + process.pid + ".tmp";
    writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
    renameSync(tmp, file(key));
  }
  return {
    mb: (code: string) => read<Recording[]>("mb-" + code),
    dz: (code: string) => read<Album | null>("dz-" + code),
    apple: (id: string) => read<Song[]>("apple-" + id),
    lyrics: (key: string) => read<Lyrics[]>("lrclib-" + key),
    save,
  };
}
export type Cache = ReturnType<typeof cache>;
export async function request(url: string) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "OurPlaylists/1.0 (personal playlist lookup)",
    },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    if (res.status === 429)
      await wait(
        Math.max(60, Number(res.headers.get("retry-after")) || 0) * 1000,
      );
    throw Error("HTTP " + res.status);
  }
  return res.json();
}

export function warn(source: string, error: unknown) {
  const reason =
    error instanceof z.ZodError
      ? "Формат ответа"
      : error instanceof Error
        ? error.message
        : "Ошибка";
  console.warn(source, reason);
}

export async function musicBrainz(codes: string[], store: Cache) {
  const pending = codes.filter((code) => !store.mb(code));
  for (let i = 0; i < pending.length; i += 45) {
    const batch = pending.slice(i, i + 45);
    try {
      const found: Recording[] = [];
      let count = 0;
      do {
        await wait(1200);
        const url =
          "https://musicbrainz.org/ws/2/recording/?fmt=json&limit=100&offset=" +
          found.length +
          "&query=" +
          encodeURIComponent("isrc:(" + batch.join(" OR ") + ")");
        const page = z
          .object({ count: z.number(), recordings: z.array(recording) })
          .parse(await request(url));
        count = page.count;
        if (!page.recordings.length && count > found.length)
          throw Error("Пустая страница");
        found.push(...page.recordings);
      } while (found.length < count);
      for (const code of batch)
        store.save(
          "mb-" + code,
          found.filter((x) => x.isrcs.includes(code)),
        );
      console.log("MusicBrainz", i + batch.length, "/", pending.length);
    } catch (e) {
      warn("MusicBrainz", e);
      await wait(3000);
    }
  }
}

const dzTrack = z.object({
  isrc: z.string(),
  artist: z.object({ name: z.string() }),
  title: z.string(),
  album: z.object({ id: z.number(), title: z.string() }),
});
const dzAlbum = z.object({
  genres: z.object({ data: z.array(z.object({ name: z.string() })) }),
});
export async function deezer(codes: string[], store: Cache) {
  const queue = codes.filter((k) => store.dz(k) === undefined);
  let next = 0;
  async function call(path: string) {
    const start = Math.max(next, Date.now());
    next = start + 255;
    await wait(start - Date.now());
    const data = await request("https://api.deezer.com/" + path);
    if (data.error?.code === 800) return null;
    if (data.error) {
      next = Math.max(next, Date.now() + 15000);
      throw Error("Deezer " + data.error.code);
    }
    return data;
  }
  const albums = new Map<number, Promise<string[]>>();
  async function lookup(code: string) {
    const result = await call("track/isrc:" + code);
    if (!result) return null;
    const t = dzTrack.parse(result);
    if (t.isrc.toUpperCase() !== code) return null;
    const id = t.album.id;
    if (!albums.has(id))
      albums.set(
        id,
        call("album/" + id).then((data) =>
          data ? dzAlbum.parse(data).genres.data.map((g) => g.name) : [],
        ),
      );
    return {
      artist: t.artist.name,
      title: t.title,
      album: t.album.title,
      genres: await albums.get(id),
    };
  }
  async function worker() {
    for (let code = queue.shift(); code; code = queue.shift()) {
      try {
        store.save("dz-" + code, await lookup(code));
      } catch (e) {
        warn("Deezer", e);
        await wait(3000);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}

const appleSong = z.object({
  artistName: z.string(),
  trackName: z.string(),
  collectionName: z.string().optional(),
  primaryGenreName: z.string(),
});
export async function apple(rows: Lookup[], store: Cache) {
  for (const t of rows) {
    if (store.apple(t.id)) continue;
    const q = t.a.split(/[,;]/)[0] + " " + t.n.replace(/\s+[-(].*$/, "");
    await wait(3200);
    try {
      const res = await request(
        "https://itunes.apple.com/search?country=US&media=music&entity=song&limit=25&term=" +
          encodeURIComponent(q),
      );
      store.save(
        "apple-" + t.id,
        z.object({ results: z.array(appleSong) }).parse(res).results,
      );
    } catch (e) {
      warn("iTunes", e);
      await wait(5000);
    }
  }
}
