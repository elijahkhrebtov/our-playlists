import { z } from "zod";
import { dimensions, type Features } from "./taste";

const unit = z.number().min(0).max(1);
const record = z.object({
  href: z.string().nullish(),
  isrc: z.string().nullish(),
  energy: unit,
  valence: unit,
  danceability: unit,
  acousticness: unit,
  instrumentalness: unit,
  speechiness: unit,
  tempo: z.number().positive(),
});

export type Recording = {
  trackId: string;
  spotify: string | null;
  isrc: string | null;
};
type Match = { features: Features; matchedBy: "spotify" | "isrc" };

export function matchFeatures(tracks: Recording[], response: unknown[]) {
  const byId = new Map<string, z.infer<typeof record>[]>();
  for (const row of response) {
    const parsed = record.safeParse(row);
    if (!parsed.success) continue;
    const entry = parsed.data;
    const spotify = entry.href?.match(
      /^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})$/,
    )?.[1];
    for (const id of [spotify, entry.isrc?.toUpperCase()]) {
      if (!id) continue;
      const list = byId.get(id) ?? [];
      list.push(entry);
      byId.set(id, list);
    }
  }
  const matches = new Map<string, Match>();
  for (const { trackId, spotify, isrc } of tracks) {
    const exact = spotify && byId.get(spotify);
    const candidates = exact || (isrc && byId.get(isrc.toUpperCase()));
    if (!candidates) continue;
    const { href, isrc: code, ...features } = candidates[0];
    // Reissues can share a recording code but have incompatible analyses.
    if (
      candidates.some(
        (row) =>
          (isrc && row.isrc && row.isrc.toUpperCase() !== isrc.toUpperCase()) ||
          dimensions.some((k) => row[k] !== features[k]),
      )
    )
      continue;
    matches.set(trackId, { features, matchedBy: exact ? "spotify" : "isrc" });
  }
  return matches;
}
