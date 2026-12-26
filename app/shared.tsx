"use client";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronRight, X } from "lucide-react";
import { Art } from "./ui";
import { useLibrary } from "./collection";
import { songKey, Track } from "../lib/music";
export function noun(n: number, one: string, few: string, many: string) {
  return (
    n +
    " " +
    (n % 100 >= 11 && n % 100 <= 14
      ? many
      : n % 10 === 1
        ? one
        : n % 10 >= 2 && n % 10 <= 4
          ? few
          : many)
  );
}
export const artistsLabel = (n: number) =>
  noun(n, "исполнитель", "исполнителя", "исполнителей");
export const percent = (n: number) =>
  n.toLocaleString("ru", { maximumFractionDigits: 1 }) + "%";
export function Stack({ ids, track }: { ids: number[]; track: Track }) {
  const { playlists, matches } = useLibrary();
  if (!ids.length) return null;
  const group = matches.songMap.get(songKey(track));
  const url = (i: number) =>
    "/playlists/" + playlists[i].slug + "#track-" + group?.by.get(i)?.[0].id;
  const label = ids
    .map((i) => playlists[i].owner + " · " + playlists[i].title)
    .join(", ");
  const covers = ids
    .slice(0, 3)
    .map((i) => (
      <Art key={i} src={playlists[i].avatar ?? playlists[i].cover} />
    ));
  const extra = ids.length > 3 ? <span>+{ids.length - 3}</span> : null;
  return (
    <div className="stack">
      <div className="desktop stack-links">
        {ids.slice(0, 3).map((i, k) => (
          <Link
            key={i}
            title={playlists[i].owner + " · " + playlists[i].title}
            href={url(i)}
          >
            {covers[k]}
          </Link>
        ))}
      </div>
      <Dialog.Root>
        <Dialog.Trigger
          aria-label={"Есть у: " + label}
          className={"stack-button" + (extra ? " overflow-count" : "")}
        >
          <span className="mobile">{covers}</span>
          {extra}
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="sheet" aria-describedby={undefined}>
            <Dialog.Title>Есть в плейлистах</Dialog.Title>
            <Dialog.Close className="icon close" title="Закрыть">
              <X />
            </Dialog.Close>
            {ids.map((i) => (
              <Dialog.Close asChild key={i}>
                <Link href={url(i)} className="queue-item">
                  <Art src={playlists[i].avatar ?? playlists[i].cover} />
                  <span className="min-w-0 flex-1 truncate">
                    {playlists[i].title}
                    <small>{playlists[i].owner}</small>
                  </span>
                  <ChevronRight size={18} />
                </Link>
              </Dialog.Close>
            ))}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
