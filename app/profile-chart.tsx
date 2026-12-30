"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLibrary } from "./collection";
import { noun, percent } from "./shared";

type Axis<K extends string> = {
  dimensions: K[];
  labels: Record<K, string>;
  shortLabels?: Record<K, string>;
  labelPositions: Record<K, [number, number]>;
  scale: (key: K, value: number) => number;
  format: (key: K, value: number) => string;
};
type Summary<K extends string> = {
  values: Record<K, number>;
  diversity?: number;
};
type ChartProps<K extends string> = { series: Series<K>[]; axis: Axis<K> };

const radius = 118;
// Spread the first few colours apart from each other and the purple/teal pair.
const extraHues = [30, 245, 85, 345, 135, 305, 55, 210, 5, 110, 265];
type Series<K extends string> = {
  i: number | "average";
  owner: string;
  color: string;
  summary: Summary<K>;
};

function Radar<K extends string>({
  series,
  axis: { dimensions, scale, labelPositions, labels, shortLabels },
}: ChartProps<K>) {
  const clipId = useId();
  function point(i: number, r: number) {
    const angle = (2 * Math.PI * i) / dimensions.length;
    return [Math.sin(angle) * r, -Math.cos(angle) * r];
  }
  function polygon(values?: Record<K, number>, size = radius) {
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
              {shortLabels?.[k] ?? labels[k]}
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

function Measures<K extends string>({
  series,
  axis: { dimensions, labels, format, scale },
}: ChartProps<K>) {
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
      {series[0].summary.diversity !== undefined && (
        <div className="taste-spread">
          <span>Разнообразие</span>
          {!group && <span className="flex-1" />}
          {series.map(({ i, summary, color, owner }) => (
            <b key={i} style={{ color }}>
              <span className="sr-only">{owner} </span>
              {percent(summary.diversity!)}
            </b>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileChart<K extends string>({
  ids,
  profiles,
  average,
  axis,
  view,
}: {
  ids: number[];
  profiles: Record<
    string,
    { covered: number; total: number; summary: Summary<K> | null }
  >;
  average: (Summary<K> & { count: number }) | null;
  axis: Axis<K>;
  view: "taste" | "genres";
}) {
  const { playlists: p } = useLibrary();
  const [hidden, setHidden] = useState<Series<K>["i"][]>([]);
  const items: (Omit<Series<K>, "summary"> & {
    summary: Series<K>["summary"] | null;
    detail: string;
  })[] = ids.map((i, j) => {
    const profile = profiles[p[i].id];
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
  // A changed selection can remove the last visible line.
  const showAll = items.every(
    (item) => !item.summary || hidden.includes(item.i),
  );
  const series = items.flatMap(({ i, owner, summary, color }) =>
    summary && (showAll || !hidden.includes(i))
      ? [{ i, owner, color, summary }]
      : [],
  );
  const missing = items.some((item) => !item.summary);
  return (
    <>
      <div className="taste-key">
        {items.map(({ i, summary, owner, color, detail }) => {
          const visible = showAll || !hidden.includes(i);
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
                      visible
                        ? [...(showAll ? [] : hidden), i]
                        : hidden.filter((n) => n !== i),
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
                  href={"/matches/" + p[i].slug + "?view=" + view}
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
          Недостаточно данных для сравнения. Нужны хотя бы пять композиций с{" "}
          {view === "genres" ? "жанрами" : "характеристиками"} и не меньше
          половины плейлиста.
        </p>
      )}
      {series.length > 0 && (
        <div className="taste-breakdown">
          <Radar series={series} axis={axis} />
          <Measures series={series} axis={axis} />
        </div>
      )}
    </>
  );
}
