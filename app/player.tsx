import { useEffect, useRef, useState, useEffectEvent } from "react";
import { TrackActivity } from "./activity";
import { Track, query } from "../lib/music";
import { api } from "../lib/api";
import { Art, Popup, usePreference } from "./ui";
import * as Dialog from "@radix-ui/react-dialog";
import type { Meta } from "../lib/music";
import {
  ChevronDown,
  ChevronUp,
  Shuffle,
  SkipBack,
  SkipForward,
  Repeat1,
  Play,
  Pause,
  Volume2,
  VolumeX,
  ListMusic,
  MonitorSpeaker,
  X,
} from "lucide-react";

type Spotify = {
  play(): void;
  resume(): void;
  togglePlay(): void;
  seek(seconds: number): void;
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
      script.onerror = () => {
        pending = undefined;
        reject(Error("Плеер не загрузился"));
      };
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
function usesSpotify(track: Track, preferSpotify: boolean) {
  return !!(
    preferSpotify &&
    track.sp &&
    !track.yt &&
    !track.file &&
    !unavailable.has(track.sp)
  );
}
export const fmt = (s: number) =>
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
  const [useSp, setUseSp] = usePreference("spotify", true);
  const [queue, setQueue] = useState<Track[]>([]),
    [order, setOrder] = useState<Track[]>([]);
  const [playing, setPlaying] = useState<{ track: Track }>();
  const [shuffle, setShuffle] = usePreference("shuffle", false),
    [repeat, setRepeat] = usePreference("repeat", false);
  const [paused, setPaused] = useState(true);
  const toggle = useRef<(() => void) | null>(null);
  const current = playing?.track;
  function select(track: Track) {
    setPlaying({ track });
    setPaused(false);
  }
  function start(track: Track, list: Track[], mix = shuffle) {
    setQueue(list);
    setShuffle(mix);
    setOrder(reorder(list, mix, track));
    select(track);
  }
  function step(d: number) {
    if (current && order.length)
      select(order[(order.indexOf(current) + d + order.length) % order.length]);
  }
  function enqueue(t: Track) {
    if (!current) return start(t, [t]);
    if (t.id === current.id) return;
    const add = (list: Track[]) => [
      ...list.filter((song) => song.id !== t.id),
      t,
    ];
    setOrder(add);
    setQueue(add);
  }
  return {
    useSp,
    changeSource(spotify: boolean) {
      if (spotify === useSp) return;
      setUseSp(spotify);
      if (current?.sp && !current.yt && !current.file) {
        unavailable.delete(current.sp);
        select(current);
      }
    },
    playing,
    paused,
    setPaused,
    toggle,
    order,
    select,
    enqueue,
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
      if (current && repeat) select(current);
      else step(1);
    },
  };
}
type Props = {
  wide: boolean;
  trackIds: Record<string, string>;
  queue: ReturnType<typeof useQueue>;
  first?: Track;
  list: Track[];
  meta: (track: Track) => Meta;
};
export function Player({ queue, first, list, meta, trackIds, wide }: Props) {
  const { playing, shuffle, repeat, paused, setPaused } = queue,
    t = playing?.track ?? first;
  const { useSp } = queue;
  const [vol, setVol] = usePreference("volume", 80);
  const [lastVolume, setLastVolume] = usePreference("lastVolume", 80);
  const [expanded, expand] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const rest = document.querySelectorAll<HTMLElement>(
      ".shell>aside,.shell>main,.shell>.bottom",
    );
    rest.forEach((node) => (node.inert = true));
    document.querySelector<HTMLElement>(".player-top button")?.focus();
    return () => {
      rest.forEach((node) => (node.inert = false));
      document.querySelector<HTMLElement>("footer .now")?.focus();
    };
  }, [expanded]);
  const [mode, setMode] = useState(""),
    [error, setError] = useState(""),
    [link, setLink] = useState("");
  const [[pos, dur], setTime] = useState([0, 0]);
  const audio = useRef<HTMLAudioElement>(null),
    box = useRef<HTMLDivElement>(null),
    video = useRef<HTMLDivElement>(null);
  const yt = useRef<YT.Player | null>(null),
    sp = useRef<Spotify | null>(null);
  const wantsPause = useRef(false);
  const ended = useEffectEvent(queue.ended),
    volume = useEffectEvent(() => vol),
    preferSpotify = useEffectEvent(() => useSp);
  useEffect(() => {
    if (!playing) return;
    const track = playing.track;
    wantsPause.current = false;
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
                if (!wantsPause.current) e.target.playVideo();
              }
            },
            onStateChange: (e) => {
              if (!active) return;
              if (e.data === 1 || e.data === 2) setPaused(e.data === 2);
              if (e.data === 0) finish();
            },
            onError: () => {
              if (active) {
                setPaused(true);
                setError("Это видео нельзя играть на других сайтах.");
                setLink("https://www.youtube.com/watch?v=" + id);
              }
            },
          },
        });
      } catch (e) {
        if (active) {
          setError("Не удалось загрузить видео");
          setPaused(true);
        }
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

      setError("");
      void playVideo();
    }
    let timeout: number | undefined, retry: number | undefined;
    if (track.file) {
      setMode("file");
      a.src = "/file?id=" + track.file;
      a.volume = volume() / 100;
      a.onended = finish;
      a.play().catch(() => {
        if (active) {
          setPaused(true);
          setError("Не удалось воспроизвести файл");
        }
      });
    } else if (usesSpotify(track, preferSpotify())) {
      timeout = window.setTimeout(() => {
        if (!document.hidden) switchVideo();
      }, 8000);
      spotify()
        .then((s) => {
          if (!active || fallback) return;
          setMode("sp");
          const node = document.createElement("div");
          container.replaceChildren(node);
          s.createController(
            node,
            { uri: "spotify:track:" + track.sp, width: "100%", height: 80 },
            (c) => {
              if (!active || fallback) {
                c.destroy?.();
                return;
              }
              sp.current = c;
              c.addListener("ready", () => {
                if (active && !fallback) {
                  seen = true;
                  if (!started && !wantsPause.current) c.play();
                }
              });
              c.addListener("playback_update", ({ data: d }) => {
                if (!active || fallback) return;
                seen = true;
                setPaused(d.isPaused);
                setTime([d.position / 1000, d.duration / 1000]);
                started ||= !d.isPaused && d.position > 0;
                deadline =
                  d.isPaused || !d.duration
                    ? Infinity
                    : Date.now() + d.duration - d.position + 2000;
                if (d.duration && d.position >= d.duration - 900) finish();
              });
              retry = window.setTimeout(() => {
                if (!started && !wantsPause.current) c.resume();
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
    if (!playing) {
      if (first) queue.start(first, list);
      return;
    }
    if (error && mode !== "file") {
      queue.select(playing.track);
      return;
    }
    wantsPause.current = !paused;
    if (sp.current) sp.current.togglePlay();
    else if (yt.current?.getPlayerState)
      yt.current.getPlayerState() === 1
        ? yt.current.pauseVideo()
        : yt.current.playVideo();
    else if (mode === "file") {
      const a = audio.current!;
      if (a.paused) void a.play();
      else a.pause();
    } else setPaused(wantsPause.current);
  }
  useEffect(() => {
    queue.toggle.current = toggle;
  });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !document.querySelector("[role=dialog],[role=menu]")
      )
        expand(false);
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,button,a,[role=dialog],[role=menu]")
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }

      if (e.shiftKey && e.key === "ArrowRight") queue.step(1);
      if (e.shiftKey && e.key === "ArrowLeft") queue.step(-1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function volumeChange(v: number) {
    if (!v && vol) setLastVolume(vol);
    setVol(v);
    audio.current!.volume = v / 100;
    if (v && yt.current?.isMuted?.()) yt.current.unMute();
    yt.current?.setVolume?.(v);
  }
  const showSpotifyHint =
    mode === "sp" || (!mode && t && usesSpotify(t, useSp));
  const volumeControls = (
    <div className="volume">
      {!showSpotifyHint && (
        <button
          className="icon"
          title={vol ? "Выключить звук" : "Включить звук"}
          onClick={() => volumeChange(vol ? 0 : lastVolume)}
        >
          {vol ? <Volume2 /> : <VolumeX />}
        </button>
      )}
      <input
        type="range"
        value={vol}
        title={showSpotifyHint ? "Громкость YouTube" : "Громкость"}
        aria-valuetext={vol + "%"}
        onChange={(e) => volumeChange(+e.target.value)}
      />
      <span>{vol}%</span>
    </div>
  );
  const cover = t && meta(t).img;
  const total = dur || ((t && meta(t).duration) || 0) / 1000;
  const pct = total ? (pos / total) * 1000 : 0;
  const actions = (
    <div className="transport">
      <button
        className="icon extra"
        aria-pressed={shuffle}
        title="Перемешать очередь"
        onClick={queue.toggleShuffle}
      >
        <Shuffle />
      </button>
      <button
        className="icon previous"
        title="Назад"
        disabled={!playing}
        onClick={() => queue.step(-1)}
      >
        <SkipBack fill="currentColor" />
      </button>
      <button
        className="toggle"
        title={paused ? "Воспроизвести" : "Приостановить"}
        onClick={toggle}
      >
        {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
      </button>
      <button
        className="icon"
        title="Дальше"
        disabled={!playing}
        onClick={() => queue.step(1)}
      >
        <SkipForward fill="currentColor" />
      </button>
      <button
        className="icon extra"
        aria-pressed={repeat}
        title="Повтор трека"
        onClick={queue.toggleRepeat}
      >
        <Repeat1 />
      </button>
    </div>
  );
  return (
    <footer
      className={
        (expanded ? "expanded " : "") + (mode === "sp" ? "embedded" : "")
      }
    >
      <audio
        ref={audio}
        onPlay={() => setPaused(false)}
        onPause={() => {
          if (mode === "file") setPaused(true);
        }}
      />
      {expanded && (
        <div className="player-top">
          <button
            onClick={() => expand(false)}
            title="Свернуть"
            className="icon"
          >
            <ChevronDown />
          </button>
          Сейчас играет
          {t ? (
            <TrackActivity key={t.id} id={trackIds[t.id]} title={t.n} />
          ) : (
            <span />
          )}
        </div>
      )}
      <div
        className={"media " + mode}
        hidden={mode !== "sp" && !(expanded && mode === "yt")}
      >
        <div ref={box} hidden={mode !== "sp"} />
        <div className="video" ref={video} hidden={mode !== "yt"} />
      </div>
      <button
        className="now"
        title={expanded ? "Свернуть плеер" : "Открыть плеер"}
        onClick={() => expand(!expanded)}
      >
        {mode === "sp" && !expanded ? <ChevronUp /> : <Art src={cover} />}
        <span className={mode === "sp" && !expanded ? "sr-only" : "min-w-0"}>
          <strong className="truncate">{t?.n ?? "Выберите трек"}</strong>
          <small className="truncate">{error || t?.a}</small>
        </span>
      </button>
      {expanded && link && (
        <a target="_blank" href={link}>
          Открыть на YouTube
        </a>
      )}
      <div className="deck">
        {actions}
        <div className="progress">
          <span>{fmt(pos)}</span>
          <input
            type="range"
            title="Перемотка"
            disabled={!dur}
            max={1000}
            value={pct}
            onChange={(e) => {
              const v = (dur * +e.target.value) / 1000;
              setTime([v, dur]);
              if (mode === "file") audio.current!.currentTime = v;
              else if (mode === "sp") sp.current?.seek(Math.floor(v));
              else yt.current?.seekTo?.(v, true);
            }}
          />
          <span>{total ? fmt(total) : "0:00"}</span>
        </div>
      </div>
      <div className="player-tools">
        <Dialog.Root>
          <Dialog.Trigger className="icon" title="Очередь">
            <ListMusic />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="overlay" />
            <Dialog.Content
              className="sheet queue"
              aria-describedby={undefined}
            >
              <Dialog.Title>Очередь</Dialog.Title>
              <Dialog.Close className="icon close" title="Закрыть">
                <X />
              </Dialog.Close>
              {(playing ? queue.order : list).map((song) => (
                <Dialog.Close
                  className={"queue-item " + (song === t ? "accent" : "")}
                  key={song.id}
                  onClick={() =>
                    playing ? queue.select(song) : queue.start(song, list)
                  }
                >
                  <Art src={meta(song).img} />
                  <span className="truncate">
                    {song.n}
                    <small className="truncate">{song.a}</small>
                  </span>
                </Dialog.Close>
              ))}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <Popup
          label="Источник воспроизведения"
          options={["Spotify", "YouTube"].map((text, i) => ({
            text,
            selected: useSp === !i,
            action: () => queue.changeSource(!i),
          }))}
        >
          <MonitorSpeaker />
        </Popup>
        {!showSpotifyHint && (wide || expanded) ? (
          volumeControls
        ) : (
          <Dialog.Root>
            <Dialog.Trigger className="icon volume-trigger" title="Громкость">
              {showSpotifyHint || vol ? <Volume2 /> : <VolumeX />}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content
                className="sheet volume-sheet"
                aria-describedby={undefined}
              >
                <Dialog.Title>Громкость</Dialog.Title>
                <Dialog.Close className="icon close" title="Закрыть">
                  <X />
                </Dialog.Close>
                {showSpotifyHint && (
                  <>
                    <p>Громкость Spotify регулируется на устройстве.</p>
                    <strong>Громкость YouTube</strong>
                  </>
                )}
                {volumeControls}
                {showSpotifyHint && (
                  <Dialog.Close
                    className="primary"
                    onClick={() => queue.changeSource(false)}
                  >
                    {playing ? "Начать заново на YouTube" : "Выбрать YouTube"}
                  </Dialog.Close>
                )}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
    </footer>
  );
}
