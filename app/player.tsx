import {
  useEffect,
  useRef,
  useState,
  useEffectEvent,
  type CSSProperties,
} from "react";
import { Track, query } from "../lib/music";
import { api } from "../lib/api";
import { controls } from "./icons";

type Spotify = {
  play(): void;
  resume(): void;
  togglePlay(): void;
  pause(): void;
  destroy?(): void;
  addListener(
    event: string,
    callback: (event: {
      data: { position: number; duration: number; isPaused: boolean };
    }) => void,
  ): void;
};
type SDK = {
  createController(
    node: HTMLElement,
    options: { uri: string; width: string; height: number },
    cb: (controller: Spotify) => void,
  ): void;
};
function sdk<T>(src: string, callback: string) {
  let pending: Promise<T> | undefined;
  return () =>
    (pending ??= new Promise<T>((resolve, reject) => {
      Object.assign(window, { [callback]: resolve });
      const script = document.createElement("script");
      script.src = src;
      script.onerror = () => reject(Error("Плеер не загрузился"));
      document.head.append(script);
    }));
}
const spotify = sdk<SDK>(
  "https://open.spotify.com/embed/iframe-api/v1",
  "onSpotifyIframeApiReady",
);
const youtube = sdk<void>(
  "https://www.youtube.com/iframe_api",
  "onYouTubeIframeAPIReady",
);
const unavailable = new Set<string>();
const fmt = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function reorder(queue: Track[], shuffle: boolean, current?: Track) {
  if (!shuffle) return queue;
  const list = queue.filter((t) => t !== current);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return current ? [current, ...list] : list;
}
export function useQueue() {
  const [queue, setQueue] = useState<Track[]>([]),
    [order, setOrder] = useState<Track[]>([]);
  const [playing, setPlaying] = useState<{ track: Track }>();
  const [shuffle, setShuffle] = useState(false),
    [repeat, setRepeat] = useState(false);
  const current = playing?.track;
  function start(track: Track, list: Track[]) {
    setQueue(list);
    setOrder(reorder(list, shuffle, track));
    setPlaying({ track });
  }
  function step(d: number) {
    if (current)
      setPlaying({
        track:
          order[(order.indexOf(current) + d + order.length) % order.length],
      });
  }
  return {
    playing,
    shuffle,
    repeat,
    start,
    step,
    toggleShuffle() {
      setShuffle(!shuffle);
      setOrder(reorder(queue, !shuffle, current));
    },
    toggleRepeat() {
      setRepeat(!repeat);
    },
    ended() {
      if (current && repeat) setPlaying({ track: current });
      else step(1);
    },
  };
}
type Props = {
  queue: ReturnType<typeof useQueue>;
  first: () => void;
  cover?: string;
  children: React.ReactNode;
};
export function Player({ queue, first, cover, children }: Props) {
  const { playing, shuffle, repeat } = queue,
    t = playing?.track;
  const [useSp, setUseSp] = useState(true),
    [vol, setVol] = useState(80);
  const [mode, setMode] = useState(""),
    [error, setError] = useState(""),
    [link, setLink] = useState(""),
    [color, setColor] = useState("");
  const [[pos, dur], setTime] = useState([0, 0]);
  const audio = useRef<HTMLAudioElement>(null),
    box = useRef<HTMLDivElement>(null),
    video = useRef<HTMLDivElement>(null);
  const yt = useRef<YT.Player | null>(null),
    sp = useRef<Spotify | null>(null);
  const ended = useEffectEvent(queue.ended),
    volume = useEffectEvent(() => vol),
    preferSpotify = useEffectEvent(() => useSp);
  useEffect(() => {
    if (!playing) return;
    const track = playing.track;
    const a = audio.current!,
      container = box.current!,
      screen = video.current!;
    let active = true,
      seen = false,
      started = false,
      done = false,
      deadline = Infinity;
    const finish = () => {
      if (active && !done) {
        done = true;
        ended();
      }
    };
    setError("");
    setLink("");
    setColor("");
    setMode("");
    setTime([0, 0]);
    const timer = setInterval(() => {
      if (Date.now() > deadline) finish();
      if (track.file) setTime([a.currentTime, a.duration || 0]);
      else if (yt.current?.getDuration)
        setTime([
          yt.current.getCurrentTime() || 0,
          yt.current.getDuration() || 0,
        ]);
    }, 500);
    async function playVideo() {
      try {
        const [id] = await Promise.all([
          track.yt ||
            api<{ id: string }>(
              "/yt?q=" + encodeURIComponent(query(track)),
            ).then((r) => r.id),
          youtube(),
        ]);
        if (!active) return;
        setMode("yt");
        const node = document.createElement("div");
        screen.replaceChildren(node);
        yt.current = new YT.Player(node, {
          width: "100%",
          height: "100%",
          videoId: id,
          events: {
            onReady: (e) => {
              if (active) {
                e.target.setVolume(volume());
                e.target.playVideo();
              }
            },
            onStateChange: (e) => {
              if (e.data === 0) finish();
            },
            onError: () => {
              if (active) {
                setError("Это видео нельзя играть на других сайтах.");
                setLink("https://www.youtube.com/watch?v=" + id);
              }
            },
          },
        });
      } catch (e) {
        if (active) setError(String(e));
      }
    }

    let fallback = false;
    function switchVideo() {
      if (!active || fallback || seen) return;
      fallback = true;
      unavailable.add(track.sp!);
      sp.current?.destroy?.();
      sp.current = null;
      container.replaceChildren();
      setMode("");
      setColor("");
      setError("Spotify не ответил, играет YouTube");
      void playVideo();
    }
    let timeout: number | undefined, retry: number | undefined;
    if (track.file) {
      setMode("file");
      a.src = "/file?id=" + track.file;
      a.volume = volume() / 100;
      a.onended = finish;
      a.play().catch(() => {
        if (active) setError("Не удалось воспроизвести файл");
      });
    } else if (
      track.sp &&
      !track.yt &&
      preferSpotify() &&
      !unavailable.has(track.sp)
    ) {
      timeout = window.setTimeout(() => {
        if (!document.hidden) switchVideo();
      }, 8000);
      spotify()
        .then((s) => {
          if (!active || fallback) return;
          setMode("sp");
          api<{ c: string }>("/color?q=" + track.sp)
            .then((r) => {
              if (active && !fallback) setColor(r.c);
            })
            .catch(() => {});
          const node = document.createElement("div");
          container.replaceChildren(node);
          s.createController(
            node,
            { uri: "spotify:track:" + track.sp, width: "100%", height: 152 },
            (c) => {
              if (!active || fallback) {
                c.destroy?.();
                return;
              }
              sp.current = c;
              c.addListener("ready", () => {
                if (active && !fallback) {
                  seen = true;
                  if (!started) c.play();
                }
              });
              c.addListener("playback_update", ({ data: d }) => {
                if (!active || fallback) return;
                seen = true;
                started ||= !d.isPaused && d.position > 0;
                deadline =
                  d.isPaused || !d.duration
                    ? Infinity
                    : Date.now() + d.duration - d.position + 2000;
                if (d.duration && d.position >= d.duration - 900) finish();
              });
              retry = window.setTimeout(() => {
                if (!started) c.resume();
              }, 4000);
            },
          );
        })
        .catch(switchVideo);
    } else void playVideo();
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(timeout);
      clearTimeout(retry);
      a.onended = null;
      a.pause();
      yt.current?.destroy();
      yt.current = null;
      sp.current?.pause();
      sp.current?.destroy?.();
      sp.current = null;
      container.replaceChildren();
      screen.replaceChildren();
    };
  }, [playing]);
  function toggle() {
    if (!playing) return first();
    if (sp.current) sp.current.togglePlay();
    else if (yt.current?.getPlayerState)
      yt.current.getPlayerState() === 1
        ? yt.current.pauseVideo()
        : yt.current.playVideo();
    else if (mode === "file") {
      const a = audio.current!;
      if (a.paused) void a.play();
      else a.pause();
    }
  }
  const actions = {
    prev: () => queue.step(-1),
    pp: toggle,
    next: () => queue.step(1),
    shuf: queue.toggleShuffle,
    rep: queue.toggleRepeat,
  };
  return (
    <header
      className={mode === "sp" ? "spm" : ""}
      style={{ "--tint": color || "transparent" } as CSSProperties}
    >
      <audio ref={audio} />
      <div id="spbox" ref={box} hidden={mode !== "sp"} />
      <div className="top">
        {cover && <img id="cover" src={cover} alt="" />}
        <div>
          <div id="now">
            {t ? (
              <>
                <b>{t.n}</b>
                <br />
                <small>
                  {t.a} {error}
                </small>{" "}
                {link && (
                  <a target="_blank" href={link}>
                    Открыть на YouTube
                  </a>
                )}
              </>
            ) : (
              <small>Выберите песню</small>
            )}
          </div>
          <div className="row">
            {controls.map(([id, title, path]) => (
              <button
                key={id}
                id={id}
                title={title}
                className={
                  (id === "rep" && repeat) || (id === "shuf" && shuffle)
                    ? "on"
                    : ""
                }
                onClick={actions[id]}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d={path} />
                </svg>
              </button>
            ))}
            <input
              type="range"
              id="vol"
              title="Громкость"
              value={vol}
              onChange={(e) => {
                const v = +e.target.value;
                setVol(v);
                audio.current!.volume = v / 100;
                yt.current?.setVolume?.(v);
              }}
            />
          </div>
          <div className="row seekrow">
            <input
              id="seek"
              type="range"
              max="1000"
              title="Перемотка"
              value={dur ? (1000 * pos) / dur : 0}
              onChange={(e) => {
                const v = (dur * +e.target.value) / 1000;
                setTime([v, dur]);
                if (mode === "file") audio.current!.currentTime = v;
                else yt.current?.seekTo?.(v, true);
              }}
            />
            <small>
              {fmt(pos)} / {fmt(dur)}
            </small>
          </div>
        </div>
        <div id="video" ref={video} className={mode === "yt" ? "" : "off"} />
      </div>
      {children}
      <label>
        <input
          type="checkbox"
          id="usesp"
          checked={useSp}
          onChange={(e) => setUseSp(e.target.checked)}
        />{" "}
        Песни из Spotify играть через Spotify
      </label>
    </header>
  );
}
