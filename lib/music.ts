export const norm = (s: string) =>
  (s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\(.*?\)|\[.*?\]/g, "")
    .replace(/\s-\s.*(remaster|version|edit).*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export const artist = (s: string) =>
  norm((s || "").split(/[;,&]| feat\.? | ft\.? /i)[0]);
export const key = (t: Song) => artist(t.a) + "|" + norm(t.n);

// сравнение для «Совпадений»: сама композиция, без издания и версии
const TR = Object.fromEntries(
  [..."абвгдежзийклмнопрстуфхцчшщъыьэюя"].map((c, i) => [
    c,
    "a b v g d e zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya"
      .split(" ")
      [i].replace("_", ""),
  ]),
);
export const latin = (s: string) => s.replace(/[а-я]/g, (c) => TR[c]);
// разные написания одного исполнителя: добавляйте сюда свои
const ALIAS: Record<string, string> = { splin: "splean" };
export const band = (a: string) => {
  const x = latin(artist(a));
  return ALIAS[x] || x;
};
export const songKey = (t: Song) =>
  band(t.a) +
  "|" +
  latin(
    norm(
      (t.n || "")
        .replace(
          /\s[-–—]\s.*(remaster|version|\bver\b|edit|mix|live|mono|stereo|single|from|soundtrack|bonus|demo|acoustic).*$/i,
          "",
        )
        .replace(/\s(feat|ft)\.? .*$/i, ""),
    ),
  );
export type Song = {
  n: string;
  a: string;
  sp?: string;
  yt?: string;
  file?: string;
};
export type Track = Song & { id: string };
export type Member = { name: string; tracks: Track[] };
export type Meta = {
  al?: string;
  img?: string;
  duration?: number;
  credits?: string[];
};
export const query = (t: Song) => [t.a, t.n].join(" ").trim();
export const metaQuery = (t: Song) =>
  [t.a.split(/[,;]/)[0], t.n].join(" ").trim();
export type Playlist = {
  id: string;
  avatar?: string | null;
  mine?: boolean;
  title: string;
  slug: string;
  cover: string | null;
  spotifyId: string | null;
  owner: string;
  telegram: string | null;
};
export type CollectionData = {
  trackIds: Record<string,string>;
  playlists: Playlist[];
  people: Member[];
  metadata: Record<string, Meta>;
};
