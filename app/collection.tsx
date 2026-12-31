"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useMemo,
} from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueries,
} from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Library,
  ChevronRight,
  AudioLines,
  Blend,
  CircleCheck,
  UserRound,
} from "lucide-react";
import type { Meta, Track, CollectionData, Playlist } from "../lib/music";
import { compare } from "../lib/compare";
import { api } from "../lib/api";
import { useQueue, Player } from "./player";
import {
  TelegramLogin,
  Help,
  ActivityProvider,
  useProfiles,
  usePlaylistProgress,
  useActivity,
} from "./activity";
import {
  Appearance,
  BrandIcon,
  Art,
  Owner,
  Theme,
  trackCount,
  usePreference,
} from "./ui";

type Library = CollectionData & {
  queue: ReturnType<typeof useQueue>;
  meta: (t: Track) => Meta;
  index: number;
  home: boolean;
  matches: ReturnType<typeof compare>;
};
const Context = createContext<Library | null>(null);
export function useLibrary() {
  return useContext(Context)!;
}
export default function App({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <ActivityProvider>
        <Appearance>
          <Shell>{children}</Shell>
        </Appearance>
      </ActivityProvider>
    </QueryClientProvider>
  );
}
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
export function PlaylistItem({
  list,
  tracks,
  active = false,
}: {
  list: Playlist;
  tracks: Track[];
  active?: boolean;
}) {
  const { trackIds } = useLibrary();
  const { full } = usePlaylistProgress(tracks.map((t) => trackIds[t.id]));
  return (
    <div className={"playlist-item" + (active ? " active" : "")}>
      <Art src={list.cover} />
      <div className="min-w-0 flex-1">
        <Link
          className="playlist-link"
          aria-current={active ? "page" : undefined}
          href={"/playlists/" + list.slug}
        >
          <span className="truncate">{list.title}</span>
          {full && (
            <span className="playlist-done" title="Все треки прослушаны">
              <CircleCheck size={15} aria-hidden="true" />
              Готово
            </span>
          )}
        </Link>
        <div className="sub">
          <Owner list={list} />
          <span> · {trackCount(tracks.length)}</span>
        </div>
      </div>
      {active ? (
        <AudioLines className="accent" size={18} />
      ) : (
        <ChevronRight className="mobile" size={17} />
      )}
    </div>
  );
}
function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    router = useRouter(),
    queue = useQueue();
  const {
    data: library,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["library"],
    queryFn: () => api<CollectionData>("/collection"),
    staleTime: 60000,
  });
  const profiles = useProfiles(library?.playlists);
  const { me } = useActivity();
  const data =
    library && profiles ? { ...library, playlists: profiles } : undefined;
  const home = path === "/",
    profile = path === "/profile",
    search = path === "/search",
    matching = path.startsWith("/matches");
  const matches = useMemo(() => compare(data?.people ?? []), [data?.people]);
  const [last, remember] = usePreference("lastPlaylist", "");
  const slug = matching ? "" : path.split("/")[2];
  const index =
    data?.playlists.findIndex((p) => p.slug === (home ? last : slug)) ?? -1;
  const selected = index < 0 && home ? 0 : index;
  const tracks = data?.people[selected]?.tracks ?? [];
  const playerList =
    search || matching || profile
      ? (data?.people.find((_, i) => data.playlists[i].slug === last)?.tracks ??
        data?.people[0]?.tracks ??
        [])
      : tracks;
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 801px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const catalog = useCatalog(home && !wide ? [] : tracks);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!data) return;
    if (!home && index >= 0) remember(slug);
    const key = "scroll:" + (data.playlists[selected]?.slug ?? path);
    const area = main.current;
    if (!area) return;
    try {
      area.scrollTop = Number(sessionStorage.getItem(key)) || 0;
    } catch {
      return;
    }
    const save = () => {
      if (area.clientHeight)
        sessionStorage.setItem(key, String(area.scrollTop));
    };
    area.addEventListener("scroll", save);
    return () => area.removeEventListener("scroll", save);
  }, [path, !!data, selected]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !document.querySelector(".expanded,[role=dialog],[role=menu]") &&
        !e.metaKey &&
        !e.ctrlKey &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        if (search)
          document.querySelector<HTMLInputElement>("#global")?.focus();
        else router.push("/search");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [search, router]);
  if (!data)
    return isError ? (
      <div className="empty">
        Не удалось загрузить плейлисты{" "}
        <button className="primary" onClick={() => refetch()}>
          Повторить
        </button>
      </div>
    ) : (
      <div className="skeleton" aria-label="Загрузка">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} />
        ))}
      </div>
    );
  const meta = (t: Track) => {
    const s = t.sp ? catalog[t.sp] : undefined,
      l = data.metadata[t.id];
    return { ...s, al: s?.al ?? l?.al, img: s?.img ?? l?.img };
  };
  return (
    <Context.Provider
      value={{ ...data, index: selected, queue, meta, home, matches }}
    >
      <div
        className={
          "shell " + (home ? "home " : "") + (queue.playing ? "has-track" : "")
        }
      >
        <aside>
          <div className="brand">
            <Link href="/">
              <BrandIcon />
              Фонотека
            </Link>
            <Help />
            <Theme />
          </div>
          <Link
            className={"find desktop" + (search ? " active" : "")}
            href="/search"
          >
            <Search size={19} />
            Поиск<kbd>/</kbd>
          </Link>
          <Link
            href="/matches"
            className={"find desktop match-link" + (matching ? " active" : "")}
          >
            <Blend size={19} />
            Совпадения
          </Link>
          <TelegramLogin />
          <h2>
            Плейлисты <span>{data.playlists.length}</span>
          </h2>
          <nav aria-label="Плейлисты">
            {data.playlists.map((p, i) => (
              <PlaylistItem
                list={p}
                tracks={data.people[i].tracks}
                key={p.slug}
                active={selected === i && (!home || wide)}
              />
            ))}
          </nav>
        </aside>
        <main ref={main} key={path}>
          {children}
        </main>
        <Player
          wide={wide}
          trackIds={data.trackIds}
          queue={queue}
          first={playerList[0]}
          list={playerList}
          meta={meta}
        />
        <nav className="bottom mobile" aria-label="Навигация">
          <Link
            className={!search && !matching && !profile ? "accent" : ""}
            href="/"
          >
            <Library />
            Плейлисты
          </Link>
          <Link href="/search" className={search ? "accent" : ""}>
            <Search />
            Поиск
          </Link>
          <Link href="/matches" className={matching ? "accent" : ""}>
            <Blend />
            Совпадения
          </Link>
          {me && (
            <Link href="/profile" className={profile ? "accent" : ""}>
              <UserRound />
              Профиль
            </Link>
          )}
        </nav>
      </div>
    </Context.Provider>
  );
}
