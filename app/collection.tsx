"use client";
import { useState, useMemo } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueries,
} from "@tanstack/react-query";
import { Member, Track, Meta, CollectionData } from "../lib/music";
import { compare } from "../lib/compare";
import { api } from "../lib/api";
import { Player, useQueue } from "./player";

export default function App() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Collection />
    </QueryClientProvider>
  );
}
const first = (name: string) => name.split(/\s+[-–—]\s+/)[0];
function useCatalog(tracks: Track[]) {
  const ids = [...new Set(tracks.flatMap((t) => (t.sp ? [t.sp] : [])))];
  const queries = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50).join(",");
    queries.push({
      queryKey: ["catalog", batch],
      queryFn: () => api<Record<string, Meta>>("/catalog?q=" + batch),
      staleTime: 1800000,
      retry: false,
    });
  }
  const results = useQueries({ queries });
  const byId: Record<string, Meta> = {};
  for (const r of results) Object.assign(byId, r.data);
  return byId;
}
function Collection() {
  const state = useQuery({
    queryKey: ["people"],
    queryFn: () => api<CollectionData>("/collection"),
  });
  const [name, select] = useState<string | null>(),
    [q, search] = useState(""),
    [by, sort] = useState("");
  const queue = useQueue();
  const matches = useMemo(
    () => compare(state.data?.people || []),
    [state.data],
  );
  const people = state.data?.people;
  const current =
    name === undefined ? people?.[0] : people?.find((m) => m.name === name);
  const catalog = useCatalog(
    current?.tracks ?? matches.songs.map((s) => s.track),
  );
  const meta = (t: Track) => {
    const spotify = t.sp ? catalog[t.sp] : undefined;
    const local = state.data?.metadata[t.id];
    return {
      ...spotify,
      al: spotify?.al ?? local?.al,
      img: spotify?.img ?? local?.img,
    };
  };
  if (!people)
    return (
      <aside className="box-border overflow-auto p-4 min-[701px]:sticky min-[701px]:top-0 min-[701px]:h-screen">
        <h1>Наша сотня</h1>
        {state.isError ? "Сервер недоступен" : "Загрузка…"}
      </aside>
    );

  const short = (n: string) =>
    people.filter((m) => first(m.name) === first(n)).length > 1 ? n : first(n);
  const pill = (n: string, extra = "") => (
    <span
      key={n}
      title={n}
      className="pill"
      style={{
        background:
          "hsl(" +
          Math.round((people.findIndex((m) => m.name === n) * 137.5) % 360) +
          " 28% 34%)",
      }}
    >
      {short(n)}
      {extra}
    </span>
  );
  const list = current
    ? current.tracks.filter((t) =>
        [t.n, t.a, meta(t).credits?.join(" "), meta(t).al]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
      )
    : matches.songs.map((s) => s.track);
  const val = (t: Track) =>
    by === "al" ? meta(t)?.al || "яяя" : by === "a" ? t.a : t.n;
  if (by && current) list.sort((a, b) => val(a).localeCompare(val(b), "ru"));
  const rows = (
    <ol>
      {list.map((t, i) => {
        const m = meta(t);
        return (
          <li
            key={t.id}
            className={queue.playing?.track.id === t.id ? "cur" : ""}
          >
            {m.img && t.sp && catalog[t.sp]?.img ? (
              <a
                className="flex"
                href={"https://open.spotify.com/track/" + t.sp}
                target="_blank"
                rel="noreferrer"
                title="Открыть в Spotify"
              >
                <img alt="" src={m.img} />
              </a>
            ) : m.img ? (
              <img alt="" src={m.img} />
            ) : (
              <i />
            )}
            <button title="Слушать" onClick={() => queue.start(t, list)}>
              ▶
            </button>
            <span>
              <div>{t.n}</div>
              <small>
                {[
                  m.credits?.join(", ") || t.a,
                  m.al,
                  current && t.file ? "файл" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            {!current && (
              <div className="pills">
                {[...matches.songs[i].who].map((n) => pill(n))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
  return (
    <>
      <aside className="box-border overflow-auto p-4 min-[701px]:sticky min-[701px]:top-0 min-[701px]:h-screen">
        <h1>Наша сотня</h1>
        <div className="my-2 flex flex-col gap-2" id="tabs">
          {people.map((m) => (
            <button
              key={m.name}
              title={m.name}
              className={m === current ? "on" : ""}
              onClick={() => select(m.name)}
            >
              <b>{short(m.name)}</b>
              <span>{m.tracks.length}</span>
            </button>
          ))}
          <button className={current ? "" : "on"} onClick={() => select(null)}>
            Совпадения
          </button>
        </div>
        <div className="row">
          <button id="save" onClick={() => download(people)}>
            Сохранить сборник в файл
          </button>
        </div>
      </aside>
      <main className="min-w-0 px-4 pb-10">
        <Player
          queue={queue}
          first={() => list.length && queue.start(list[0], list)}
          cover={queue.playing && meta(queue.playing.track)?.img}
        >
          <div className="row">
            <input
              id="q"
              placeholder="Поиск в списке"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select id="sort" value={by} onChange={(e) => sort(e.target.value)}>
              <option value="">По порядку добавления</option>
              <option value="n">По названию</option>
              <option value="a">По исполнителю</option>
              <option value="al">По альбому</option>
            </select>
          </div>
        </Player>
        <div id="view">
          {current ? (
            <>
              <p>{current.tracks.length} песен</p>
              {rows}
            </>
          ) : (
            <>
              <details>
                <summary>Общие песни · {list.length}</summary>
                {list.length ? (
                  rows
                ) : (
                  <p>Пока нет. Добавьте песни хотя бы двум участникам.</p>
                )}
              </details>
              <details>
                <summary>Общие исполнители · {matches.artists.length}</summary>
                {matches.artists.map(({ track, who }) => (
                  <div className="line" key={track.a}>
                    <div className="who" title={track.a}>
                      {track.a}
                    </div>
                    <div className="pills">{[...who].map((n) => pill(n))}</div>
                  </div>
                ))}
              </details>
              <details>
                <summary>Кто на кого похож · {people.length}</summary>
                <p>
                  Доля общих исполнителей у двух человек, самые близкие идут
                  первыми.
                </p>
                {people.map((m, i) => (
                  <div key={m.name} className="line">
                    <div className="who">{pill(m.name)}</div>
                    <div className="pills">
                      {matches.similar[i].map((x) =>
                        pill(x.name, " " + x.p + "%"),
                      )}
                    </div>
                  </div>
                ))}
              </details>
            </>
          )}
        </div>
      </main>
    </>
  );
}

function download(people: Member[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify(people, (k, v) => (k === "file" ? undefined : v))],
      { type: "application/json" },
    ),
  );
  a.download = "nasha-sotnya.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
