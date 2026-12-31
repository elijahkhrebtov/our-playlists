import type { Song } from "./music";

// How many different lines of one song contain each word.
export type WordCounts = Record<string, number>;
export type WordTrack = Song & { id: string; words: WordCounts | null };
export type TopWord = { word: string; count: number; songs: string[] };
export type WordProfile = {
  total: number;
  covered: number;
  top: TopWord[] | null;
};
export type WordData = {
  profiles: Record<string, WordProfile>;
  // Every word that made at least one top, with its count in each playlist.
  matrix: {
    word: string;
    tops: number;
    counts: Record<string, number>;
    songs: Record<string, string[]>;
  }[];
  // Russian translations of the Korean, Japanese and Chinese words above.
  glosses: Record<string, string>;
};
export const topSize = 10;

export function commonWords(data: WordData, a: string, b: string) {
  const [left, right] = [data.profiles[a]?.top, data.profiles[b]?.top];
  if (!left || !right) return null;
  const words = new Set(right.map((t) => t.word));
  return left.flatMap(({ word }) => (words.has(word) ? [word] : []));
}
