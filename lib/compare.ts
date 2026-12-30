import {
  confidenceRank,
  genres,
  type GenreData,
  type GenreTrack,
  type GenreShare,
} from "./genres";
import {
  tasteProfile,
  tasteSimilarity,
  tastePicks,
  type TasteTrack,
  type TasteData,
} from "./taste";
import { Member, Track, band, songKey } from "./music";

export type Group = { track: Track; by: Map<number, Track[]> };
function groups(people: Member[], key: (t: Track) => string) {
  const all = new Map<string, Group>();
  const sets = people.map(({ tracks }, index) => {
    const keys = new Set<string>();
    for (const t of tracks) {
      const k = key(t);
      if (!k) continue;
      keys.add(k);
      const group = all.get(k) ?? { track: t, by: new Map<number, Track[]>() };
      if (t.file) group.track = t;
      const list = group.by.get(index) ?? [];
      list.push(t);
      group.by.set(index, list);
      all.set(k, group);
    }
    return keys;
  });
  const shared = [...all.values()]
    .filter((g) => g.by.size > 1)
    .sort((a, b) => b.by.size - a.by.size);
  return { all, sets, shared };
}
export function within(groups: Group[], selected: number[], minimum = 2) {
  return groups
    .flatMap((g) => {
      const by = new Map<number, Track[]>();
      for (const i of selected) {
        const tracks = g.by.get(i);
        if (tracks) by.set(i, tracks);
      }
      if (by.size < minimum) return [];
      return [{ track: by.values().next().value![0], by }];
    })
    .sort((a, b) => b.by.size - a.by.size);
}
export type Pair = {
  a: number;
  b: number;
  songs: number;
  artists: number;
  score: number;
};
export type Metric = "songs" | "artists" | "score";
export function compare(people: Member[]) {
  const songs = groups(people, songKey),
    artists = groups(people, (t) => band(t.a));
  const stats = people.map((m, i) => {
    const common = (set: Set<string>, map: Map<string, Group>) =>
      [...set].filter((k) => map.get(k)!.by.size > 1).length;
    const shared = common(songs.sets[i], songs.all);
    const bands = common(artists.sets[i], artists.all);
    const total = songs.sets[i].size,
      artistTotal = artists.sets[i].size;
    return {
      i,
      shared,
      bands,
      total,
      artistTotal,
      unique: total - shared,
      uniqueSongs: total ? (100 * (total - shared)) / total : 0,
      uniqueArtists: artistTotal
        ? (100 * (artistTotal - bands)) / artistTotal
        : 0,
    };
  });
  const pairs: Pair[] = [];
  const matrix = stats.map(({ i }) =>
    stats.map(({ i: j }) => {
      const count = (sets: Set<string>[]) =>
        [...sets[i]].filter((k) => sets[j].has(k)).length;
      const common = count(artists.sets),
        union = stats[i].artistTotal + stats[j].artistTotal - common;
      const pair = {
        a: i,
        b: j,
        songs: count(songs.sets),
        artists: common,
        score: union ? (100 * common) / union : 0,
      };
      if (i > j) pairs.push(pair);
      return pair;
    }),
  );
  pairs.sort((x, y) => y.score - x.score);
  return {
    songs: songs.shared,
    artists: artists.shared,
    songMap: songs.all,
    stats,
    pairs,
    matrix,
    others(t: Track, i: number) {
      return [...songs.all.get(songKey(t))!.by.keys()].filter((j) => i !== j);
    },
    differences(i: number, j: number) {
      const only = (a: number, b: number) =>
        people[a].tracks.filter((t) => !songs.sets[b].has(songKey(t)));
      const right = only(j, i);
      return {
        left: only(i, j),
        right,
        discover: right.filter((t) => artists.sets[i].has(band(t.a))),
      };
    },
  };
}

export function compareTaste(lists: Map<string, TasteTrack[]>): TasteData {
  const profiles: TasteData["profiles"] = {};
  const pairs: TasteData["pairs"] = {};
  const ready = new Map<string, ReturnType<typeof tasteProfile>>();
  for (const [id, tracks] of lists) {
    const analysis = tasteProfile(tracks);
    profiles[id] = analysis.profile;
    pairs[id] = {};
    if (!analysis.profile.summary) continue;
    for (const [other, previous] of ready) {
      const score = tasteSimilarity(analysis, previous);
      pairs[id][other] = { score, picks: tastePicks(analysis, previous) };
      pairs[other][id] = { score, picks: tastePicks(previous, analysis) };
    }
    ready.set(id, analysis);
  }
  return { profiles, pairs };
}

export function compareGenres(lists: Map<string, GenreTrack[]>): GenreData {
  const profiles: GenreData["profiles"] = {};
  const pairs: GenreData["pairs"] = {};
  for (const [id, tracks] of lists) {
    const unique = new Map<string, GenreTrack>();
    for (const track of tracks) {
      const key = songKey(track);
      const current = unique.get(key)?.classification;
      if (
        !current ||
        (track.classification &&
          confidenceRank[track.classification.confidence] >
            confidenceRank[current.confidence])
      ) {
        unique.set(key, track);
      }
    }
    const songs = [...unique.values()].flatMap(({ id, classification }) =>
      classification?.tags.length ? [{ id, classification }] : [],
    );
    const covered = songs.length;
    const total = unique.size;
    const shares =
      covered >= 5 && covered * 2 >= total
        ? (Object.fromEntries(genres.map((g) => [g, 0])) as GenreShare)
        : null;
    if (shares) {
      for (const { classification } of songs) {
        const families = new Set(classification.tags.map((t) => t.genre));
        for (const g of families) shares[g] += 1 / (covered * families.size);
      }
    }
    profiles[id] = { total, covered, shares, songs };
    pairs[id] = {};
    if (!shares) continue;
    for (const [other, profile] of Object.entries(profiles)) {
      const values = profile.shares;
      if (other === id || !values) continue;
      const overlap = genres.reduce(
        (sum, g) => sum + Math.min(values[g], shares[g]),
        0,
      );
      pairs[id][other] = pairs[other][id] = {
        score: Math.round(1000 * overlap) / 10,
      };
    }
  }
  return { profiles, pairs };
}
