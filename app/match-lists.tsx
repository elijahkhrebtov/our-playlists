"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronDown, Play, Pause, ArrowRight } from "lucide-react";
import { TrackActivity } from "./activity";
import { useLibrary } from "./collection";
import { Art, trackCount } from "./ui";
import { Stack, noun, artistsLabel, percent } from "./shared";
import { Track } from "../lib/music";
import { Group, Metric } from "../lib/compare";

export const metrics: Record<Metric, string> = {
  score: "Сходство",
  songs: "Треки",
  artists: "Исполнители",
};
export function Tabs<T extends string>({
  options,
  value,
  select,
  label,
}: {
  options: Record<T, string>;
  value: T;
  select: (v: T) => void;
  label: string;
}) {
  return (
    <div className="m-tabs" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((k) => (
        <button key={k} aria-pressed={value === k} onClick={() => select(k)}>
          {options[k]}
        </button>
      ))}
    </div>
  );
}
export function PlayAll({ tracks }: { tracks: Track[] }) {
  const { queue } = useLibrary();
  return tracks.length ? (
    <button className="m-play" onClick={() => queue.start(tracks[0], tracks)}>
      <Play size={14} fill="currentColor" />
      Слушать все
    </button>
  ) : null;
}
export function Song({
  track,
  list,
  tile = false,
}: {
  track: Track;
  list: Track[];
  tile?: boolean;
}) {
  const { queue, meta } = useLibrary();
  const active = track.id === queue.playing?.track.id;
  const playing = active && !queue.paused;
  return (
    <button
      className={"m-song " + (active ? "accent" : "")}
      title={track.n + " · " + track.a}
      onClick={() =>
        active ? queue.toggle.current?.() : queue.start(track, list)
      }
    >
      <span className="m-art">
        <Art src={meta(track).img} />
        {(tile || active) && (
          <span>
            {playing ? (
              <Pause size={15} fill="currentColor" />
            ) : (
              <Play size={15} fill="currentColor" />
            )}
          </span>
        )}
      </span>
      <span className="min-w-0">
        <b className="truncate">{track.n}</b>
        <small className="truncate">{track.a}</small>
      </span>
    </button>
  );
}
export function Songs({
  tracks,
  groups,
  empty = "Общих треков нет",
}: {
  tracks: Track[];
  groups?: Group[];
  empty?: string;
}) {
  const { trackIds } = useLibrary();
  const [limit, setLimit] = useState(40);
  if (!tracks.length) return <p className="no-results">{empty}</p>;
  return (
    <>
      <div className="m-list">
        {tracks.slice(0, limit).map((t, i) => (
          <div className="m-row" key={t.id}>
            <Song track={t} list={tracks} />
            {groups && <Stack ids={[...groups[i].by.keys()]} track={t} />}
            <TrackActivity id={trackIds[t.id]} title={t.n} />
          </div>
        ))}
      </div>
      {tracks.length > limit && (
        <button className="more" onClick={() => setLimit(limit + 40)}>
          Показать ещё
        </button>
      )}
    </>
  );
}
export function Artists({
  groups,
  limit = 12,
}: {
  groups: Group[];
  limit?: number;
}) {
  const { playlists } = useLibrary();
  const [shown, show] = useState(limit);
  if (!groups.length)
    return <p className="no-results">Общих исполнителей нет</p>;
  return (
    <div className="artist-stats">
      {groups.slice(0, shown).map((g) => (
        <details key={g.track.id}>
          <summary>
            <span className="truncate">{g.track.a.split(", ")[0]}</span>
            <span className="m-bar">
              <i
                style={{ width: (g.by.size / groups[0].by.size) * 100 + "%" }}
              />
            </span>
            <b>{g.by.size}</b>
            <ChevronDown size={16} />
          </summary>
          <div className="artist-tracks">
            {[...g.by].map(([i, tracks]) => (
              <section key={i}>
                <Link href={"/playlists/" + playlists[i].slug}>
                  {playlists[i].owner} · {playlists[i].title}
                </Link>
                {tracks.map((t) => (
                  <Song key={t.id} track={t} list={tracks} />
                ))}
              </section>
            ))}
          </div>
        </details>
      ))}
      {groups.length > shown && (
        <button className="more" onClick={() => show(shown + 20)}>
          Показать ещё
        </button>
      )}
    </div>
  );
}
function Popular() {
  const { matches } = useLibrary();
  const [all, expand] = useState(false),
    [min, setMin] = useState("2");
  const groups = matches.songs.filter((g) => g.by.size >= Number(min));
  const tracks = groups.map((g) => g.track);
  const filters = Object.fromEntries(
    Array.from(
      { length: Math.max(0, (matches.songs[0]?.by.size ?? 1) - 1) },
      (_, i) => [i + 2, i + 2 + "+"],
    ),
  );
  return (
    <section>
      <div className="m-heading">
        <h2>Общие треки</h2>
        <button
          onClick={() => {
            expand(!all);
            setMin("2");
          }}
        >
          {all ? "Свернуть" : "Все " + matches.songs.length}
          <ArrowRight size={16} />
        </button>
      </div>
      <div className="m-controls">
        <PlayAll tracks={tracks} />
        {all && (
          <Tabs
            label="Минимум плейлистов"
            options={filters}
            value={min}
            select={setMin}
          />
        )}
      </div>
      {all ? (
        <Songs tracks={tracks} groups={groups} />
      ) : (
        <div className="popular-scroll">
          {groups.slice(0, 9).map((g) => (
            <div key={g.track.id}>
              <Song tile track={g.track} list={tracks} />
              <Stack ids={[...g.by.keys()]} track={g.track} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
function Uniqueness() {
  const { matches, playlists } = useLibrary();
  const options = {
    uniqueSongs: "Уникальные треки",
    uniqueArtists: "Уникальные исполнители",
    shared: "Общие треки",
    bands: "Общие исполнители",
  };
  const [key, set] = useState<keyof typeof options>("uniqueSongs");
  const stats = [...matches.stats].sort((a, b) => b[key] - a[key]);
  const relative = key === "uniqueSongs" || key === "uniqueArtists";
  const max = relative ? 100 : stats[0]?.[key] || 1;
  return (
    <section>
      <h2>Плейлисты</h2>
      <select
        className="m-select"
        value={key}
        aria-label="Сортировка плейлистов"
        onChange={(e) => set(e.target.value as keyof typeof options)}
      >
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      {stats.map((s) => {
        const p = playlists[s.i],
          n = s[key];
        return (
          <Link className="m-rank" href={"/matches/" + p.slug} key={s.i}>
            <Art src={p.avatar ?? p.cover} />
            <div className="min-w-0 flex-1">
              <b>{p.owner}</b>
              <small>
                {key === "uniqueSongs"
                  ? s.unique + " из " + s.total
                  : key === "uniqueArtists"
                    ? s.artistTotal - s.bands + " из " + s.artistTotal
                    : p.title}
              </small>
              <span className="m-bar">
                <i style={{ width: (n / max) * 100 + "%" }} />
              </span>
            </div>
            <strong>{relative ? percent(n) : n}</strong>
          </Link>
        );
      })}
    </section>
  );
}
export function PairCovers({ a, b }: { a: number; b: number }) {
  const { playlists: p } = useLibrary();
  return (
    <span className="twin">
      <Art src={p[a].avatar ?? p[a].cover} />
      <Art src={p[b].avatar ?? p[b].cover} />
    </span>
  );
}
function Counter({ value }: { value: number }) {
  const [number, setNumber] = useState(value);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    function tick(now: number) {
      const fraction = Math.min(1, Math.max(0, (now - start) / 550));
      setNumber(Math.round(value * (1 - (1 - fraction) ** 3)));
      if (fraction < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <strong aria-label={String(value)}>{number.toLocaleString("ru")}</strong>
  );
}
export function Overview() {
  const { matches, people, playlists: p } = useLibrary();
  const counts = [
    people.length,
    people.reduce((n, m) => n + m.tracks.length, 0),
    matches.songs.length,
    matches.artists.length,
  ];
  return (
    <>
      <div className="stat-banner">
        {counts.map((n, i) => {
          const labels = [
            noun(n, "плейлист", "плейлиста", "плейлистов"),
            trackCount(n),
            noun(n, "общий трек", "общих трека", "общих треков"),
            noun(
              n,
              "общий исполнитель",
              "общих исполнителя",
              "общих исполнителей",
            ),
          ];
          return (
            <div key={i}>
              <Counter value={n} />
              {labels[i].slice(String(n).length + 1)}
            </div>
          );
        })}
        <svg viewBox="0 0 240 170" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <ellipse
              key={i}
              fill="none"
              stroke="currentColor"
              cx={80 + i * 8}
              cy={88}
              rx={49}
              ry={99}
              transform={"rotate(" + (i * 6 - 36) + " " + (80 + i * 8) + " 88)"}
            />
          ))}
        </svg>
      </div>
      <Popular />
      <section>
        <h2>Самые похожие пары</h2>
        <div className="top-pairs">
          {matches.pairs.slice(0, 3).map(({ a, b, songs, artists, score }) => (
            <Link
              key={a + "-" + b}
              href={"/matches/" + p[a].slug + "/" + p[b].slug}
            >
              <div>
                <PairCovers a={a} b={b} />
                <strong>{percent(score)}</strong>
              </div>
              <b>
                {p[a].owner} × {p[b].owner}
              </b>
              <small>
                {trackCount(songs)} · {artistsLabel(artists)}
              </small>
            </Link>
          ))}
        </div>
      </section>
      <div className="overview-cols">
        <section>
          <h2>Общие исполнители</h2>
          <span className="m-caption">По числу плейлистов</span>
          <Artists groups={matches.artists} />
        </section>
        <Uniqueness />
      </div>
    </>
  );
}
