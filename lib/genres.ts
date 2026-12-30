export const genreNames = {
  rock: "Рок",
  alternative: "Инди и альтернатива",
  pop: "Поп",
  electronic: "Электроника",
  hiphop: "Хип-хоп",
  soul: "R&B и соул",
  jazz: "Джаз и блюз",
  classical: "Классика",
  other: "Другие",
  folk: "Фолк",
  metal: "Метал",
};
export type Genre = keyof typeof genreNames;
export const genres = Object.keys(genreNames) as Genre[];
export type GenreShare = Record<Genre, number>;
export type Classification = {
  source: "musicbrainz" | "itunes" | "deezer";
  confidence: "high" | "medium" | "low";
  tags: { name: string; genre: Genre }[];
};
export type GenreProfile = {
  total: number;
  covered: number;
  shares: GenreShare | null;
  songs: { id: string; classification: Classification }[];
};
export type GenreData = {
  profiles: Record<string, GenreProfile>;
  pairs: Record<string, Record<string, { score: number }>>;
};

export function averageGenres(data: GenreData, selected: string) {
  const peers = Object.entries(data.profiles).flatMap(([id, p]) =>
    id !== selected && p.shares ? [p.shares] : [],
  );
  if (!peers.length || !data.profiles[selected]?.shares) return null;
  const values = {} as GenreShare;
  for (const k of genres)
    values[k] = peers.reduce((sum, p) => sum + p[k], 0) / peers.length;
  return { values, count: peers.length };
}

export const confidenceRank = { low: 1, medium: 2, high: 3 };
export type GenreTrack = import("./music").Track & {
  classification: Classification | null;
};
