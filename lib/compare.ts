import { Member, Track, band, songKey } from "./music";
type Group = { track: Track; who: Set<string> };
function shared(map: Map<string, Group>) {
  return [...map.values()]
    .filter((g) => g.who.size > 1)
    .sort((a, b) => b.who.size - a.who.size);
}
export function compare(people: Member[]) {
  const songs = new Map<string, Group>(),
    artists = new Map<string, Group>();
  const sets = people.map((m) => {
    const seen = new Set<string>();
    for (const track of m.tracks) {
      const artist = band(track.a);
      if (artist) seen.add(artist);
      for (const [map, id] of [
        [songs, songKey(track)],
        [artists, artist],
      ] as const) {
        if (!id) continue;
        const g = map.get(id) || { track, who: new Set<string>() };
        g.who.add(m.name);
        if (map === songs && track.file) g.track = track;
        map.set(id, g);
      }
    }
    return seen;
  });
  const similar = sets.map((a) =>
    sets
      .map((b, j) => {
        const union = new Set([...a, ...b]).size;
        return {
          name: people[j].name,
          p:
            a !== b && union
              ? Math.round(((a.size + b.size - union) / union) * 100)
              : 0,
        };
      })
      .filter((x) => x.p)
      .sort((a, b) => b.p - a.p),
  );
  return { songs: shared(songs), artists: shared(artists), similar };
}
