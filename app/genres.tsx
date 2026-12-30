"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Info } from "lucide-react";
import { api } from "../lib/api";
import {
  averageGenres,
  genres,
  genreNames,
  type Genre,
  type GenreData,
  type GenreProfile,
} from "../lib/genres";
import { useLibrary } from "./collection";
import { PairCovers, Song } from "./match-lists";
import { percent, noun } from "./shared";
import { ProfileChart } from "./profile-chart";
import { Ranking, TasteStatus } from "./taste";

export function useGenres(enabled = true) {
  return useQuery({
    queryKey: ["genres"],
    queryFn: () => api<GenreData>("/genres"),
    enabled,
    staleTime: 60000,
    retry: false,
  });
}

const labelPositions: Record<Genre, [number, number]> = {
  rock: [0, -135],
  alternative: [80, -114],
  pop: [131, -59],
  electronic: [145, 21],
  hiphop: [109, 92],
  soul: [44, 133],
  jazz: [-44, 133],
  classical: [-114, 92],
  other: [-145, 21],
  folk: [-132, -59],
  metal: [-80, -114],
};
const shortLabels = {
  ...genreNames,
  electronic: "Электро",
  alternative: "Инди",
  jazz: "Джаз",
  soul: "R&B",
};
const sources = {
  musicbrainz: "MusicBrainz · запись",
  itunes: "iTunes · песня",
  deezer: "Deezer · альбом",
};
const confidence = { high: "высокая", medium: "средняя", low: "низкая" };

function Family({
  genre,
  profile,
  index,
}: {
  genre: Genre;
  profile: GenreProfile;
  index: number;
}) {
  const { people } = useLibrary();
  const [open, set] = useState(false);
  const [filter, select] = useState("");
  const songs = profile.songs.filter((s) =>
    s.classification.tags.some((tag) => tag.genre === genre),
  );
  if (!songs.length) return null;
  const counts = new Map<string, number>();
  const entries = open
    ? songs.map(({ classification, id }) => {
        const labels = classification.tags
          .filter((t) => t.genre === genre)
          .map((t) => t.name);
        const keys = new Set(labels.map((name) => name.toLowerCase()));
        for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
        return { id, classification, labels, keys };
      })
    : [];
  const matching = entries.filter(
    (s) => !filter || !counts.has(filter) || s.keys.has(filter),
  );
  const tracks = new Map(
    open ? people[index].tracks.map((t) => [t.id, t]) : [],
  );
  const list = matching.flatMap((s) => tracks.get(s.id) ?? []);
  return (
    <details
      className="genre-family"
      onToggle={(e) => set(e.currentTarget.open)}
    >
      <summary>
        {genreNames[genre]} ·{" "}
        {noun(songs.length, "композиция", "композиции", "композиций")}
      </summary>
      {counts.size > 1 && (
        <select
          aria-label={"Тег · " + genreNames[genre]}
          value={filter}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Все теги</option>
          {[...counts]
            .sort((a, b) => b[1] - a[1])
            .map(([key, count]) => (
              <option key={key} value={key}>
                {key} · {count}
              </option>
            ))}
        </select>
      )}
      {matching.map(({ classification: c, id, labels }) => {
        const track = tracks.get(id);
        if (!track) return null;
        return (
          <div className="m-row" key={id}>
            <Song track={track} list={list} />
            <div className="genre-tags">
              {labels.join(", ")}
              <small>
                {sources[c.source]} · уверенность {confidence[c.confidence]}
              </small>
            </div>
          </div>
        );
      })}
    </details>
  );
}

function Details({ ids, data }: { ids: number[]; data: GenreData }) {
  const { playlists: p } = useLibrary();
  const [selected, set] = useState(ids[0]);
  const index = ids.includes(selected) ? selected : ids[0];
  const profile = data.profiles[p[index].id];
  if (!ids.some((i) => data.profiles[p[i].id]?.covered)) return null;
  return (
    <section className="genre-details">
      <h2>Треки по жанрам</h2>
      {ids.length > 1 && (
        <select
          aria-label="Плейлист для разбора жанров"
          value={index}
          onChange={(e) => set(Number(e.target.value))}
        >
          {ids.map((i) => (
            <option key={i} value={i}>
              {p[i].owner} · {p[i].title}
            </option>
          ))}
        </select>
      )}
      <p className="m-caption">
        {profile?.covered
          ? "Раскройте жанр, чтобы увидеть теги и источники. Трек может встречаться в нескольких жанрах."
          : "Для этого плейлиста пока нет данных."}
      </p>
      {profile &&
        [...genres]
          .sort(
            (a, b) => (profile.shares?.[b] ?? 0) - (profile.shares?.[a] ?? 0),
          )
          .map((g) => (
            <Family key={index + g} genre={g} profile={profile} index={index} />
          ))}
    </section>
  );
}

export function Genres({ a, others }: { a: number; others: number[] }) {
  const { playlists: p } = useLibrary();
  const query = useGenres();
  const { data } = query;
  if (!data) return <TasteStatus query={query} />;
  const ids = [a, ...others];
  const b = others.length === 1 ? others[0] : undefined;
  const average = !others.length ? averageGenres(data, p[a].id) : null;
  const profiles = Object.fromEntries(
    Object.entries(data.profiles).map(([id, { covered, total, shares }]) => [
      id,
      { covered, total, summary: shares ? { values: shares } : null },
    ]),
  );
  const pair = b === undefined ? null : data.pairs[p[a].id]?.[p[b].id];
  // A shared scale stays fixed when an overlay is hidden.
  const values = ids.flatMap((i) =>
    Object.values(data.profiles[p[i].id]?.shares ?? {}),
  );
  const max = Math.max(...values, ...Object.values(average?.values ?? {}), 0.1);
  const limit = Math.min(1, Math.ceil(max * 10 - 1e-9) / 10);
  return (
    <div className="taste">
      {b !== undefined && pair ? (
        <div className="taste-score">
          <PairCovers a={a} b={b} />
          <div>
            <b>Совпадение жанров</b>
            <small>Общая доля жанров в двух плейлистах</small>
          </div>
          <strong>{percent(pair.score)}</strong>
        </div>
      ) : (
        <h2>Жанровый профиль</h2>
      )}
      <ProfileChart
        view="genres"
        ids={ids}
        profiles={profiles}
        average={average}
        axis={{
          dimensions: genres,
          labels: genreNames,
          shortLabels,
          labelPositions,
          format: (_, v) => percent(100 * v),
          scale: (_, v) => v / limit,
        }}
      />
      {values.length > 0 && (
        <p className="m-caption">
          Доли среди композиций с известными жанрами. Внешняя граница графика —{" "}
          {percent(100 * limit)}.
        </p>
      )}
      <GenreNote />
      <Details key={a} data={data} ids={ids} />
      {b === undefined ? (
        <Ranking genre data={data} a={a} others={others} />
      ) : (
        <Link
          className="match-summary"
          href={"/matches/" + p[a].slug + "?view=genres"}
        >
          Все плейлисты в рейтинге <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}

export function GenreNote() {
  return (
    <details className="score-note">
      <summary>
        <Info size={15} />
        Как считаем совпадение жанров
      </summary>
      <p>
        Каждую композицию учитываем один раз. Если у неё два разных жанра,
        каждый получает половину её веса. Неизвестные жанры пропускаем. В
        «Другие» попадают известные стили вне основных групп, например регги.
      </p>
      <p>
        Для каждого жанра берём меньшую из двух долей и складываем эти доли.
        Если рока 30% и 20%, он даёт 20 процентных пунктов совпадения. Общие
        песни для этого не обязательны.
      </p>
      <p>
        Для профиля нужны хотя бы пять композиций с жанрами и не меньше половины
        плейлиста. График «Все плейлисты» показывает средние доли остальных
        профилей с равным весом. В рейтинге усредняем оценки пар.
      </p>
      <p>
        Жанры приблизительны. Используем теги записи из{" "}
        <a className="accent" href="https://musicbrainz.org/">
          MusicBrainz
        </a>
        , жанр песни из iTunes или жанр альбома из Deezer. Уверенность отражает
        способ сопоставления. Жанр альбома может отличаться от жанра песни.
      </p>
    </details>
  );
}
