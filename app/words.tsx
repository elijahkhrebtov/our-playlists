"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, Info } from "lucide-react";
import { api } from "../lib/api";
import {
  commonWords,
  topSize,
  type TopWord,
  type WordData,
} from "../lib/words";
import { useLibrary } from "./collection";
import { PlayAll, Songs } from "./match-lists";
import { noun } from "./shared";
import { TasteStatus } from "./taste";
import { Art } from "./ui";
import { WordCloud } from "./word-cloud";

function useWords() {
  return useQuery({
    queryKey: ["words"],
    queryFn: () => api<WordData>("/words"),
    staleTime: 60000,
    retry: false,
  });
}
const path = (...slugs: string[]) =>
  "/matches/" + slugs.join("/") + "?view=words";
const times = (n: number) => noun(n, "раз", "раза", "раз");
const songsLabel = (n: number) => noun(n, "песне", "песнях", "песнях");

const withGloss = (data: WordData, word: string) =>
  data.glosses[word] ? word + " (" + data.glosses[word] + ")" : word;
const wordList = (data: WordData, words: string[]) =>
  words.map((word) => withGloss(data, word)).join(", ");

function Word({
  item,
  gloss,
  max,
  index,
  shared,
}: {
  item: TopWord;
  gloss?: string;
  max: number;
  index: number;
  shared: boolean;
}) {
  const { people } = useLibrary();
  const [open, set] = useState(false);
  const ids = new Set(open ? item.songs : []);
  const list = people[index].tracks.filter((t) => ids.has(t.id));
  return (
    <details onToggle={(e) => set(e.currentTarget.open)}>
      <summary>
        <span
          className={"truncate" + (shared ? " accent" : "")}
          title={gloss && item.word + " — " + gloss}
        >
          {item.word}
          {gloss && <small className="gloss"> {gloss}</small>}
        </span>
        <span className="m-bar">
          <i style={{ width: (item.count / max) * 100 + "%" }} />
        </span>
        <b>{item.count}</b>
        <ChevronDown size={16} />
      </summary>
      {open && (
        <div className="word-songs">
          <p className="m-caption">
            {times(item.count)} в {songsLabel(item.songs.length)}
          </p>
          <PlayAll tracks={list} />
          <Songs tracks={list} />
        </div>
      )}
    </details>
  );
}

function Top({
  index,
  data,
  shared,
  title = false,
}: {
  index: number;
  data: WordData;
  shared: Set<string>;
  title?: boolean;
}) {
  const { playlists } = useLibrary();
  const p = playlists[index];
  const profile = data.profiles[p.id];
  return (
    <section>
      {title && (
        <h2>
          {p.owner} · {p.title}
        </h2>
      )}
      <p className="m-caption">
        {profile?.top
          ? "По текстам " + profile.covered + " из " + profile.total + " песен."
          : "Пока не хватает текстов. Нужны хотя бы пять песен и половина плейлиста."}
      </p>
      {profile?.top && (
        <div className="artist-stats word-stats">
          {profile.top.map((item) => (
            <Word
              key={item.word}
              item={item}
              gloss={data.glosses[item.word]}
              index={index}
              max={profile.top![0].count}
              shared={shared.has(item.word)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Ranking({ a, data }: { a: number; data: WordData }) {
  const { playlists: p } = useLibrary();
  const rows = p
    .map((x, i) => ({ i, words: commonWords(data, p[a].id, x.id) }))
    .filter(({ i }) => i !== a)
    .sort((x, y) => (y.words?.length ?? -1) - (x.words?.length ?? -1));
  if (!rows.some((r) => r.words)) return null;
  return (
    <section>
      <h2>Общие слова с другими</h2>
      <div className="word-ranking">
        {rows.map(({ i, words }) => (
          <Link className="m-rank" key={i} href={path(p[a].slug, p[i].slug)}>
            <Art src={p[i].avatar ?? p[i].cover} />
            <div className="min-w-0 flex-1">
              <b className="truncate">
                {p[i].owner} · {p[i].title}
              </b>
              <small>
                {words
                  ? wordList(data, words) || "Общих слов в топах нет"
                  : "Не хватает текстов"}
              </small>
            </div>
            <strong>{words?.length ?? "—"}</strong>
            <ArrowRight size={16} />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function WordMatrix({ ids }: { ids: number[] }) {
  const { playlists } = useLibrary();
  const query = useWords();
  if (!query.data) return <TasteStatus query={query} />;
  return (
    <>
      {ids.length > 0 && (
        <Link className="match-summary" href="/matches/matrix?metric=words">
          Все плейлисты <ArrowRight size={15} />
        </Link>
      )}
      <Matrix
        ids={ids.length ? ids : playlists.map((_, i) => i)}
        data={query.data}
      />
      <WordNote />
    </>
  );
}

function Matrix({ ids, data }: { ids: number[]; data: WordData }) {
  const { playlists: p } = useLibrary();
  const [selected, select] = useState<[string, number]>();
  const columns = ids.filter((i) => data.profiles[p[i].id]?.top);
  const inTop = (word: string, i: number) =>
    !!data.profiles[p[i].id].top!.some((t) => t.word === word);
  const rows = data.matrix.filter(({ word }) =>
    columns.some((i) => inTop(word, i)),
  );
  if (columns.length < 2)
    return (
      <p className="m-caption">
        Для матрицы нужны хотя бы два плейлиста с топом слов.
      </p>
    );
  // Playlists differ in length, so the colour shows the rate per song.
  const rate = (count: number, i: number) =>
    count / data.profiles[p[i].id].covered;
  const max = Math.max(
    ...rows.flatMap(({ counts }) =>
      columns.map((i) => rate(counts[p[i].id] ?? 0, i)),
    ),
  );
  const row = rows.find((r) => r.word === selected?.[0]) ?? rows[0];
  const column =
    columns.find((i) => i === selected?.[1]) ??
    columns.find((i) => inTop(row.word, i))!;
  const amount = row.counts[p[column].id] ?? 0;
  const tops = columns.filter((i) => inTop(row.word, i)).length;
  return (
    <section>
      <h2>Матрица слов</h2>
      <p className="m-caption">
        Все слова из топ-{topSize}. Число показывает, сколько раз слово
        встретилось, цвет — насколько часто в пересчёте на песню. Жирным
        выделены слова из топа плейлиста.
      </p>
      <Link className="inspect" href={path(p[column].slug)}>
        <Art src={p[column].avatar ?? p[column].cover} />
        <div className="min-w-0 flex-1">
          <b className="block truncate">
            {withGloss(data, row.word)} · {p[column].owner}
          </b>
          <small>
            В топе у {tops} из {columns.length}
          </small>
        </div>
        <strong>{amount}</strong>
        <ArrowRight size={18} />
      </Link>
      <div className="heat-wrap">
        <div
          className="heat"
          style={{
            gridTemplateColumns:
              "104px repeat(" + columns.length + ", minmax(48px,1fr))",
          }}
        >
          <span className="corner" />
          {columns.map((i) => (
            <span className="col" key={i} title={p[i].owner}>
              <Art src={p[i].avatar ?? p[i].cover} alt={p[i].owner} />
            </span>
          ))}
          {rows.map(({ word, counts }) => (
            <div className="heat-row" key={word}>
              <div className="axis" title={withGloss(data, word)}>
                <span className="truncate">
                  {word}
                  {data.glosses[word] && (
                    <small className="gloss truncate">
                      {data.glosses[word]}
                    </small>
                  )}
                </span>
              </div>
              {columns.map((i) => {
                const n = counts[p[i].id] ?? 0;
                const top = inTop(word, i);
                const text =
                  withGloss(data, word) +
                  " · " +
                  p[i].owner +
                  ": " +
                  times(n) +
                  (top ? ", в топ-" + topSize : "");
                return (
                  <button
                    key={i}
                    className={top ? "in-top" : ""}
                    data-level={Math.ceil((5 * rate(n, i)) / max)}
                    title={text}
                    aria-label={text}
                    aria-pressed={word === row.word && i === column}
                    onClick={() => select([word, i])}
                  >
                    {n || ""}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="legend">
        Реже
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} data-level={i} />
        ))}
        Чаще
      </div>
    </section>
  );
}

function ComparedWord({
  row,
  ids,
  data,
}: {
  row: WordData["matrix"][number];
  ids: number[];
  data: WordData;
}) {
  const { playlists, people } = useLibrary();
  const [open, setOpen] = useState(false);
  const sides = ids.map((index) => {
    const { id, owner } = playlists[index];
    const songs = row.songs[id] ?? [];
    const covered = data.profiles[id].covered;
    return {
      index,
      owner,
      songs,
      covered,
      share: (100 * songs.length) / covered,
    };
  });
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>
          {row.word}
          {data.glosses[row.word] && (
            <small className="gloss block">{data.glosses[row.word]}</small>
          )}
        </span>
        <span className="word-bars">
          {sides.map(({ index, owner, share }) => (
            <span key={index}>
              <span className="sr-only">{owner}</span>
              <span className="m-bar">
                <i style={{ width: share + "%" }} />
              </span>
              {share > 0 && share < 1 ? "<1" : Math.round(share)}%
            </span>
          ))}
        </span>
        <ChevronDown size={16} />
      </summary>
      {open &&
        sides.map(({ index, owner, songs, covered }) => {
          const keys = new Set(songs);
          const tracks = people[index].tracks.filter((t) => keys.has(t.id));
          return (
            <div key={index} className="word-songs">
              <b>
                {owner} · {songs.length} из {covered}
              </b>
              {tracks.length > 0 && (
                <>
                  <PlayAll tracks={tracks} />
                  <Songs tracks={tracks} />
                </>
              )}
            </div>
          );
        })}
    </details>
  );
}

function WordComparison({ ids, data }: { ids: number[]; data: WordData }) {
  const { playlists } = useLibrary();
  const lists = ids.map((i) => playlists[i]);
  const words = new Set(
    lists.flatMap((p) => data.profiles[p.id].top!.map((t) => t.word)),
  );
  const difference = (row: WordData["matrix"][number]) => {
    const [left, right] = lists.map(
      (p) => (row.songs[p.id]?.length ?? 0) / data.profiles[p.id].covered,
    );
    return Math.abs(left - right);
  };
  const rows = data.matrix
    .filter((row) => words.has(row.word))
    .sort((a, b) => difference(b) - difference(a));
  return (
    <section>
      <h2>Как часто встречаются слова в песнях</h2>
      <p className="m-caption">
        Берём слова из топ-10 обоих плейлистов. Полоски показывают долю песен с
        этим словом среди песен с текстом. Сначала — самые большие различия.
        Нажмите на слово, чтобы увидеть песни.
      </p>
      <div className="word-key">
        {lists.map((p) => (
          <div key={p.id}>
            {p.owner} ·{" "}
            {noun(data.profiles[p.id].covered, "песня", "песни", "песен")} с
            текстом
          </div>
        ))}
      </div>
      <div className="artist-stats word-comparison">
        {rows.map((row) => (
          <ComparedWord key={row.word} row={row} ids={ids} data={data} />
        ))}
      </div>
    </section>
  );
}

export function Words({ a, others }: { a: number; others: number[] }) {
  const { playlists: p } = useLibrary();
  const query = useWords();
  const { data } = query;
  if (!data) return <TasteStatus query={query} />;
  const ids = [a, ...others];
  const seen = new Map<string, number>();
  for (const i of ids)
    for (const { word } of data.profiles[p[i].id]?.top ?? [])
      seen.set(word, (seen.get(word) ?? 0) + 1);
  const shared = new Set([...seen].flatMap(([w, n]) => (n > 1 ? [w] : [])));
  const pair =
    others.length === 1 && ids.every((i) => data.profiles[p[i].id]?.top);
  return (
    <div className="taste">
      {(pair || (!others.length && data.profiles[p[a].id]?.top)) && (
        <WordCloud key={ids.join(",")} ids={ids} data={data} />
      )}
      {pair ? (
        <WordComparison ids={ids} data={data} />
      ) : (
        <>
          {!others.length && <h2>Топ-{topSize} слов</h2>}
          <div className={others.length ? "word-columns" : ""}>
            {ids.map((i) => (
              <Top
                key={i}
                index={i}
                data={data}
                shared={shared}
                title={others.length > 0}
              />
            ))}
          </div>
        </>
      )}
      {others.length ? (
        <Link className="match-summary" href={path(p[a].slug)}>
          Сравнить со всеми <ArrowRight size={15} />
        </Link>
      ) : (
        <Ranking a={a} data={data} />
      )}
      <WordNote />
    </div>
  );
}

function WordNote() {
  return (
    <details className="score-note">
      <summary>
        <Info size={15} />
        Как считаем слова
      </summary>
      <p>
        Одинаковые строки внутри песни считаем один раз, поэтому повторы припева
        не влияют на результат. Слово засчитываем один раз на строку, а затем
        складываем все песни плейлиста. Разные версии одной песни считаем как
        одну.
      </p>
      <p>
        Формы слова объединяем: «ночь» и «ночи», love и loving. Пропускаем
        предлоги, местоимения, междометия и самые общие глаголы вроде «быть» и
        get. Объединение приблизительное и иногда ошибается.
      </p>
      <p>
        В японском учитываем слова с иероглифами и катаканой, в корейском
        отбрасываем частицы, в китайском — местоимения и служебные слова.
        Переводы не объединяем: love и 愛 — разные слова. Тексты берём из{" "}
        <a className="accent" href="https://lrclib.net/">
          LRCLIB
        </a>{" "}
        и сохраняем в базе только слова и их частоту.
      </p>
    </details>
  );
}
