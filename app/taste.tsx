"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Info } from "lucide-react";
import { ProfileChart } from "./profile-chart";
import type { GenreData } from "../lib/genres";
import { api } from "../lib/api";
import {
  averageTaste,
  dimensions,
  weights,
  scale,
  type TasteData,
  type Dimension,
} from "../lib/taste";
import { useLibrary } from "./collection";
import { Art } from "./ui";
import { percent, artistsLabel, noun } from "./shared";
import { Song, Songs, PlayAll, Tabs, PairCovers } from "./match-lists";

export function useTaste(enabled = true) {
  return useQuery({
    queryKey: ["taste"],
    queryFn: () => api<TasteData>("/taste"),
    staleTime: 60000,
    retry: false,
    enabled,
  });
}

export function TasteStatus({
  query,
}: {
  query: { isError: boolean; refetch: () => void };
}) {
  if (query.isError)
    return (
      <p className="m-caption" role="alert">
        Не удалось загрузить профили.{" "}
        <button className="accent inline-flex" onClick={() => query.refetch()}>
          Повторить
        </button>
      </p>
    );
  return (
    <p role="status" className="m-caption">
      Загружаем профили…
    </p>
  );
}

const labels: Record<Dimension, string> = {
  energy: "Энергичность",
  valence: "Настроение",
  danceability: "Ритмичность",
  acousticness: "Акустика",
  tempo: "Темп",
  instrumentalness: "Без вокала",
  speechiness: "Речь",
};
function format(k: Dimension, value: number) {
  // Averaging many tracks can put a half point just below its rounding boundary.
  const units = k === "tempo" ? value : 100 * value;
  const rounded = Math.round(Number(units.toFixed(10)));
  return k === "tempo" ? rounded + " BPM" : percent(rounded);
}
// Anchor long labels inside the viewBox, outside the outermost grid line.
const labelPositions: Record<Dimension, [number, number]> = {
  energy: [0, -134],
  valence: [111, -89],
  danceability: [128, 75],
  acousticness: [62, 131],
  tempo: [-62, 131],
  instrumentalness: [-128, 75],
  speechiness: [-111, -89],
};
function Breakdown({ ids, data }: { ids: number[]; data: TasteData }) {
  const { playlists: p } = useLibrary();
  const average = ids.length === 1 ? averageTaste(data, p[ids[0]].id) : null;
  return (
    <ProfileChart
      ids={ids}
      view="taste"
      profiles={data.profiles}
      average={average}
      axis={{ dimensions, labels, labelPositions, scale, format }}
    />
  );
}

function Highlights({ a, data }: { a: number; data: TasteData }) {
  const { people, playlists: p } = useLibrary();
  const summary = data.profiles[p[a].id]?.summary;
  if (!summary) return null;
  return (
    <div className="taste-highlights">
      {[summary.typical, summary.unusual].map((id, j) => {
        const track = people[a].tracks.find((t) => t.id === id);
        return (
          track && (
            <div key={j}>
              <small>{j ? "Самый необычный трек" : "Типичный трек"}</small>
              <Song track={track} list={[track]} tile />
            </div>
          )
        );
      })}
    </div>
  );
}

function Extremes({ data }: { data: TasteData }) {
  const { playlists: p, matches } = useLibrary();
  const sorted = matches.pairs
    .flatMap(({ a, b }) => {
      const pair = data.pairs[p[a].id]?.[p[b].id];
      return pair ? [{ a, b, score: pair.score }] : [];
    })
    .sort((x, y) => y.score - x.score);
  if (sorted.length < 2 || sorted[0].score === sorted.at(-1)?.score)
    return null;
  return (
    <section>
      <h2>По всей коллекции</h2>
      <div className="taste-extremes">
        {[sorted[0], sorted.at(-1)!].map(({ a, b, score }, j) => (
          <Link
            className="inspect"
            key={j}
            href={"/matches/" + p[a].slug + "/" + p[b].slug + "?view=taste"}
          >
            <PairCovers a={a} b={b} />
            <div className="min-w-0">
              <small>
                {j ? "Меньше всего сходства" : "Больше всего сходства"}
              </small>
              <b className="block truncate">
                {p[a].owner} × {p[b].owner}
              </b>
            </div>
            <strong>{percent(score)}</strong>
          </Link>
        ))}
      </div>
    </section>
  );
}
function TasteMap({ data, ids }: { data: TasteData; ids: number[] }) {
  const { playlists: p } = useLibrary();
  const [selected, setSelected] = useState(ids[0]);
  const points = ids.flatMap((i) => {
    const values = data.profiles[p[i].id]?.summary?.values;
    return values ? [{ i, x: values.valence, y: values.energy }] : [];
  });
  const current = points.find((pt) => pt.i === selected) ?? points[0];
  if (!current) return null;
  const bounds = (key: "x" | "y") => {
    const values = points.map((pt) => pt[key]);
    const min = Math.min(...values),
      range = Math.max(...values) - min;
    return (v: number) => (range ? (100 * (v - min)) / range : 50);
  };
  const x = bounds("x"),
    y = bounds("y");
  return (
    <div className="taste-map">
      <p className="m-caption">
        Выше — энергичнее, правее — позитивнее. Выберите точку, чтобы увидеть
        плейлист.
      </p>
      <div className="taste-plot">
        {points.map((pt) => (
          <button
            key={pt.i}
            aria-label={p[pt.i].owner}
            title={p[pt.i].owner}
            aria-pressed={current.i === pt.i}
            onClick={() => setSelected(pt.i)}
            style={{ left: x(pt.x) + "%", bottom: y(pt.y) + "%" }}
          >
            {p[pt.i].owner.slice(0, 2)}
          </button>
        ))}
      </div>
      <Link
        className="inspect"
        href={
          "/matches/" +
          p[ids[0]].slug +
          (current.i === ids[0] ? "" : "/" + p[current.i].slug) +
          "?view=taste"
        }
      >
        <Art src={p[current.i].avatar ?? p[current.i].cover} />
        <div className="min-w-0 flex-1">
          <b className="block truncate">
            {p[current.i].owner} · {p[current.i].title}
          </b>
          <small>
            {labels.energy} {format("energy", current.y)} · {labels.valence}{" "}
            {format("valence", current.x)}
          </small>
        </div>
        <ArrowRight size={17} />
      </Link>
    </div>
  );
}

export function Ranking({
  data,
  genre,
  a,
  others,
}: {
  a: number;
  others: number[];
} & ({ genre: true; data: GenreData } | { genre?: false; data: TasteData })) {
  const { playlists: p, matches } = useLibrary();
  const [view, set] = useState<"list" | "map">("list");
  const ids = others.length
    ? others
    : p.map((_, i) => i).filter((i) => i !== a);
  const rows = ids
    .map((i) => ({ i, score: data.pairs[p[a].id]?.[p[i].id]?.score }))
    .sort((x, y) => (y.score ?? -1) - (x.score ?? -1));
  const scores = rows.flatMap(({ score }) =>
    score === undefined ? [] : [score],
  );
  return (
    <section>
      <h2>{genre ? "Совпадение жанров" : "Совместимость вкусов"}</h2>
      {!others.length && scores.length > 0 && (
        <p className="m-caption">
          {genre
            ? "Среднее совпадение жанров"
            : "Средняя совместимость с остальными"}{" "}
          —{" "}
          <b>
            {percent(
              scores.reduce((sum, score) => sum + score, 0) / scores.length,
            )}
          </b>
        </p>
      )}
      {!genre && (
        <Tabs
          label="Вид сравнения"
          options={{ list: "Рейтинг", map: "Карта настроения" }}
          value={view}
          select={set}
        />
      )}
      {!genre && view === "map" ? (
        <TasteMap data={data} ids={[a, ...ids]} />
      ) : (
        <div className="taste-ranking">
          {rows.map(({ i, score }) => {
            const { artists, songs } = matches.matrix[a][i];
            return (
              <Link
                className="m-rank"
                key={i}
                href={
                  "/matches/" +
                  p[a].slug +
                  "/" +
                  p[i].slug +
                  (genre ? "?view=genres" : "?view=taste")
                }
              >
                <Art src={p[i].avatar ?? p[i].cover} />
                <div className="min-w-0 flex-1">
                  <b className="truncate">
                    {p[i].owner} · {p[i].title}
                  </b>
                  <small>
                    {noun(songs, "общий трек", "общих трека", "общих треков")} ·{" "}
                    {artistsLabel(artists)}
                  </small>
                  <span className="m-bar">
                    <i style={{ width: (score ?? 0) + "%" }} />
                  </span>
                </div>
                <strong>{score === undefined ? "—" : percent(score)}</strong>
                <ArrowRight size={16} />
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function TastePair({ a, b, data }: { a: number; b: number; data: TasteData }) {
  const { playlists: p, people, matches } = useLibrary();
  const pair = data.pairs[p[a].id]?.[p[b].id];
  const { artists, songs } = matches.matrix[a][b];
  const picks =
    pair?.picks.flatMap((id) => people[b].tracks.filter((t) => t.id === id)) ??
    [];
  return (
    <>
      {pair && (
        <div className="taste-score">
          <PairCovers a={a} b={b} />
          <div>
            <b>Совместимость вкусов</b>
            <small>
              {noun(songs, "общий трек", "общих трека", "общих треков")} ·{" "}
              {artistsLabel(artists)}
            </small>
          </div>
          <strong>{percent(pair.score)}</strong>
        </div>
      )}
      <Breakdown ids={[a, b]} data={data} />
      <Link
        className="match-summary"
        href={"/matches/" + p[a].slug + "?view=taste"}
      >
        Все плейлисты в рейтинге <ArrowRight size={15} />
      </Link>
      {pair && (
        <section>
          <h2>Что послушать</h2>
          <p className="m-caption">
            Из «{p[b].title}» — треки, близкие по звучанию к профилю «
            {p[a].title}», которых там ещё нет.
          </p>
          <PlayAll tracks={picks} />
          <Songs tracks={picks} empty="Новых треков с характеристиками нет" />
        </section>
      )}
    </>
  );
}

export function Taste({ a, others }: { a: number; others: number[] }) {
  const query = useTaste();
  const { data } = query;
  if (!data) return <TasteStatus query={query} />;
  return (
    <div className="taste">
      {others.length === 1 ? (
        <TastePair a={a} b={others[0]} data={data} />
      ) : (
        <>
          <h2>
            {others.length ? "Сравнение профилей" : "Музыкальный профиль"}
          </h2>
          <Breakdown ids={[a, ...others]} data={data} />
          {!others.length && <Highlights a={a} data={data} />}
          <Ranking data={data} a={a} others={others} />
          {!others.length && <Extremes data={data} />}
        </>
      )}
      <TasteNote />
    </div>
  );
}

export function TasteNote() {
  return (
    <details className="score-note">
      <summary>
        <Info size={15} />
        Как считаем совместимость
      </summary>
      <p>
        Сравниваем звучание плейлистов. Общие песни и исполнители не влияют на
        оценку. Каждая композиция учитывается один раз. Записи без данных или с
        неоднозначными характеристиками пропускаем.
      </p>
      <p>
        Для каждого признака считаем, как распределены треки по шкале. Чем
        больше совпадают распределения, тем выше процент. Веса признаков —{" "}
        {dimensions
          .map((k) => labels[k].toLowerCase() + " " + percent(weights[k]))
          .join(", ")}
        .
      </p>
      <p>
        Если выбраны «Все плейлисты», сравниваем основной плейлист со средним
        профилем остальных. Каждый плейлист с данными имеет одинаковый вес. Для
        темпа берём среднее медианных значений. Средняя совместимость — это
        среднее оценок всех пар с основным плейлистом.
      </p>
      <p>
        Энергичность отражает интенсивность звучания, настроение — насколько
        радостно звучит музыка, а ритмичность — насколько легко двигаться в
        такт.
      </p>
      <p>
        На графике показаны средние значения и медианный темп в ударах в минуту
        (шкала от 50 до 210). При сравнении двух профилей общая область выделена
        цветом. Процент совместимости зависит от распределения характеристик по
        трекам. Разнообразие показывает, насколько треки отличаются от профиля.
        Типичный трек ближе всего к нему.
      </p>
      <p>
        Характеристики треков —{" "}
        <a className="accent" href="https://reccobeats.com/">
          ReccoBeats
        </a>
        .
      </p>
    </details>
  );
}
