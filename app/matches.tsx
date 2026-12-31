"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowRight,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Info,
  X,
} from "lucide-react";
import { useLibrary } from "./collection";
import { Taste, TasteNote, TasteStatus, useTaste } from "./taste";
import { Genres, GenreNote, useGenres } from "./genres";
import { Words, WordMatrix } from "./words";
import { Help } from "./activity";
import { Art, Theme, trackCount, usePreference } from "./ui";
import { artistsLabel, percent, noun } from "./shared";
import { Share, SourcePicker } from "./views";
import {
  Artists,
  Overview,
  PairCovers,
  PlayAll,
  Songs,
  Tabs,
  metrics,
} from "./match-lists";
import { within, Metric, Pair } from "../lib/compare";
import type { Playlist } from "../lib/music";

// These controls change the shareable view without adding a history entry per tap.
function useOption<T extends string>(
  name: string,
  options: readonly T[],
): [T, (value: T) => void] {
  const current = useSearchParams().get(name);
  const selected = options.find((option) => option === current) ?? options[0];
  return [
    selected,
    (value) => {
      const url = new URL(location.href);
      if (value === options[0]) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
      window.history.replaceState(null, "", url);
    },
  ];
}
function path(lists: Playlist[], a: number, others: number[] = []) {
  const base = "/matches/" + lists[a].slug;
  const slugs = others.map((i) => lists[i].slug);
  return (
    base +
    (others.length > 1
      ? "?with=" + slugs.join(",")
      : others.length
        ? "/" + slugs[0]
        : "")
  );
}
function useProfileView() {
  const view = useSearchParams().get("view");
  return view === "taste" || view === "genres" || view === "words"
    ? view
    : null;
}
function tastePath(base: string, view: "taste" | "genres" | "words" = "taste") {
  return base + (base.includes("?") ? "&" : "?") + "view=" + view;
}
function Pick({
  a,
  others,
  primary = false,
}: {
  a: number;
  others: number[];
  primary?: boolean;
}) {
  const { playlists: p, people } = useLibrary();
  const router = useRouter();
  const taste = useProfileView();
  const [draft, choose] = useState(others),
    [q, search] = useState(""),
    [open, setOpen] = useState(false);
  const title = primary ? "Основной плейлист" : "Сравнить с";
  const item = primary ? p[a] : others.length === 1 ? p[others[0]] : null;
  function go(index: number, targets: number[]) {
    setOpen(false);
    const target = path(p, index, targets);
    router.push(taste ? tastePath(target, taste) : target, { scroll: false });
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        choose(others);
        search("");
      }}
    >
      <Dialog.Trigger
        className="m-picker"
        aria-label={title}
        title={item ? item.owner + " · " + item.title : title}
      >
        {item && <Art src={item.avatar ?? item.cover} />}
        <span className="min-w-0 flex-1">
          <small>{title}</small>
          <b className="truncate">
            {item
              ? item.owner + " · " + item.title
              : others.length
                ? noun(others.length, "плейлист", "плейлиста", "плейлистов")
                : "Все плейлисты"}
          </b>
        </span>
        <ChevronDown size={17} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="sheet picker-sheet"
          aria-describedby={undefined}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="icon close" title="Закрыть">
            <X />
          </Dialog.Close>
          <input
            className="m-input"
            aria-label="Найти плейлист"
            placeholder="Имя или плейлист"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="picker-items">
            {!primary && (
              <button className="choice" onClick={() => go(a, [])}>
                Все плейлисты{!draft.length && <Check size={19} />}
              </button>
            )}
            {p.map((x, i) => {
              if (
                (!primary && a === i) ||
                ![x.owner, x.title, x.telegram]
                  .join(" ")
                  .toLowerCase()
                  .includes(q.trim().toLowerCase())
              )
                return null;
              const selected = primary ? i === a : draft.includes(i);
              return (
                <button
                  key={x.slug}
                  className="queue-item"
                  aria-pressed={selected}
                  onClick={() =>
                    primary
                      ? go(
                          i,
                          others.filter((n) => n !== i),
                        )
                      : choose(
                          selected
                            ? draft.filter((n) => n !== i)
                            : [...draft, i],
                        )
                  }
                >
                  <Art src={x.avatar ?? x.cover} />
                  <span className="flex-1 min-w-0 truncate">
                    {x.owner} · {x.title}
                    <small>{trackCount(people[i].tracks.length)}</small>
                  </span>
                  {selected && <Check size={19} className="accent" />}
                </button>
              );
            })}
          </div>
          {!primary && (
            <button className="primary" onClick={() => go(a, draft)}>
              {draft.length
                ? "Сравнить · " + draft.length
                : "Сравнить со всеми"}
            </button>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function ScoreNote() {
  return (
    <details className="score-note">
      <summary>
        <Info size={15} />
        Как считаем совпадения
      </summary>
      <p>
        Сходство — доля общих основных исполнителей среди всех разных
        исполнителей в двух плейлистах. Каждого считаем один раз. Доли для
        отдельных плейлистов считаются от числа исполнителей в каждом из них.
      </p>
      <p>
        Треки сопоставляем по исполнителю и названию. Учитываем транслитерацию и
        объединяем некоторые версии и переиздания. Иногда разные записи могут
        попасть в одну группу.
      </p>
    </details>
  );
}
function Ranking({ a }: { a: number }) {
  const { matches, playlists: p } = useLibrary();
  const [metric, set] = useOption<Metric>("metric", [
    "score",
    "artists",
    "songs",
  ]);
  const [tab, view] = useOption<string>("view", [
    "ranking",
    "songs",
    "artists",
    "unique",
  ]);
  const rows = matches.matrix[a]
    .filter((r) => r.b !== a)
    .sort((x, y) => y[metric] - x[metric] || y.score - x.score);
  const s = matches.stats[a];
  const groups = matches.songs.filter((g) => g.by.has(a));
  const list = groups.map((g) => g.by.get(a)![0]);
  return (
    <>
      <div className="m-summary">
        {[s.shared, s.bands, s.unique].map((n, i) => {
          const key = ["songs", "artists", "unique"][i];
          return (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => view(tab === key ? "ranking" : key)}
            >
              <strong>{n}</strong>
              {["Общие треки", "Общие исполнители", "Уникальные треки"][i]}
            </button>
          );
        })}
      </div>
      {tab !== "ranking" && (
        <button className="back-rank" onClick={() => view("ranking")}>
          ← К рейтингу
        </button>
      )}
      {tab === "ranking" ? (
        <section>
          <div className="m-heading">
            <h2>Похожие плейлисты</h2>
            <select
              className="m-select"
              aria-label="Сортировать по"
              value={metric}
              onChange={(e) => set(e.target.value as Metric)}
            >
              {Object.entries(metrics).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <p className="m-caption">
            Длина полосы — относительно первого места.
          </p>
          <div className="ranking">
            {rows.map((r) => (
              <Link key={r.b} className="m-rank" href={path(p, a, [r.b])}>
                <Art src={p[r.b].avatar ?? p[r.b].cover} />
                <div className="min-w-0 flex-1">
                  <b className="truncate">
                    {p[r.b].owner} · {p[r.b].title}
                  </b>
                  <small>
                    {trackCount(r.songs)} · {artistsLabel(r.artists)}
                  </small>
                  <span className="m-bar">
                    <i
                      style={{
                        width: (r[metric] / (rows[0][metric] || 1)) * 100 + "%",
                      }}
                    />
                  </span>
                </div>
                <strong>
                  {metric === "score" ? percent(r.score) : r[metric]}
                </strong>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </section>
      ) : tab === "artists" ? (
        <Artists groups={matches.artists.filter((g) => g.by.has(a))} />
      ) : tab === "songs" ? (
        <>
          <PlayAll tracks={list} />
          <Songs tracks={list} groups={groups} />
        </>
      ) : (
        <Unique a={a} />
      )}
    </>
  );
}
function Unique({ a }: { a: number }) {
  const { people, matches } = useLibrary();
  const list = people[a].tracks.filter((t) => !matches.others(t, a).length);
  return (
    <>
      <PlayAll tracks={list} />
      <Songs tracks={list} empty="Все треки встречаются в других плейлистах" />
    </>
  );
}
function PairView({ a, b }: { a: number; b: number }) {
  const { matches, playlists: p } = useLibrary();
  const [tab, set] = useOption<string>("view", [
    "songs",
    "artists",
    "left",
    "right",
    "discover",
  ]);
  const { songs, artists, score } = matches.matrix[a][b];
  const { left, right, discover } = matches.differences(a, b);
  const groups = within(matches.songs, [a, b]);
  const list =
    tab === "left"
      ? left
      : tab === "right"
        ? right
        : tab === "discover"
          ? discover
          : groups.map((g) => g.track);
  const total = left.length + right.length + songs || 1;
  return (
    <>
      <div className="duet">
        <div className="pair-intro">
          <PairCovers a={a} b={b} />
          <div>
            <b>
              {p[a].owner} × {p[b].owner}
            </b>
            <strong>{percent(score)}</strong>
            <small>Сходство по исполнителям</small>
          </div>
        </div>
        <div className="directions">
          <b>{artistsLabel(artists)} в обоих плейлистах</b>
          {[a, b].map((i) => (
            <div key={i}>
              {p[i].owner}
              <span>
                {artists} из {matches.stats[i].artistTotal}
              </span>
              <b>
                {percent((artists / (matches.stats[i].artistTotal || 1)) * 100)}
              </b>
            </div>
          ))}
        </div>
      </div>
      <div className="overlap" aria-label="Распределение треков">
        {[left.length, songs, right.length].map((n, i) => (
          <button
            key={i}
            aria-pressed={tab === ["left", "songs", "right"][i]}
            onClick={() => set(["left", "songs", "right"][i])}
          >
            <strong>{n}</strong>
            {
              [
                "Только «" + p[a].title + "»",
                "Общие треки",
                "Только «" + p[b].title + "»",
              ][i]
            }
          </button>
        ))}
      </div>
      <div className="split-bar" aria-hidden>
        {[left.length, songs, right.length].map((n, i) => (
          <span key={i} style={{ width: (n / total) * 100 + "%" }} />
        ))}
      </div>
      <Tabs
        label="Сравнение пары"
        options={{
          songs: "Общие треки",
          artists: "Исполнители",
          differences: "Различия",
          discover: "Что послушать",
        }}
        value={["left", "right"].includes(tab) ? "differences" : tab}
        select={(v) => set(v === "differences" ? "left" : v)}
      />
      {["left", "right"].includes(tab) && (
        <Tabs
          label="Показать отличия"
          options={{
            left: p[a].owner + " · " + left.length,
            right: p[b].owner + " · " + right.length,
          }}
          value={tab}
          select={set}
        />
      )}
      {tab === "artists" ? (
        <Artists groups={within(matches.artists, [a, b])} />
      ) : (
        <>
          {tab === "discover" && (
            <p className="m-caption">
              Из «{p[b].title}» — другие треки исполнителей из «{p[a].title}».
            </p>
          )}
          {tab === "songs" && !songs && artists > 0 && (
            <button className="accent" onClick={() => set("artists")}>
              Общие исполнители · {artists} <ArrowRight size={17} />
            </button>
          )}
          <PlayAll tracks={list} />
          <Songs
            key={tab}
            tracks={list}
            empty={
              tab === "discover"
                ? "Других треков знакомых исполнителей нет"
                : tab === "songs"
                  ? "Общих треков нет"
                  : "Нет уникальных треков"
            }
          />
        </>
      )}
    </>
  );
}
function Multi({ ids }: { ids: number[] }) {
  const { matches, playlists: p } = useLibrary();
  const [mode, set] = useOption<string>("mode", ["two", "all"]),
    [kind, choose] = useOption<string>("kind", ["songs", "artists"]);
  const groups = within(
    kind === "songs" ? matches.songs : matches.artists,
    ids,
    mode === "two" ? 2 : ids.length,
  );
  const list = groups.map((g) => g.track);
  return (
    <>
      <div className="chips">
        {ids.map((i, n) =>
          n ? (
            <Link
              key={i}
              href={path(
                p,
                ids[0],
                ids.slice(1).filter((x) => x !== i),
              )}
            >
              {p[i].owner}
              <X size={15} />
            </Link>
          ) : (
            <b key={i}>{p[i].owner}</b>
          ),
        )}
      </div>
      <Tabs
        label="Участники"
        options={{ two: "Хотя бы у двоих", all: "У всех" }}
        value={mode}
        select={set}
      />
      <Tabs
        label="Что сравнить"
        options={{ songs: "Треки", artists: "Исполнители" }}
        value={kind}
        select={choose}
      />
      <div className="m-heading">
        <h2>
          {kind === "songs"
            ? trackCount(groups.length)
            : artistsLabel(groups.length)}
        </h2>
        {kind === "songs" && <PlayAll tracks={list} />}
      </div>
      {kind === "songs" ? (
        <Songs groups={groups} tracks={list} />
      ) : (
        <Artists groups={groups} />
      )}
    </>
  );
}
type PairMetric = Metric | "taste" | "genres";
const matrixOptions = {
  ...metrics,
  taste: "Вкусы",
  genres: "Жанры",
  words: "Слова",
};

function Matrix({ ids }: { ids: number[] }) {
  const [metric, set] = useOption<PairMetric | "words">("metric", [
    "score",
    "artists",
    "songs",
    "taste",
    "genres",
    "words",
  ]);
  return (
    <>
      <Tabs
        options={matrixOptions}
        label="Показатель матрицы"
        value={metric}
        select={set}
      />
      {metric === "words" ? (
        <WordMatrix ids={ids} />
      ) : (
        <PairMatrix metric={metric} />
      )}
    </>
  );
}

function PairMatrix({ metric }: { metric: PairMetric }) {
  const { matches, playlists: p } = useLibrary();
  const [pair, inspect] = useState<Pair>(matches.pairs[0]);
  const taste = metric === "taste" || metric === "genres";
  const sound = useTaste(metric === "taste");
  const genre = useGenres(metric === "genres");
  const query = metric === "genres" ? genre : sound;
  const amount = (r: Pair) =>
    taste ? query.data?.pairs[p[r.a].id]?.[p[r.b].id]?.score : r[metric];
  const scores = matches.pairs.map(amount).filter((n) => n !== undefined);
  const max = Math.max(0, ...scores);
  const min = taste ? Math.min(max, ...scores) : 0;
  const value = (r: Pair) => {
    const n = amount(r);
    return n === undefined ? "—" : taste || metric === "score" ? percent(n) : n;
  };
  const level = (r: Pair) => {
    const n = amount(r);
    if (n === undefined) return 0;
    return max === min
      ? max
        ? 5
        : 0
      : Math.ceil(((n - min) / (max - min)) * 5);
  };
  if (!pair) return <p>Нужно хотя бы два плейлиста</p>;
  if (taste && !query.data) return <TasteStatus query={query} />;
  return (
    <>
      <Link
        className="inspect"
        href={
          taste
            ? tastePath(path(p, pair.a, [pair.b]), metric)
            : path(p, pair.a, [pair.b])
        }
      >
        <PairCovers a={pair.a} b={pair.b} />
        <div>
          <b>
            {p[pair.a].owner} × {p[pair.b].owner}
          </b>
          <small>
            {trackCount(pair.songs)} · {artistsLabel(pair.artists)}
          </small>
        </div>
        <strong>{taste ? value(pair) : percent(pair.score)}</strong>
        <ArrowRight size={18} />
      </Link>
      <div className="heat-wrap">
        <div
          className="heat"
          style={{
            gridTemplateColumns:
              "104px repeat(" + p.length + ", minmax(48px,1fr))",
          }}
        >
          <span className="corner" />
          {p.map((x) => (
            <span className="col" key={x.slug} title={x.owner}>
              <Art src={x.avatar ?? x.cover} alt={x.owner} />
            </span>
          ))}
          {matches.matrix.map((row, i) => (
            <div className="heat-row" key={i}>
              <div className="axis">
                <Art src={p[i].avatar ?? p[i].cover} />
                {p[i].owner}
              </div>
              {row.map((r) => {
                const text =
                  p[i].owner +
                  " × " +
                  p[r.b].owner +
                  " · " +
                  matrixOptions[metric] +
                  ": " +
                  value(r);
                return i === r.b ? (
                  <span key={r.b} className="diagonal">
                    —
                  </span>
                ) : (
                  <button
                    key={r.b}
                    data-level={level(r)}
                    title={text}
                    aria-label={text}
                    aria-pressed={pair.a === i && pair.b === r.b}
                    onClick={() => inspect(r)}
                  >
                    {value(r)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="legend">
        {taste ? percent(min) : 0}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} data-level={i} />
        ))}
        {taste || metric === "score" ? percent(max) : max}
      </div>
      {metric === "genres" ? <GenreNote /> : taste && <TasteNote />}
    </>
  );
}
export default function Matches({
  parts,
  targets,
}: {
  parts: string[];
  targets: string[];
}) {
  const { playlists: p } = useLibrary();
  const [last, save] = usePreference("comparisonPlaylist", "");
  const [recent] = usePreference("lastPlaylist", "");
  const overview = !parts.length,
    matrix = parts[0] === "matrix";
  const lookup = (slug: string) => p.findIndex((x) => x.slug === slug);
  const a = lookup(parts[0]);
  const others = [
    ...new Set((parts[1] ? [parts[1]] : targets).map(lookup)),
  ].filter((i) => i !== a);
  useEffect(() => {
    if (a >= 0) save(parts[0]);
  }, [a]);
  const view = useProfileView();
  const taste = a >= 0 ? view : null;
  const words = taste === "words";
  const active = overview ? 0 : matrix ? 4 : words ? 3 : taste ? 2 : 1;
  const valid = a >= 0 && !others.includes(-1) && parts.length <= 2;
  const rankingUrl =
    "/matches/" +
    (lookup(last) >= 0 ? last : lookup(recent) >= 0 ? recent : p[0]?.slug);
  const current = valid ? path(p, a, others) : rankingUrl;
  const wordSelection =
    words && valid && others.length
      ? "&with=" + [a, ...others].map((i) => p[i].slug).join(",")
      : "";
  return (
    <div className="page matches">
      <div className="m-title">
        <h1>Совпадения</h1>
        <Share title="Совпадения" />
        <div className="mobile">
          <Help />
          <Theme />
        </div>
      </div>
      <nav className="m-nav" aria-label="Совпадения">
        {["Обзор", "Сравнение", "Вкусы", "Тексты", "Матрица"].map((n, i) => (
          <Link
            key={n}
            aria-current={active === i ? "page" : undefined}
            href={
              [
                "/matches",
                taste ? current : rankingUrl,
                tastePath(current, taste === "genres" ? taste : "taste"),
                tastePath(current, "words"),
                words
                  ? "/matches/matrix?metric=words" + wordSelection
                  : "/matches/matrix",
              ][i]
            }
          >
            {n}
          </Link>
        ))}
      </nav>
      {overview ? (
        <Overview />
      ) : matrix ? (
        <Matrix ids={others.filter((i) => i >= 0)} />
      ) : valid ? (
        <>
          <div className="m-selectors">
            <Pick a={a} others={others} primary />
            {others.length === 1 ? (
              <Link
                className="swap"
                title="Поменять местами"
                href={
                  taste
                    ? tastePath(path(p, others[0], [a]), taste)
                    : path(p, others[0], [a])
                }
              >
                <ArrowLeftRight size={18} />
              </Link>
            ) : (
              <span />
            )}
            <Pick a={a} others={others} />
          </div>
          {taste && !words && (
            <nav className="m-tabs" aria-label="Музыкальный профиль">
              <Link
                scroll={false}
                aria-current={taste === "taste" ? "page" : undefined}
                href={tastePath(current)}
              >
                Звучание
              </Link>
              <Link
                scroll={false}
                aria-current={taste === "genres" ? "page" : undefined}
                href={tastePath(current, "genres")}
              >
                Жанры
              </Link>
            </nav>
          )}
          {words ? (
            <Words a={a} others={others} />
          ) : taste === "genres" ? (
            <Genres a={a} others={others} />
          ) : taste ? (
            <Taste a={a} others={others} />
          ) : others.length === 0 ? (
            <Ranking a={a} />
          ) : others.length === 1 ? (
            <PairView a={a} b={others[0]} />
          ) : (
            <Multi ids={[a, ...others]} />
          )}
        </>
      ) : (
        <p className="no-results">Плейлист не найден</p>
      )}
      {!taste && <ScoreNote />}
      {!matrix && <SourcePicker />}
    </div>
  );
}
