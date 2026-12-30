"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Eye, EyeOff, Info } from "lucide-react";
import { api } from "../lib/api";
import {
  averageTaste,
  dimensions,
  weights,
  scale,
  type Features,
  type Profile,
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
const radius = 118;
// Spread the first few colours apart from each other and the purple/teal pair.
const extraHues = [30, 245, 85, 345, 135, 305, 55, 210, 5, 110, 265];
type Series = {
  i: number | "average";
  owner: string;
  color: string;
  summary: Pick<NonNullable<Profile["summary"]>, "values" | "diversity">;
};

function Radar({ series }: { series: Series[] }) {
  const clipId = useId();
  function point(i: number, r: number) {
    const angle = (2 * Math.PI * i) / dimensions.length;
    return [Math.sin(angle) * r, -Math.cos(angle) * r];
  }
  function polygon(values?: Features, size = radius) {
    return dimensions
      .map((k, i) =>
        point(i, values ? scale(k, values[k]) * size : size).join(","),
      )
      .join(" ");
  }
  const shapes = series.map((s) => polygon(s.summary.values));
  const pair = series.length === 2;
  return (
    <svg className="taste-radar" viewBox="-180 -155 360 300" aria-hidden="true">
      {[1, 0.75, 0.5, 0.25].map((r) => (
        <polygon
          key={r}
          points={polygon(undefined, r * radius)}
          stroke="var(--line)"
          fill="none"
        />
      ))}
      {dimensions.map((k, i) => {
        const [x, y] = point(i, radius),
          [tx, ty] = labelPositions[k];
        return (
          <g key={k}>
            <line x1={0} y1={0} x2={x} y2={y} stroke="var(--line)" />
            <text x={tx} y={ty} textAnchor="middle">
              {labels[k]}
            </text>
          </g>
        );
      })}
      {pair && (
        <>
          <clipPath id={clipId}>
            <polygon points={shapes[0]} />
          </clipPath>
          <polygon
            points={shapes[1]}
            clipPath={"url(#" + clipId + ")"}
            fill="var(--accent)"
            fillOpacity=".25"
          />
        </>
      )}
      {series.map(({ i: id, summary, color }, j) => (
        <g key={id} style={{ color }} fill="currentColor">
          <polygon
            points={shapes[j]}
            fillOpacity={series.length > 2 ? 0.05 : 0.15}
            stroke="currentColor"
            strokeWidth={series.length > 2 ? 2 : 2.8}
            strokeLinejoin="round"
            strokeDasharray={j === 1 ? "6 4" : undefined}
          />
          {series.length <= 2 &&
            dimensions.map((k, i) => {
              const [x, y] = point(i, scale(k, summary.values[k]) * radius);
              return j === 0 ? (
                <circle key={k} cx={x} cy={y} r={3.6} />
              ) : (
                <circle
                  key={k}
                  cx={x}
                  cy={y}
                  r={4.6}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                />
              );
            })}
        </g>
      ))}
    </svg>
  );
}

function Measures({ series }: { series: Series[] }) {
  const group = series.length > 2;
  return (
    <div className={"taste-measures" + (group ? " taste-table" : "")}>
      {group && (
        <div>
          <span />
          {series.map((s) => (
            <b
              key={s.i}
              title={s.owner}
              className="truncate"
              style={{ color: s.color }}
            >
              {s.owner}
            </b>
          ))}
        </div>
      )}
      {dimensions.map((k) => (
        <div key={k}>
          <span>{labels[k]}</span>
          {!group && (
            <div className="taste-bars">
              {series.map(({ i, summary, color }) => (
                <span key={i} className="m-bar" style={{ color }}>
                  <i
                    style={{ width: scale(k, summary.values[k]) * 100 + "%" }}
                  />
                </span>
              ))}
            </div>
          )}
          {series.map(({ i, summary, color, owner }) => (
            <b key={i} style={{ color }}>
              <span className="sr-only">{owner} </span>
              {format(k, summary.values[k])}
            </b>
          ))}
        </div>
      ))}
      <div className="taste-spread">
        <span>Разнообразие</span>
        {!group && <span className="flex-1" />}
        {series.map(({ i, summary, color, owner }) => (
          <b key={i} style={{ color }}>
            <span className="sr-only">{owner} </span>
            {percent(summary.diversity)}
          </b>
        ))}
      </div>
    </div>
  );
}

function Breakdown({ ids, data }: { ids: number[]; data: TasteData }) {
  const { playlists: p } = useLibrary();
  const [hidden, setHidden] = useState<Series["i"][]>([]);
  const average = ids.length === 1 ? averageTaste(data, p[ids[0]].id) : null;
  const items: (Omit<Series, "summary"> & {
    summary: Series["summary"] | null;
    detail: string;
  })[] = ids.map((i, j) => {
    const profile = data.profiles[p[i].id];
    return {
      i,
      owner: p[i].owner,
      summary: profile?.summary ?? null,
      detail: profile
        ? profile.covered +
          " из " +
          noun(profile.total, "композиции", "композиций", "композиций")
        : "Нет данных",
      color:
        j === 0
          ? "var(--accent)"
          : j === 1
            ? "var(--taste-second)"
            : `oklch(var(--taste-lightness) 0.16 ${extraHues[(j - 2) % extraHues.length]})`,
    };
  });
  if (average)
    items.push({
      i: "average",
      owner: "Среднее по остальным",
      detail: noun(average.count, "плейлист", "плейлиста", "плейлистов"),
      summary: average,
      color: "var(--taste-second)",
    });
  const series = items.flatMap(({ i, owner, summary, color }) =>
    summary && !hidden.includes(i) ? [{ i, owner, color, summary }] : [],
  );
  const missing = items.some((item) => !item.summary);
  return (
    <>
      <div className="taste-key">
        {items.map(({ i, summary, owner, color, detail }) => {
          const visible = !hidden.includes(i);
          const index = series.findIndex((s) => s.i === i);
          const line = index === 1 ? "dashed" : "solid";
          const label = (
            <>
              <b>{owner}</b>
              <span>{detail}</span>
            </>
          );
          return (
            <div key={i} style={{ color }}>
              {items.length > 1 && summary && (
                <button
                  aria-label={"На графике · " + owner}
                  aria-pressed={visible}
                  disabled={visible && series.length === 1}
                  onClick={() =>
                    setHidden(
                      visible ? [...hidden, i] : hidden.filter((n) => n !== i),
                    )
                  }
                >
                  {visible ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              )}
              {i === "average" ? (
                <div data-line={line}>{label}</div>
              ) : (
                <Link
                  href={"/matches/" + p[i].slug + "?view=taste"}
                  data-line={line}
                >
                  {label}
                </Link>
              )}
            </div>
          );
        })}
      </div>
      {ids.length === 1 && !missing && !average && (
        <p className="m-caption">
          У остальных плейлистов пока недостаточно данных для сравнения.
        </p>
      )}
      {missing && (
        <p className="m-caption">
          Недостаточно данных для сравнения. Нужны хотя бы пять композиций с
          характеристиками и не меньше половины плейлиста.
        </p>
      )}
      {series.length > 0 && (
        <div className="taste-breakdown">
          <Radar series={series} />
          <Measures series={series} />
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
            {labels.energy} {format("energy", current.y)} · {labels.valence}{" "}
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
  const scores = rows.flatMap(({ score }) =>
    score === undefined ? [] : [score],
  );
  return (
    <section>
      <h2>Совместимость вкусов</h2>
      {!others.length && scores.length > 0 && (
        <p className="m-caption">
          Средняя совместимость с остальными —{" "}
          <b>
            {percent(
              scores.reduce((sum, score) => sum + score, 0) / scores.length,
            )}
          </b>
        </p>
      )}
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
