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
export type CloudWord = { word: string; songs: Record<string, string[]> };
export const cloudSize = 110;
export type WordData = {
  // Extra words beyond the matrix, with song IDs for each playlist.
  cloud: CloudWord[];
  profiles: Record<string, WordProfile>;
  // Every word that made at least one top, with its count in each playlist.
  matrix: (CloudWord & {
    tops: number;
    counts: Record<string, number>;
  })[];
  // Russian translations of the Korean, Japanese and Chinese words in both views.
  glosses: Record<string, string>;
};
export const topSize = 10;

export function commonWords(data: WordData, a: string, b: string) {
  const [left, right] = [data.profiles[a]?.top, data.profiles[b]?.top];
  if (!left || !right) return null;
  const words = new Set(right.map((t) => t.word));
  return left.flatMap(({ word }) => (words.has(word) ? [word] : []));
}
