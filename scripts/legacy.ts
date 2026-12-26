import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { Member } from "../lib/music";
const path = "data/playlists.csv";
export function load() {
  const members = new Map<string, Member>();
  const rows: string[][] = parse(readFileSync(path), {
    bom: true,
    from_line: 2,
    skip_empty_lines: true,
  });
  for (const [name, id, n, a, sp, yt, file] of rows) {
    const m = members.get(name) ?? { name, tracks: [] as Member["tracks"] };
    if (id)
      m.tracks.push({
        id,
        n,
        a,
        ...(sp && { sp }),
        ...(yt && { yt }),
        ...(file && { file }),
      });
    members.set(name, m);
  }
  return [...members.values()];
}
