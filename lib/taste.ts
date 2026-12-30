import { songKey, type Song } from "./music";

export const weights = {
  energy: 20,
  valence: 20,
  danceability: 15,
  acousticness: 15,
  tempo: 15,
  instrumentalness: 10,
  speechiness: 5,
};
export type Dimension = keyof typeof weights;
export type Features = Record<Dimension, number>;
export const dimensions = Object.keys(weights) as Dimension[];

export type TasteTrack = Song & { id: string; features: Features | null };
export type Profile = {
  total: number;
  covered: number;
  summary: null | {
    values: Features;
    diversity: number;
    typical: string;
    unusual: string;
  };
};
export type TasteData = {
  profiles: Record<string, Profile>;
  pairs: Record<string, Record<string, { score: number; picks: string[] }>>;
};

// Average the playlist summaries so a longer list has no extra influence.
export function averageTaste(data: TasteData, selected: string) {
  if (!data.profiles[selected]?.summary) return null;
  const others = Object.entries(data.profiles).flatMap(([id, profile]) =>
    id !== selected && profile.summary ? [profile.summary] : [],
  );
  if (!others.length) return null;
  const mean = (get: (s: (typeof others)[number]) => number) =>
    others.reduce((sum, s) => sum + get(s), 0) / others.length;
  const values = {} as Features;
  for (const k of dimensions) values[k] = mean((s) => s.values[k]);
  return {
    count: others.length,
    values,
    diversity: mean((s) => s.diversity),
  };
}

export const scale = (k: Dimension, value: number) =>
  k === "tempo" ? Math.max(0, Math.min(1, (value - 50) / 160)) : value;

function distance(a: Features, b: Features) {
  return dimensions.reduce(
    (sum, k) => sum + weights[k] * Math.abs(scale(k, a[k]) - scale(k, b[k])),
    0,
  );
}

export function tasteProfile(tracks: TasteTrack[]) {
  const keys = new Set<string>();
  const songs = new Map<string, { id: string; features: Features }>();
  for (const track of tracks) {
    const key = songKey(track);
    keys.add(key);
    if (track.features && !songs.has(key))
      songs.set(key, { id: track.id, features: track.features });
  }
  const profile: Profile = {
    total: keys.size,
    covered: songs.size,
    summary: null,
  };
  const bins = new Map<Dimension, number[]>();
  if (songs.size < 5 || songs.size * 2 < keys.size)
    return { profile, bins, keys, songs };

  const rows = [...songs.values()];
  const n = rows.length;
  const values = {} as Features;
  for (const k of dimensions) {
    const raw = rows.map((r) => r.features[k]).sort((a, b) => a - b);
    values[k] =
      k === "tempo"
        ? (raw[Math.floor(n / 2)] + raw[Math.floor((n - 1) / 2)]) / 2
        : raw.reduce((a, b) => a + b, 0) / n;
    // Split each vote between neighbouring points, avoiding hard bucket boundaries.
    const steps = k === "tempo" ? 8 : 5;
    const hist = Array<number>(steps + 1).fill(0);
    for (const v of raw) {
      const position = scale(k, v) * steps;
      const index = Math.floor(position);
      const fraction = position - index;
      hist[index] += (1 - fraction) / n;
      if (fraction) hist[index + 1] += fraction / n;
    }
    bins.set(k, hist);
  }
  const ranked = rows
    .map((r) => ({ id: r.id, d: distance(values, r.features) }))
    .sort((a, b) => a.d - b.d);
  profile.summary = {
    values,
    diversity: Math.min(100, (2 * ranked.reduce((s, r) => s + r.d, 0)) / n),
    typical: ranked[0].id,
    unusual: ranked[n - 1].id,
  };
  return { profile, bins, keys, songs };
}

type Analysis = ReturnType<typeof tasteProfile>;
export function tasteSimilarity(a: Analysis, b: Analysis) {
  let score = 0;
  for (const k of dimensions) {
    const left = a.bins.get(k)!,
      right = b.bins.get(k)!;
    score +=
      weights[k] *
      left.reduce((sum, value, i) => sum + Math.min(value, right[i]), 0);
  }
  return Math.round(score * 10) / 10;
}

export function tastePicks(a: Analysis, b: Analysis) {
  const center = a.profile.summary!.values;
  return [...b.songs]
    .filter(([key]) => !a.keys.has(key))
    .map(([, song]) => ({ id: song.id, d: distance(center, song.features) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, 5)
    .map((r) => r.id);
}
