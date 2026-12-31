"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpDown,
  ChartRadar,
  ArrowRight,
  ListFilter,
  Check,
  ChevronLeft,
  Clock,
  Ellipsis,
  ExternalLink,
  Play,
  Pause,
  Search,
  Share2,
  Shuffle,
  X,
  ListPlus,
  Music2,
  WholeWord,
} from "lucide-react";
import { useLibrary, PlaylistItem } from "./collection";
import {
  Help,
  TrackActivity,
  PlaylistActivity,
  LinkedComment,
  useActivity,
} from "./activity";
import { Art, Owner, Popup, SpotifyMark, trackCount, Theme } from "./ui";
import type { Track } from "../lib/music";
import { Stack, artistsLabel } from "./shared";
import { fmt } from "./player";
const lower = (s: string) => s.toLowerCase().replaceAll("ё", "е");
function Filter({
  value,
  set,
  global = false,
}: {
  value: string;
  set: (q: string) => void;
  global?: boolean;
}) {
  return (
    <div className="field">
      <Search size={19} />
      <input
        type="search"
        id={global ? "global" : "filter"}
        aria-label={global ? "Поиск" : "Поиск в плейлисте"}
        autoFocus={global}
        placeholder={
          global
            ? "Треки, исполнители, альбомы и плейлисты"
            : "Поиск в плейлисте"
        }
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button aria-label="Очистить" onClick={() => set("")}>
          <X size={16} />
        </button>
      )}
    </div>
  );
}
const sorts = ["По порядку", "По названию", "По исполнителю", "По альбому"];
function Sort({ by, set }: { by: number; set: (i: number) => void }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="sort"
        title="Сортировка"
        aria-label="Сортировка"
      >
        <ArrowUpDown size={17} />
        <span>{sorts[by]}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content aria-describedby={undefined} className="sheet">
          <Dialog.Title>Сортировка</Dialog.Title>
          {sorts.map((s, i) => (
            <Dialog.Close className="choice" key={s} onClick={() => set(i)}>
              {s}
              {i === by && <Check className="accent" />}
            </Dialog.Close>
          ))}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Share({ slug, title }: { slug?: string; title: string }) {
  const [copied, set] = useState(false);
  async function share() {
    const url = slug ? location.origin + "/playlists/" + slug : location.href;
    try {
      if (navigator.share) return await navigator.share({ url, title });
      await navigator.clipboard.writeText(url);
      set(true);
      setTimeout(() => set(false), 2200);
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        window.prompt("Ссылка на плейлист", url);
    }
  }
  return (
    <button className="circle" title="Поделиться" onClick={share}>
      {copied ? <Check /> : <Share2 />}
      {copied && (
        <span role="status" className="toast">
          Ссылка скопирована
        </span>
      )}
    </button>
  );
}
export function SourcePicker() {
  const { queue } = useLibrary();
  return (
    <div
      className="source-picker"
      role="group"
      aria-label="Источник воспроизведения"
    >
      <span>Слушать через</span>
      <div>
        {["Spotify", "YouTube"].map((name, i) => (
          <button
            type="button"
            key={name}
            aria-pressed={queue.useSp === (i === 0)}
            onClick={() => queue.changeSource(i === 0)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
export function PlaylistView() {
  const { trackIds, playlists, people, index, queue, meta, matches } =
    useLibrary();
  const [q, setQ] = useState(""),
    [by, sort] = useState(0),
    [sticky, stick] = useState(false);
  const [filter, changeFilter] = useState(0);
  const filters = ["Все треки", "С совпадениями", "Только в этом плейлисте"];
  const { data } = useActivity();
  const [anchor, setAnchor] = useState("");
  const p = playlists[index];
  const note = anchor.startsWith("#comment-")
    ? data?.notes.find((n) => n.id === anchor.slice(9))
    : undefined;
  const target = note?.trackId
    ? people[index]?.tracks.find((t) => trackIds[t.id] === note.trackId)
    : undefined;
  const linked = target
    ? "track-" + target.id
    : anchor.startsWith("#track-")
      ? anchor.slice(1)
      : "";
  useEffect(() => {
    const focus = () => setAnchor(location.hash);
    focus();
    window.addEventListener("hashchange", focus);
    return () => window.removeEventListener("hashchange", focus);
  }, [index]);
  useEffect(() => {
    if (!linked) return;
    const row = document.getElementById(linked);
    const frame = requestAnimationFrame(() => {
      row?.setAttribute("data-linked", "true");
      row?.scrollIntoView({ block: "center" });
    });
    return () => {
      cancelAnimationFrame(frame);
      row?.removeAttribute("data-linked");
    };
  }, [linked, index]);
  const hero = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const obs = new IntersectionObserver(
      ([entry]) => stick(entry.boundingClientRect.bottom < 54),
      { rootMargin: "-54px 0px 0px" },
    );
    if (hero.current) obs.observe(hero.current);
    return () => obs.disconnect();
  }, [index]);
  if (!p)
    return (
      <div className="empty">
        Плейлист не найден
        <Link className="accent" href="/">
          Все плейлисты
        </Link>
      </div>
    );
  const tracks = people[index].tracks;
  const stats = matches.stats[index];
  const list = tracks.filter(
    (t) =>
      (!filter || matches.others(t, index).length > 0 === (filter === 1)) &&
      lower(
        [t.n, t.a, meta(t).al, meta(t).credits?.join(" ")].join(" "),
      ).includes(lower(q.trim())),
  );
  const val = (t: Track) =>
    by === 1 ? t.n : by === 2 ? t.a : meta(t).al || "яяя";
  if (by) list.sort((a, b) => val(a).localeCompare(val(b), "ru"));
  const minutes = tracks.every((t) => meta(t).duration)
    ? Math.round(tracks.reduce((n, t) => n + meta(t).duration!, 0) / 60000)
    : 0;
  const here =
    !!queue.playing && list.some((t) => queue.playing?.track.id === t.id);
  const play = () => {
    if (!list.length) return;
    if (here) queue.toggle.current?.();
    else queue.start(list[0], list);
  };
  return (
    <div className="page">
      <div className={"topline " + (sticky ? "stuck" : "")}>
        <Link href="/" className="mobile">
          <ChevronLeft />
          {sticky ? "" : "Плейлисты"}
        </Link>
        {sticky && (
          <>
            <b className="truncate">{p.title}</b>
            <button
              aria-label={here && !queue.paused ? "Пауза" : "Слушать"}
              onClick={play}
              className="icon accent"
            >
              {here && !queue.paused ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </button>
          </>
        )}{" "}
        {!sticky && (
          <div className="mobile">
            <Help />
            <Theme />
          </div>
        )}
      </div>
      <div className="hero" ref={hero}>
        <Art
          className="cover"
          src={p.cover}
          alt={p.title}
          fallback={
            <span className="mosaic">
              {tracks
                .filter((t) => meta(t).img)
                .slice(0, 4)
                .map((t) => (
                  <Art src={meta(t).img} key={t.id} />
                ))}
            </span>
          }
        />
        <div className="details">
          <div className="kicker desktop">Плейлист</div>
          <h1>{p.title}</h1>
          <div className="facts">
            <Owner list={p} arrow />
            <span>·</span>
            {trackCount(tracks.length)}
            {minutes > 0 && (
              <span>
                · {Math.floor(minutes / 60)} ч {minutes % 60} мин
              </span>
            )}
          </div>
          <div className="match-links">
            <Link className="match-summary" href={"/matches/" + p.slug}>
              Совпадения: {trackCount(stats.shared)} ·{" "}
              {artistsLabel(stats.bands)} <ArrowRight size={15} />
            </Link>
            <Link
              className="match-summary"
              href={"/matches/" + p.slug + "?view=taste"}
            >
              <ChartRadar size={16} /> Музыкальный профиль
            </Link>
            <Link
              className="match-summary"
              href={"/matches/" + p.slug + "?view=words"}
            >
              <WholeWord size={16} /> Топ слов
            </Link>
          </div>
          <div className="actions">
            <button className="primary" onClick={play} disabled={!list.length}>
              {here && !queue.paused ? (
                <>
                  <Pause fill="currentColor" />
                  Пауза
                </>
              ) : (
                <>
                  <Play fill="currentColor" />
                  Слушать
                </>
              )}
            </button>
            <button
              className="circle"
              title="Перемешать"
              disabled={!list.length}
              onClick={() =>
                queue.start(
                  list[Math.floor(Math.random() * list.length)],
                  list,
                  true,
                )
              }
            >
              <Shuffle />
            </button>
            {p.spotifyId && (
              <a
                className="circle"
                target="_blank"
                rel="noreferrer"
                href={"https://open.spotify.com/playlist/" + p.spotifyId}
                title="Открыть в Spotify"
              >
                <SpotifyMark />
              </a>
            )}
            <Share slug={p.slug} title={p.title} />
          </div>
          <SourcePicker />
        </div>
      </div>
      <PlaylistActivity p={p} ids={tracks.map((t) => trackIds[t.id])} />
      {note && (target || note.playlistId === p.id) && (
        <LinkedComment
          key={note.id}
          note={note}
          title={target?.n ?? p.title}
          close={() => {
            const hash = linked ? "#" + linked : "";
            history.replaceState(
              null,
              "",
              location.pathname + location.search + hash,
            );
            setAnchor(hash);
          }}
        />
      )}
      <div className="tools">
        <Filter value={q} set={setQ} />
        <Popup
          className={"sort match-filter" + (filter ? " accent" : "")}
          label="Фильтр совпадений"
          options={filters.map((text, i) => ({
            text,
            selected: i === filter,
            action: () => changeFilter(i),
          }))}
        >
          <ListFilter size={18} />
          <span>{filters[filter]}</span>
        </Popup>
        <Sort by={by} set={sort} />
      </div>
      {filter !== 0 && (
        <button className="mobile filter-tag" onClick={() => changeFilter(0)}>
          {filters[filter]} <X size={16} />
        </button>
      )}
      <Rows list={list} />
    </div>
  );
}
function Rows({
  list,
  owners,
}: {
  list: Track[];
  owners?: Map<string, number[]>;
}) {
  const { trackIds, queue, meta, playlists, matches, index } = useLibrary();
  const [limit, show] = useState(60);
  const [added, notify] = useState<Track>();
  useEffect(() => {
    if (added) {
      const id = setTimeout(() => notify(undefined), 1800);
      return () => clearTimeout(id);
    }
  }, [added]);
  const timed = list.some((t) => meta(t).duration);
  if (!list.length) return <div className="empty">Ничего не найдено</div>;
  return (
    <div className={owners ? "tracks" : "tracks with-matches"}>
      {added && (
        <div className="toast" role="status">
          Трек в очереди
        </div>
      )}
      <div className="track-head desktop">
        <span>№</span>
        <span>Название</span>
        <span>{owners ? "Плейлисты" : "Альбом"}</span>
        {!owners && <span>Есть у</span>}
        <span>{timed && <Clock size={16} />}</span>
        <span />
      </div>
      <ol>
        {list.slice(0, owners ? limit : list.length).map((t, i) => {
          const m = meta(t),
            active = t.id === queue.playing?.track.id,
            playing = active && !queue.paused;
          const indices = owners?.get(t.sp ?? t.id);
          const play = () =>
            active ? queue.toggle.current?.() : queue.start(t, list);
          return (
            <li
              id={"track-" + t.id}
              key={t.id}
              className={"track " + (active ? "selected" : "")}
            >
              <button
                className="song"
                onClick={play}
                title={playing ? "Пауза" : "Слушать"}
              >
                <span className="number desktop">
                  {playing ? (
                    <span className="equalizer">
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="thumb">
                  <Art src={m.img} />
                  <span className="hoverplay">
                    {playing ? <Pause /> : <Play />}
                  </span>
                </span>
                <span className="songinfo">
                  <span className="truncate">{t.n}</span>
                  <small className="truncate">
                    {m.credits?.join(", ") || t.a}
                  </small>
                </span>
              </button>
              {indices && (
                <div className="mobile credits">
                  {indices.map((j) => (
                    <Owner list={playlists[j]} key={j} />
                  ))}
                </div>
              )}
              <div className="album desktop truncate">
                {indices
                  ? indices.map((j) => (
                      <Link key={j} href={"/playlists/" + playlists[j].slug}>
                        {playlists[j].title}
                      </Link>
                    ))
                  : m.al}
              </div>
              {!owners && (
                <div className="match-slot">
                  <Stack ids={matches.others(t, index)} track={t} />
                </div>
              )}
              <time className="desktop">
                {m.duration ? fmt(m.duration / 1000) : ""}
              </time>
              <div className="row-actions">
                <TrackActivity id={trackIds[t.id]} title={t.n} />
                <Popup
                  label={"Действия: " + t.n}
                  options={[
                    {
                      text: "В очередь",
                      icon: <ListPlus />,
                      action: () => {
                        queue.enqueue(t);
                        notify(t);
                      },
                    },
                    ...(indices?.map((j) => ({
                      text: playlists[j].title,
                      icon: <Music2 />,
                      href: "/playlists/" + playlists[j].slug,
                    })) ?? []),
                    ...(t.sp
                      ? [
                          {
                            text: "Открыть в Spotify",
                            icon: <SpotifyMark />,
                            href: "https://open.spotify.com/track/" + t.sp,
                          },
                        ]
                      : []),
                    {
                      text: "Открыть в YouTube",
                      icon: <ExternalLink />,
                      href: t.yt
                        ? "https://youtu.be/" + t.yt
                        : "https://www.youtube.com/results?search_query=" +
                          encodeURIComponent(t.a + " " + t.n),
                    },
                  ]}
                >
                  <Ellipsis />
                </Popup>
              </div>
            </li>
          );
        })}
      </ol>
      {owners && list.length > limit && (
        <button className="more" onClick={() => show((n) => n + 60)}>
          Показать ещё
        </button>
      )}
    </div>
  );
}
export function SearchView() {
  const { people, playlists, meta } = useLibrary();
  const [q, set] = useState("");
  const term = lower(q.trim());
  const rank = (t: Track) =>
    [t.n, t.a, meta(t).al ?? ""].some((s) => lower(s) === term)
      ? 0
      : lower(t.n).includes(term)
        ? 1
        : lower(t.a).includes(term)
          ? 2
          : 3;
  const results = playlists
    .map((p, i) => ({ ...p, i }))
    .filter((p) =>
      lower([p.title, p.owner, p.telegram].join(" ")).includes(term),
    );
  const artists = new Set<string>(),
    albums = new Set<string>(),
    songs = new Map<string, Track>(),
    owners = new Map<string, number[]>();
  if (term)
    people.forEach((p, i) =>
      p.tracks.forEach((t) => {
        const album = meta(t).al;
        if (lower(t.a).includes(term)) artists.add(t.a);
        if (album && lower(album).includes(term)) albums.add(album);
        if (!lower([t.n, t.a, album].join(" ")).includes(term)) return;
        const id = t.sp ?? t.id;
        if (!songs.has(id)) songs.set(id, t);
        owners.set(id, [...(owners.get(id) ?? []), i]);
      }),
    );
  return (
    <div className="page search-page">
      <div className="flex items-center justify-between">
        <h1>Поиск</h1>
        <div className="mobile">
          <Help />
          <Theme />
        </div>
      </div>
      <Filter global value={q} set={set} />
      <SourcePicker />
      {results.length > 0 && (
        <>
          <h2>Плейлисты</h2>
          <div className="results">
            {results.map((p) => (
              <PlaylistItem key={p.slug} list={p} tracks={people[p.i].tracks} />
            ))}
          </div>
        </>
      )}
      {[artists, albums].map(
        (group, i) =>
          group.size > 0 && (
            <section key={i}>
              <h2>{i ? "Альбомы" : "Исполнители"}</h2>
              <div className="chips">
                {[...group].slice(0, 8).map((s) => (
                  <button onClick={() => set(s)} key={s}>
                    {s}
                  </button>
                ))}
              </div>
            </section>
          ),
      )}
      {songs.size > 0 && (
        <>
          <h2>Треки</h2>
          <Rows
            key={term}
            list={[...songs.values()].sort((a, b) => rank(a) - rank(b))}
            owners={owners}
          />
        </>
      )}
      {!songs.size && !results.length && (
        <div className="empty">Ничего не найдено</div>
      )}
    </div>
  );
}
