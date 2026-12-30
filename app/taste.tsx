"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Info } from "lucide-react";
import { api } from "../lib/api";
import {
  dimensions,
  weights,
  scale,
  type Features,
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

export function TasteStatus({ query }: { query: ReturnType<typeof useTaste> }) {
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
  energy: "Энергия",
  valence: "Позитивность",
  danceability: "Танцевальность",
  acousticness: "Акустика",
  tempo: "Темп",
  instrumentalness: "Без вокала",
  speechiness: "Речь",
};
const format = (k: Dimension, value: number) =>
  k === "tempo" ? Math.round(value) + " BPM" : percent(Math.round(100 * value));
function Radar({ series }: { series: Features[] }) {
  function point(i: number, r: number) {
    const angle = (2 * Math.PI * i) / dimensions.length;
    return [Math.sin(angle) * r, -Math.cos(angle) * r];
  }
  function polygon(values?: Features, radius = 96) {
    return dimensions
      .map((k, i) =>
        point(i, values ? scale(k, values[k]) * radius : radius).join(","),
      )
      .join(" ");
  }
  return (
    <svg className="taste-radar" viewBox="-178 -126 356 246" aria-hidden="true">
      {[1, 0.75, 0.5, 0.25].map((r) => (
        <polygon
          key={r}
          points={polygon(undefined, r * 96)}
          stroke="var(--line)"
          fill="none"
        />
      ))}
      {dimensions.map((k, i) => {
        const [x, y] = point(i, 96),
          [tx, ty] = point(i, 110);
        return (
          <g key={k}>
            <line x1={0} y1={0} x2={x} y2={y} stroke="var(--line)" />
            <text
              x={tx}
              y={ty + 4}
              textAnchor={tx > 40 ? "start" : tx < -40 ? "end" : "middle"}
            >
              {k === "danceability" ? "Танцы" : labels[k]}
            </text>
          </g>
        );
      })}
      {series.map((values, j) => (
        <g key={j} className={"tone-" + j} fill="currentColor">
          <polygon
            points={polygon(values)}
            fillOpacity=".16"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeDasharray={j ? "5 3" : undefined}
          />
          {dimensions.map((k, i) => {
            const [x, y] = point(i, scale(k, values[k]) * 96);
            return <circle key={k} cx={x} cy={y} r={3.6} />;
          })}
        </g>
      ))}
    </svg>
  );
}
function Breakdown({ ids, data }: { ids: number[]; data: TasteData }) {
  const { playlists: p } = useLibrary();
  const profiles = ids.map((i) => data.profiles[p[i].id]);
  const summaries = profiles.flatMap((x) => (x?.summary ? [x.summary] : []));
  return (
    <>
      <div className="taste-key">
        {ids.map((i, j) => (
          <Link
            className={"tone-" + j}
            key={i}
            href={"/matches/" + p[i].slug + "?view=taste"}
          >
            <b>{p[i].owner}</b>
            <span>
              {profiles[j]
                ? profiles[j].covered +
                  " из " +
                  noun(
                    profiles[j].total,
                    "композиции",
                    "композиций",
                    "композиций",
                  )
                : "Нет данных"}
            </span>
          </Link>
        ))}
      </div>
      {summaries.length !== ids.length ? (
        <p className="m-caption">
          Недостаточно данных для сравнения. Нужны хотя бы пять композиций с
          характеристиками и не меньше половины плейлиста.
        </p>
      ) : (
        <div className="taste-breakdown">
          <Radar series={summaries.map((s) => s.values)} />
          <div className="taste-measures">
            {dimensions.map((k) => (
              <div key={k}>
                <span>{labels[k]}</span>
                <div className="taste-bars">
                  {summaries.map(({ values }, j) => (
                    <span key={j} className={"m-bar tone-" + j}>
                      <i style={{ width: scale(k, values[k]) * 100 + "%" }} />
                    </span>
                  ))}
                </div>
                {summaries.map(({ values }, j) => (
                  <b key={j} className={"tone-" + j}>
                    <span className="sr-only">{p[ids[j]].owner} </span>
                    {format(k, values[k])}
                  </b>
                ))}
              </div>
            ))}
            <div className="taste-spread">
              <span>Разнообразие</span>
              <span className="flex-1" />
              {summaries.map((s, j) => (
                <b key={j} className={"tone-" + j}>
                  <span className="sr-only">{p[ids[j]].owner} </span>
                  {percent(s.diversity)}
                </b>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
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
            Энергия {format("energy", current.y)} · Позитивность{" "}
            {format("valence", current.x)}
          </small>
        </div>
        <ArrowRight size={17} />
      </Link>
    </div>
  );
}

function Ranking({
  data,
  a,
  others,
}: {
  data: TasteData;
  a: number;
  others: number[];
}) {
  const { playlists: p, matches } = useLibrary();
  const [view, set] = useState<"list" | "map">("list");
  const ids = others.length
    ? others
    : p.map((_, i) => i).filter((i) => i !== a);
  const rows = ids
    .map((i) => ({ i, score: data.pairs[p[a].id]?.[p[i].id]?.score }))
    .sort((x, y) => (y.score ?? -1) - (x.score ?? -1));
  return (
    <section>
      <h2>Совместимость вкусов</h2>
      <Tabs
        label="Вид сравнения"
        options={{ list: "Рейтинг", map: "Карта настроения" }}
        value={view}
        select={set}
      />
      {view === "map" ? (
        <TasteMap data={data} ids={[a, ...ids]} />
      ) : (
        <div className="taste-ranking">
          {rows.map(({ i, score }) => {
            const { artists, songs } = matches.matrix[a][i];
            return (
              <Link
                className="m-rank"
                key={i}
                href={"/matches/" + p[a].slug + "/" + p[i].slug + "?view=taste"}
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
          <h2>Музыкальный профиль</h2>
          <Breakdown ids={[a]} data={data} />
          <Highlights a={a} data={data} />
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
        На графике показаны средние значения и медианный темп в ударах в минуту
        (шкала от 50 до 210). Разнообразие показывает, насколько треки
        отличаются от профиля. Типичный трек ближе всего к нему.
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
