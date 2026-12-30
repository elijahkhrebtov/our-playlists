import { catalogueKey, norm, latin } from "../lib/music";
import type { Classification, Genre } from "../lib/genres";
import type { Lookup, Recording, Album, Song } from "./genre-sources";

// Accept specific styles only. Free-form tags also contain moods, places,
// dates and even artist names. Keep the original tag for drill-down.
const styles: Record<Genre, string> = {
  rock: "rock|classic rock|hard rock|pop rock|rock pop|art rock|blues rock|progressive rock|soft rock|folk rock|psychedelic rock|j-rock|punk|punk rock|pop punk|acoustic rock|garage rock|garage rock revival|stoner rock|glam rock|gothic rock|country rock|symphonic rock|dance-rock|funk rock|rock and roll|rock & roll|industrial rock|math rock|anatolian rock|mainstream rock|electronic rock|piano rock|rock opera|experimental rock|latin rock|christian rock|arena rock|proto-punk|russian rock|southern rock|ska punk|rockabilly|hardcore punk",
  metal:
    "metal|heavy metal|alternative metal|power metal|metalcore|gothic metal|symphonic metal|industrial metal|progressive metal|nu metal|melodic death metal|speed metal|thrash metal|doom metal|folk metal|melodic metalcore|death metal|cyber metal|funk metal|black metal|deathcore|glam metal|symphonic black metal|groove metal",
  pop: "pop|international pop|synth-pop|synthpop|electropop|dance-pop|baroque pop|j-pop|k-pop|mandopop|cantopop|art pop|power pop|post-britpop|britpop|chamber pop|ambient pop|city pop|jangle pop|latin pop|turkish pop|europop|teen pop|reggae-pop|country pop|french pop|german pop|russian pop|c-pop|kayōkyoku",
  electronic:
    "electronic|electro|electronica|dance|downtempo|trip hop|house|ambient|industrial|disco|big beat|trance|techno|electro house|breakbeat|progressive house|idm|synthwave|leftfield|drum and bass|drum & bass|electroclash|euro house|glitch|euro-disco|rave|eurodance|drill and bass|hybrid trap|darksynth|chillout|uk garage|electro-disco|hi-nrg|deep house|tropical house|hip house|trap edm|atmospheric drum and bass|tech house|hard trance|dubstep|edm|new rave|electronic music|dance music|electropunk|ambient techno|chillwave|new age",
  hiphop:
    "hip hop|hip-hop|rap|rap/hip hop|hip-hop/rap|pop rap|alternative hip hop|hardcore hip hop|conscious hip hop|west coast hip hop|grime|jersey club rap|electro hop|trap|political hip hop|east coast hip hop|gangsta rap|russian rap|cloud rap|jazz rap|rap rock",
  soul: "r&b|r&b/soul|contemporary r&b|soul|funk|pop soul|neo soul|blue-eyed soul|alternative r&b|rhythm and blues|motown|gospel",
  alternative:
    "alternative|indie|alternative rock|indie rock|indie pop|new wave|post-punk|dream pop|emo|alternative pop|alternative dance|post-punk revival|post-rock|alternative punk|grunge|shoegaze|post-hardcore|post-grunge|neo-psychedelia|indietronica|screamo|neue deutsche welle|new romantic|bedroom pop|dance-punk|twee pop|emo pop|slowcore|noise rock|alternative music|indie rock/rock pop|indie pop/folk|darkwave",
  folk: "folk|singer-songwriter|singer & songwriter|singer/songwriter|folk pop|country|indie folk|bluegrass|alternative folk|psychedelic folk|alternative country|classic country|americana|contemporary folk|traditional folk|celtic folk|chanson française|chanson|french chanson",
  jazz: "jazz|blues|acid jazz|jazz-funk|contemporary jazz|electric blues|swing|jazz fusion|smooth jazz|bossa nova|vocal jazz|soul jazz",
  classical:
    "classical|orchestral|contemporary classical|modern classical|cinematic classical|opera|baroque|classical crossover|chamber music|minimalism|symphony",
  other:
    "reggae|roots reggae|dancehall|dub|lounge|bhangra|musical|ska|reggaeton|flamenco|salsa|tango|easy listening|experimental|avant-garde|noise|lo-fi",
};
const families = new Map<string, Genre>();
for (const key of Object.keys(styles) as Genre[]) {
  for (const name of styles[key].split("|")) families.set(name, key);
}
function tag(name: string) {
  const genre = families.get(name.toLowerCase());
  return genre ? [{ name, genre }] : [];
}
function matches(t: Lookup, a: string, n: string) {
  return catalogueKey(t) === catalogueKey({ a, n });
}
function sameAlbum(t: Lookup, album?: string) {
  return (
    !!album &&
    !!t.album &&
    !!norm(album) &&
    latin(norm(t.album)) === latin(norm(album))
  );
}
export function byRecording(
  t: Lookup,
  results: Recording[] = [],
): Classification | null {
  const votes = new Map<string, number>();
  for (const r of results) {
    if (!t.isrc || !r.isrcs.includes(t.isrc)) continue;
    const lead = r["artist-credit"][0];
    if (
      !lead ||
      ![lead.name, lead.artist.name].some((a) => a && matches(t, a, r.title))
    )
      continue;
    for (const { name, count } of r.tags) {
      if (count > 0 && families.has(name.toLowerCase()))
        votes.set(name, Math.max(count, votes.get(name) ?? 0));
    }
  }
  const sorted = [...votes].sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return null;
  const tags = sorted
    .filter(([, n]) => 3 * n >= sorted[0][1])
    .slice(0, 4)
    .flatMap(([name]) => tag(name));
  return { source: "musicbrainz", confidence: "high", tags };
}
export function byAlbum(t: Lookup, d?: Album | null): Classification | null {
  if (!t.isrc || !d || !matches(t, d.artist, d.title) || !sameAlbum(t, d.album))
    return null;
  if (d.genres.some((g) => /films|scores|soundtrack/i.test(g))) return null;
  const tags = d.genres.flatMap(tag);
  return tags.length ? { source: "deezer", confidence: "low", tags } : null;
}
export function bySong(t: Lookup, results: Song[] = []): Classification | null {
  const songs = results.filter((s) => matches(t, s.artistName, s.trackName));
  const exact = songs.filter((s) => sameAlbum(t, s.collectionName));
  const labels = new Set(
    (exact.length ? exact : songs).map((s) => s.primaryGenreName),
  );
  if (labels.size !== 1) return null;
  const tags = tag([...labels][0]);
  return tags.length ? { source: "itunes", confidence: "medium", tags } : null;
}
