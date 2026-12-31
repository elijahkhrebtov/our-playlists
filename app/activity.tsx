"use client";
import {
  useContext,
  createContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CircleHelp,
  Heart,
  MessageCircle,
  CheckCheck,
  Check,
  ChevronRight,
  ChevronDown,
  Settings2,
  Send,
  UserRound,
  X,
  Lock,
  Globe,
} from "lucide-react";
import type { Activity, Command } from "../db/activity";
import { api } from "../lib/api";
import type { Playlist } from "../lib/music";
import { noun } from "./shared";

const url = "/auth/telegram/session";
const key = ["activity"];
type Data = Activity & { enabled: boolean };
function useActivityState() {
  const cache = useQueryClient();
  const [notice, notify] = useState("");
  const { data, refetch, isError } = useQuery({
    queryKey: key,
    queryFn: () => api<Data>(url),
    retry: false,
    refetchInterval: 60000,
    gcTime: 0,
  });
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("telegram");
    channel.onmessage = () => {
      notify("");
      cache.resetQueries({ queryKey: key });
    };
    return () => channel.close();
  }, [cache]);
  const action = useMutation({
    mutationFn: async (c: Command | "logout") => {
      const res = await fetch(
        url,
        c === "logout"
          ? { method: "DELETE" }
          : {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Account": data?.me?.id ?? "",
              },
              body: JSON.stringify(c),
            },
      );
      if (!res.ok) {
        if (res.status === 401 || res.status === 409) {
          notify(
            res.status === 401
              ? "Сеанс истёк. Войдите снова через Telegram и повторите действие."
              : "Аккаунт изменился. Проверьте профиль и повторите действие.",
          );
          await cache.resetQueries({ queryKey: key });
        }
        throw Error("Не удалось сохранить изменения");
      }
    },
    onSuccess: async (_, c) => {
      notify("");
      if (c === "logout") {
        if ("BroadcastChannel" in window) {
          const channel = new BroadcastChannel("telegram");
          channel.postMessage("logout");
          channel.close();
        }
        await cache.resetQueries({ queryKey: key });
      } else await refetch();
    },
  });
  const grouped = useMemo(
    () => ({
      exceptions: new Map(data?.exceptions?.map((x) => [x.trackId, x])),
      marks: Object.groupBy(data?.marks ?? [], (x) => x.trackId),
      hearts: Object.groupBy(data?.hearts ?? [], (x) => x.trackId),
      notes: Object.groupBy(
        data?.notes ?? [],
        (x) => x.trackId ?? x.playlistId!,
      ),
    }),
    [data],
  );
  return {
    data,
    me: data?.me,
    notice,
    notify,
    action,
    isError,
    refetch,
    ...grouped,
  };
}
const Context = createContext<ReturnType<typeof useActivityState> | null>(null);
export const useActivity = () => useContext(Context)!;
export function ActivityProvider({ children }: { children: ReactNode }) {
  const state = useActivityState();
  return (
    <Context.Provider value={state}>
      {children}
      {state.notice && (
        <div className="toast session-notice" role="alert">
          {state.notice}
          <button
            className="icon"
            aria-label="Закрыть"
            onClick={() => state.notify("")}
          >
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export function useProfiles(lists?: Playlist[]) {
  const { data, me } = useActivity();
  return useMemo(
    () =>
      lists?.map((p) => {
        const profile = data?.profiles.find((x) => x.playlistId === p.id);
        return profile
          ? {
              ...p,
              owner: profile.name,
              telegram: profile.username,
              avatar: profile.avatar,
              mine: me?.playlistId === p.id,
            }
          : p;
      }),
    [lists, data, me],
  );
}
export function Avatar({ src }: { src?: string | null }) {
  const [broken, set] = useState("");
  return src && broken !== src ? (
    <img
      className="avatar"
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => set(src)}
    />
  ) : (
    <UserRound size={17} />
  );
}
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { action } = useActivity();
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="overlay" />
      <Dialog.Content
        className="sheet social"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          const panel = e.currentTarget as HTMLElement;
          const note = panel.querySelector<HTMLElement>("article[data-linked]");
          if (!note) return;
          e.preventDefault();
          note.focus({ preventScroll: true });
          note.scrollIntoView({
            block: note.offsetHeight > panel.clientHeight ? "start" : "center",
          });
        }}
      >
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Close className="icon close" aria-label="Закрыть">
          <X />
        </Dialog.Close>
        {children}
        {action.isError && (
          <p role="alert">Не удалось сохранить изменения. Повторите попытку.</p>
        )}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
export function Help() {
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className="icon ml-auto"
        title="Справка"
        aria-label="Справка"
      >
        <CircleHelp />
      </Dialog.Trigger>
      <Panel title="Как пользоваться библиотекой">
        <h3>Вход и плейлисты</h3>
        <p>
          Слушать и сравнивать музыку можно без входа. При входе через Telegram
          мы ищем ваш плейлист по имени пользователя. После привязки он остаётся
          за вашим аккаунтом, даже если вы смените имя. Имя и фото видны рядом с
          вашим плейлистом.
        </p>
        <h3>Прослушивания</h3>
        <p>
          Если у вас есть плейлист, вы можете отмечать треки в любом плейлисте.
          Нажмите на значок рядом с треком и выберите «Прослушано». Плеер сам
          отметок не ставит.
        </p>
        <p>
          «Отметить весь плейлист» добавит одну галочку к неотмеченным трекам
          («В составе плейлиста»). Две галочки означают личную отметку. Она
          сохранится при отмене общей отметки. У одного и того же трека во всех
          плейлистах общие отметки, лайки и комментарии.
        </p>
        <h3>Лайки и комментарии</h3>
        <p>
          После входа откройте значок у трека, чтобы поставить лайк или оставить
          комментарий. Лайки сохраняются только здесь. Комментарии к плейлисту
          доступны под обложкой. Свои комментарии можно менять и удалять.
        </p>
        <h3>Кто увидит мои действия?</h3>
        <p>
          Изначально только вы. Нажмите на своё имя, чтобы открыть профиль со
          статистикой, лайками и комментариями. В разделе «Приватность» можно
          открыть каждую категорию для всех, включая гостей.
        </p>
        <p>
          Для каждого трека можно выбрать, кто видит ваш лайк и ваши
          комментарии. «По умолчанию» следует настройкам профиля. «Только я» и
          «Все» сохранятся, даже если вы измените настройки профиля. Выбор
          действует во всех плейлистах и для будущих комментариев.
        </p>
        <p>
          У каждого комментария есть своё меню. «По умолчанию» берёт настройку
          трека, а для комментария к плейлисту — настройку профиля. «Только я» и
          «Все» меняют видимость только этого комментария.
        </p>
      </Panel>
    </Dialog.Root>
  );
}
export function TelegramLogin() {
  const { me, data, isError, refetch } = useActivity();
  if (isError && !data)
    return (
      <button className="find telegram" onClick={() => refetch()}>
        Повторить загрузку профиля
      </button>
    );
  if (!data?.enabled) return null;
  if (!me)
    return (
      <form
        action="/auth/telegram"
        method="get"
        onSubmit={(event) => {
          // Native navigation also works in mobile webviews that ignore window.open.
          if (matchMedia("(max-width: 800px), (pointer: coarse)").matches)
            return;
          const popup = window.open(
            "about:blank",
            "_blank",
            "popup,width=480,height=680",
          );
          if (!popup) return;
          popup.opener = null;
          popup.location.replace("/auth/telegram?popup=1");
          event.preventDefault();
        }}
      >
        <button type="submit" className="find telegram">
          <Send size={18} />
          Войти через Telegram
        </button>
      </form>
    );
  return (
    <Link
      href="/profile"
      className="find telegram"
      title="Профиль и приватность"
    >
      <Avatar src={me.avatar} />
      <span className="truncate">{me.name}</span>
      <ChevronRight className="ml-auto" size={18} />
    </Link>
  );
}

export const privacyLabels = {
  publicListens: "Прослушивания",
  publicLikes: "Лайки",
  publicComments: "Комментарии",
};
type Category = keyof typeof privacyLabels;
type TrackCategory = Exclude<Category, "publicListens">;

export function useAudience(category: Category, trackId?: string | null) {
  const { me, exceptions } = useActivity();
  const fallback = !!me?.[category];
  const override =
    trackId && category !== "publicListens"
      ? (exceptions.get(trackId)?.[category] ?? null)
      : null;
  return { fallback, override, visible: override ?? fallback };
}

export function AudienceMenu({
  category,
  trackId,
}:
  | { category: TrackCategory; trackId: string }
  | { category: Category; trackId?: never }) {
  const { action } = useActivity();
  const { fallback, override, visible } = useAudience(category, trackId);
  const label = trackId
    ? category === "publicLikes"
      ? "Лайк на этот трек"
      : "Мои комментарии к треку"
    : privacyLabels[category] + " по умолчанию";
  return (
    <AudiencePicker
      label={label}
      fallback={trackId ? fallback : undefined}
      selection={trackId ? override : visible}
      hint={
        trackId && category === "publicComments"
          ? "Для всех моих комментариев к треку, включая будущие. Индивидуальные настройки сохранятся."
          : undefined
      }
      onChange={(choice) => {
        if (trackId)
          action.mutate({
            type: "trackPrivacy",
            trackId,
            key: category,
            value: choice,
          });
        else if (choice !== null)
          action.mutate({ type: "privacy", key: category, value: choice });
      }}
    />
  );
}

type Note = Activity["notes"][number];
type Selection = boolean | null;

export function CommentAudience({ note }: { note: Note }) {
  const { action } = useActivity();
  return (
    <CommentPicker
      trackId={note.trackId}
      selection={note.visibility ?? null}
      onChange={(visibility) =>
        action.mutate({ type: "commentPrivacy", id: note.id, visibility })
      }
    />
  );
}

function CommentPicker({
  trackId,
  selection,
  onChange,
}: {
  trackId: string | null;
  selection: Selection;
  onChange: (value: Selection) => void;
}) {
  const { visible } = useAudience("publicComments", trackId);
  return (
    <AudiencePicker
      label="Этот комментарий"
      selection={selection}
      fallback={visible}
      hint={
        trackId
          ? "По умолчанию действует настройка трека."
          : "По умолчанию действует настройка профиля."
      }
      onChange={onChange}
    />
  );
}

function AudiencePicker({
  label,
  selection,
  fallback,
  hint,
  onChange,
}: {
  label: string;
  selection: Selection;
  fallback?: boolean;
  hint?: string;
  onChange: (value: Selection) => void;
}) {
  const { action } = useActivity();
  const visible = selection ?? fallback;
  const canInherit = fallback !== undefined;
  const audience = visible ? "Все" : "Только я";
  const value = selection === null ? "default" : visible ? "public" : "private";
  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={action.isPending}
        className="audience"
        type="button"
        data-exception={(canInherit && selection !== null) || undefined}
        aria-label={[
          label,
          audience,
          canInherit && (selection === null ? "По умолчанию" : "Исключение"),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {visible ? <Globe size={15} /> : <Lock size={15} />}
        {audience}
        <ChevronDown size={15} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="popup audience-popup"
          align="end"
          sideOffset={5}
          collisionPadding={8}
        >
          <Menu.Label>{label}</Menu.Label>
          <Menu.RadioGroup
            value={value}
            onValueChange={(choice) => {
              if (choice === value || action.isPending) return;
              onChange(choice === "default" ? null : choice === "public");
            }}
          >
            {canInherit && (
              <Menu.RadioItem value="default">
                <Settings2 /> По умолчанию ({fallback ? "все" : "только я"})
                <Menu.ItemIndicator>
                  <Check />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            )}
            <Menu.RadioItem value="private">
              <Lock /> Только я{" "}
              <Menu.ItemIndicator>
                <Check />
              </Menu.ItemIndicator>
            </Menu.RadioItem>
            <Menu.RadioItem value="public">
              <Globe /> Все{" "}
              <Menu.ItemIndicator>
                <Check />
              </Menu.ItemIndicator>
            </Menu.RadioItem>
          </Menu.RadioGroup>
          {hint && <p>{hint}</p>}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Editor({
  id,
  playlist,
  note,
  close,
}: {
  id: string;
  playlist: boolean;
  note?: Note;
  close?: () => void;
}) {
  const { action } = useActivity();
  const [body, set] = useState(note?.body ?? "");
  // Leave the stored audience untouched on a text-only edit.
  const [choice, choose] = useState<Selection>();
  const visibility = choice === undefined ? (note?.visibility ?? null) : choice;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim() || action.isPending) return;
        action.mutate(
          note
            ? { type: "edit", id: note.id, body, visibility: choice }
            : {
                type: "comment",
                id,
                target: playlist ? "playlist" : "track",
                body,
                visibility,
              },
          {
            onSuccess: () => {
              set("");
              choose(undefined);
              close?.();
            },
          },
        );
      }}
    >
      <textarea
        maxLength={2000}
        aria-label="Комментарий"
        placeholder="Написать комментарий"
        value={body}
        onChange={(e) => set(e.target.value)}
        disabled={action.isPending}
      />
      <div className="social-audience comment-choice">
        Этот комментарий
        <CommentPicker
          trackId={playlist ? null : id}
          selection={visibility}
          onChange={choose}
        />
      </div>
      <div className="byline">
        {close && (
          <button type="button" onClick={close}>
            Отмена
          </button>
        )}
        <button
          className="social-btn ml-auto"
          disabled={!body.trim() || action.isPending}
        >
          {note ? "Сохранить" : "Добавить"}
        </button>
      </div>
    </form>
  );
}
function Discussion({
  id,
  playlist,
  linked,
}: {
  id: string;
  playlist: boolean;
  linked?: string;
}) {
  const { me, marks, hearts, notes, action } = useActivity();
  const [editing, edit] = useState("");
  const mark = marks[id]?.find((x) => x.mine);
  const liked = !!hearts[id]?.some((x) => x.mine);
  return (
    <>
      {!playlist && me && (
        <div className="social-tools">
          <div className="social-audience">
            <button
              className="social-btn"
              aria-pressed={liked}
              disabled={action.isPending}
              onClick={() =>
                action.mutate({ type: "like", trackId: id, value: !liked })
              }
            >
              <Heart size={17} fill={liked ? "currentColor" : "none"} />
              Нравится
            </button>
            <AudienceMenu trackId={id} category="publicLikes" />
          </div>
          {me.playlistId && (
            <button
              className="social-btn"
              aria-pressed={!!mark && !mark.viaPlaylist}
              disabled={action.isPending}
              onClick={() =>
                action.mutate({
                  type: "listen",
                  trackId: id,
                  value: !mark || mark.viaPlaylist,
                })
              }
            >
              <CheckCheck size={18} />
              Прослушано
            </button>
          )}
          {mark?.viaPlaylist && (
            <button
              className="social-btn"
              disabled={action.isPending}
              onClick={() =>
                action.mutate({ type: "listen", trackId: id, value: false })
              }
            >
              Снять отметку плейлиста
            </button>
          )}
        </div>
      )}
      {!playlist &&
        [
          ...(hearts[id] ?? []).map((x) => ({
            ...x,
            text: "Нравится",
          })),
          ...(marks[id] ?? []).map((x) => ({
            ...x,
            text: x.viaPlaylist ? "В составе плейлиста" : "Прослушано",
          })),
        ].map((x, i) => (
          <div className="byline" key={i}>
            <Avatar src={x.avatar} />
            <span>{x.mine ? "Вы" : x.name}</span>
            <small>{x.text}</small>
          </div>
        ))}
      <div className="social-audience">
        <h3>Комментарии</h3>
        {!playlist && me && (
          <AudienceMenu trackId={id} category="publicComments" />
        )}
      </div>
      {!notes[id]?.length && <p>Пока нет комментариев</p>}
      {notes[id]?.map((n) => (
        <article
          key={n.id}
          id={"comment-" + n.id}
          tabIndex={-1}
          data-linked={n.id === linked || undefined}
        >
          <div className="byline">
            <Avatar src={n.avatar} />
            <b>{n.name}</b>
            {n.mine && editing !== n.id && <CommentAudience note={n} />}
          </div>
          {editing === n.id ? (
            <Editor
              id={id}
              playlist={playlist}
              note={n}
              close={() => edit("")}
            />
          ) : (
            <>
              <p>{n.body}</p>
              {n.mine && (
                <div className="social-tools">
                  <button onClick={() => edit(n.id)}>Изменить</button>
                  <button
                    disabled={action.isPending}
                    onClick={() => {
                      if (confirm("Удалить комментарий?"))
                        action.mutate({ type: "delete", id: n.id });
                    }}
                  >
                    Удалить
                  </button>
                </div>
              )}
            </>
          )}
        </article>
      ))}
      {me ? (
        !editing && <Editor id={id} playlist={playlist} />
      ) : (
        <p>
          Войдите через Telegram на странице плейлистов, чтобы оставить
          комментарий.
        </p>
      )}
    </>
  );
}
export function LinkedComment({
  note,
  title,
  close,
}: {
  note: Note;
  title: string;
  close: () => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Panel title={title}>
        <Discussion
          id={note.trackId ?? note.playlistId!}
          playlist={!!note.playlistId}
          linked={note.id}
        />
      </Panel>
    </Dialog.Root>
  );
}
export function TrackActivity({ id, title }: { id: string; title: string }) {
  const { data, me, marks, hearts, notes } = useActivity();
  if (!data) return null;
  const liked = hearts[id]?.some((x) => x.mine);
  const mark = marks[id]?.find((x) => x.mine);
  const active = !!(notes[id] || marks[id] || hearts[id]);
  const label = [
    "Отметки и комментарии",
    title,
    mark?.viaPlaylist ? "В составе плейлиста" : mark ? "Прослушано" : "",
    liked ? "Нравится" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const Icon = mark?.viaPlaylist
    ? Check
    : mark
      ? CheckCheck
      : liked
        ? Heart
        : MessageCircle;
  return (
    <Dialog.Root key={me?.id}>
      <Dialog.Trigger
        className={"activity-icon" + (active ? " accent" : "")}
        title={"Отметки и комментарии: " + title}
        aria-label={label}
      >
        <Icon size={18} fill={Icon === Heart ? "currentColor" : "none"} />
        {mark && liked && <Heart size={10} fill="currentColor" />}
        {notes[id] && <i />}
      </Dialog.Trigger>
      <Panel title={title}>
        <Discussion id={id} playlist={false} />
      </Panel>
    </Dialog.Root>
  );
}
export function usePlaylistProgress(ids: string[]) {
  const { marks } = useActivity();
  const mine = ids
    .map((id) => marks[id]?.find((x) => x.mine))
    .filter((x) => !!x);
  const full = ids.length > 0 && mine.length === ids.length;
  return {
    full,
    count: mine.length,
    undo: full && mine.some((x) => x.viaPlaylist),
  };
}
export function PlaylistActivity({ p, ids }: { p: Playlist; ids: string[] }) {
  const { me, data, notes, action } = useActivity();
  const { full, undo, count: listened } = usePlaylistProgress(ids);
  if (!data) return null;
  const count = notes[p.id]?.length ?? 0;
  return (
    <div className="social-tools playlist-actions">
      {me?.playlistId && (
        <button
          className="social-btn"
          disabled={action.isPending || !ids.length || (full && !undo)}
          onClick={() =>
            action.mutate({ type: "bulk", playlistId: p.id, value: !full })
          }
        >
          <CheckCheck size={17} />
          {undo
            ? "Снять общую отметку"
            : full
              ? "Всё прослушано"
              : "Отметить весь плейлист"}{" "}
          · {listened}/{ids.length}
        </button>
      )}
      <Dialog.Root key={me?.id}>
        <Dialog.Trigger className="social-btn">
          <MessageCircle size={17} />
          {count
            ? noun(count, "комментарий", "комментария", "комментариев")
            : "Комментарии"}
        </Dialog.Trigger>
        <Panel title={p.title}>
          <Discussion id={p.id} playlist />
        </Panel>
      </Dialog.Root>
      {action.isError && (
        <span role="alert">Не удалось сохранить изменения</span>
      )}
    </div>
  );
}
