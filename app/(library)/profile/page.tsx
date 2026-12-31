"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  ChevronRight,
  Check,
  CheckCheck,
  Heart,
  LogOut,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import {
  Avatar,
  Help,
  TelegramLogin,
  AudienceMenu,
  CommentAudience,
  Panel,
  privacyLabels,
  useActivity,
  useAudience,
} from "../../activity";
import { useLibrary } from "../../collection";
import { Art, Theme } from "../../ui";
import { noun, percent } from "../../shared";
import type { Playlist, Track } from "../../../lib/music";
import type { Activity } from "../../../db/activity";
import "./profile.css";

type Destination = { playlist: Playlist; track?: Track };
type Places = Map<string, Destination[]>;

function Exceptions({
  category,
  places,
}: {
  category: "publicLikes" | "publicComments";
  places: Places;
}) {
  const { exceptions, me, data } = useActivity();
  const { playlists } = useLibrary();
  const notes =
    category === "publicComments"
      ? (data?.notes.filter((n) => n.mine && n.visibility != null) ?? [])
      : [];
  const rows = Array.from(exceptions.values()).filter(
    (x) => x[category] != null,
  );
  const total = rows.length + notes.length;
  const count = noun(total, "исключение", "исключения", "исключений");
  return (
    <Dialog.Root>
      {total > 0 && (
        <Dialog.Trigger
          className="exception-count"
          aria-label={privacyLabels[category] + " · " + count}
        >
          {count} <ChevronRight size={14} />
        </Dialog.Trigger>
      )}
      <Panel title={privacyLabels[category] + " · Исключения"}>
        <p>
          В профиле выбрано «{me?.[category] ? "Все" : "Только я"}». Чтобы
          убрать исключение, выберите «По умолчанию».
        </p>
        {!total && <p role="status">Исключений больше нет</p>}
        {rows.length > 0 && category === "publicComments" && <h3>Треки</h3>}
        {rows.map(({ trackId }) => {
          const track = places.get(trackId)?.[0]?.track;
          return (
            <div key={trackId} className="exception-row">
              <div>
                <b>{track?.n ?? "Нет в библиотеке"}</b>
                <small>{track?.a}</small>
              </div>
              <AudienceMenu trackId={trackId} category={category} />
            </div>
          );
        })}
        {notes.length > 0 && <h3>Отдельные комментарии</h3>}
        {notes.map((note) => {
          const title = note.trackId
            ? places.get(note.trackId)?.[0]?.track?.n
            : playlists.find((p) => p.id === note.playlistId)?.title;
          return (
            <div className="exception-row" key={note.id}>
              <div>
                <b>{title}</b>
                <small className="line-clamp-3">{note.body}</small>
              </div>
              <CommentAudience note={note} />
            </div>
          );
        })}
      </Panel>
    </Dialog.Root>
  );
}

function Privacy({ places }: { places: Places }) {
  return (
    <section className="profile-privacy">
      <h2>
        <ShieldCheck size={19} /> Приватность
      </h2>
      <p>
        Кто видит ваши действия по умолчанию? «Все» включает гостей. Исключения
        для треков и отдельных комментариев сохранятся при смене настроек.
      </p>
      {(Object.keys(privacyLabels) as (keyof typeof privacyLabels)[]).map(
        (category) => (
          <div className="privacy-default" key={category}>
            <div>
              {privacyLabels[category]}
              {category !== "publicListens" && (
                <Exceptions category={category} places={places} />
              )}
            </div>
            <AudienceMenu category={category} />
          </div>
        ),
      )}
    </section>
  );
}

function Listening({ total, liked }: { total: number; liked: number }) {
  const { data, me } = useActivity();
  const marks = data?.marks.filter((x) => x.mine) ?? [];
  const bulk = marks.filter((x) => x.viaPlaylist).length;
  const direct = marks.length - bulk;
  const width = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <section className="profile-listens">
      <h2>Прослушано треков</h2>
      <div className="listen-total">
        <strong>{marks.length}</strong> из {total}
        <b>{percent(width(marks.length))}</b>
      </div>
      <div className="listen-meter" aria-hidden>
        <span style={{ width: width(direct) + "%" }} />
        <span style={{ width: width(bulk) + "%" }} />
      </div>
      <div className="listen-detail">
        <CheckCheck size={18} />
        Отмечено вручную <b>{direct}</b>
      </div>
      <div className="listen-detail">
        <Check size={18} />В составе плейлиста <b>{bulk}</b>
      </div>
      <div className="listen-detail">
        <Heart size={17} /> Понравилось{" "}
        <b>
          {liked} · {percent(width(liked))}
        </b>
      </div>
      <p>
        {me?.playlistId
          ? "Доля от всей библиотеки. Треки в нескольких плейлистах считаются один раз."
          : "Отметки прослушивания доступны участникам с привязанным плейлистом."}
      </p>
    </section>
  );
}

type Note = Activity["notes"][number];

function ActivityItem({
  places,
  note,
  trackId,
}: {
  places: Destination[];
  note?: Note;
  trackId: string | null;
}) {
  const category = note ? "publicComments" : "publicLikes";
  const { override } = useAudience(category, trackId);
  const { playlist, track } = places[0] ?? {};
  function href(place: Destination) {
    return (
      "/playlists/" +
      place.playlist.slug +
      (note ? "#comment-" + note.id : "#track-" + place.track!.id)
    );
  }
  const { metadata } = useLibrary();
  const heading = (
    <>
      <Art
        src={
          track ? (metadata[track.id]?.img ?? playlist.cover) : playlist?.cover
        }
      />
      <div>
        <b>{track?.n ?? playlist?.title ?? "Нет в библиотеке"}</b>
        <small>
          {track?.a ?? (playlist && "Плейлист · " + playlist.owner)}
        </small>
      </div>
    </>
  );
  return (
    <li>
      {playlist ? (
        <Link className="activity-heading" href={href(places[0])}>
          {heading}
          <ArrowUpRight size={18} />
        </Link>
      ) : (
        <div className="activity-heading">{heading}</div>
      )}
      {note &&
        (playlist ? (
          <Link className="comment-body" href={href(places[0])}>
            {note.body}
          </Link>
        ) : (
          <p className="comment-body">{note.body}</p>
        ))}
      {track && (
        <div className="activity-places">
          {places.map((place) => (
            <Link key={place.playlist.id} href={href(place)}>
              {place.playlist.title} · {place.playlist.owner}{" "}
              <ArrowUpRight size={14} />
            </Link>
          ))}
        </div>
      )}
      {note && (
        <div className="activity-access">
          <small>
            Этот комментарий ·{" "}
            {note.visibility == null ? "по умолчанию" : "исключение"}
          </small>
          <CommentAudience note={note} />
        </div>
      )}
      {trackId && (
        <div className="activity-access">
          <small>
            {note ? "Мои комментарии к треку" : "Лайк"} ·{" "}
            {override === null ? "по умолчанию" : "исключение"}
          </small>
          <AudienceMenu trackId={trackId} category={category} />
        </div>
      )}
    </li>
  );
}

export default function Profile() {
  const { people, playlists, trackIds } = useLibrary();
  const { data, me, isError, action } = useActivity();
  const comments = useSearchParams().get("view") === "comments";
  // Reactions belong to a recording, while playlist anchors use the entry ID.
  const places = useMemo(() => {
    const byTrack = new Map<string, Destination[]>();
    people.forEach((person, i) => {
      const playlist = playlists[i];
      for (const track of person.tracks) {
        const id = trackIds[track.id];
        const list = byTrack.get(id) ?? [];
        if (list.at(-1)?.playlist !== playlist) list.push({ playlist, track });
        byTrack.set(id, list);
      }
    });
    return byTrack;
  }, [people, playlists, trackIds]);

  if (!data || !me)
    return (
      <div className="empty">
        {!data
          ? isError
            ? "Не удалось загрузить профиль"
            : "Загрузка профиля…"
          : data.enabled
            ? "Войдите, чтобы увидеть свою статистику"
            : "Вход сейчас недоступен"}
        <div className="mobile">
          <TelegramLogin />
        </div>
        <Link href="/" className="accent">
          Все плейлисты
        </Link>
      </div>
    );
  const likes = data.hearts.filter((x) => x.mine);
  const notes = data.notes.filter((n) => n.mine).reverse();
  const mine = playlists.find((p) => p.id === me.playlistId);
  return (
    <div className="page profile-page">
      <header>
        <Avatar src={me.avatar} />
        <div className="min-w-0">
          <h1>{me.name}</h1>
          {mine && (
            <Link href={"/playlists/" + mine.slug} className="accent">
              {mine.title} <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
        <div className="mobile ml-auto">
          <Help />
          <Theme />
        </div>
        <button
          className="social-btn"
          disabled={action.isPending}
          onClick={() => action.mutate("logout")}
          aria-label="Выйти"
        >
          <LogOut size={17} />
          <span className="desktop">Выйти</span>
        </button>
      </header>
      {action.isError && (
        <p role="alert">Не удалось сохранить изменения. Повторите попытку.</p>
      )}
      <div className="profile-summary">
        <Listening total={places.size} liked={likes.length} />
        <Privacy places={places} />
      </div>
      <nav aria-label="Мои действия">
        <Link
          href="/profile"
          scroll={false}
          aria-current={!comments ? "page" : undefined}
        >
          <Heart size={18} /> {noun(likes.length, "лайк", "лайка", "лайков")}
        </Link>
        <Link
          href="/profile?view=comments"
          scroll={false}
          aria-current={comments ? "page" : undefined}
        >
          <MessageCircle size={18} />{" "}
          {noun(notes.length, "комментарий", "комментария", "комментариев")}
        </Link>
      </nav>
      <ul className="profile-items">
        {comments
          ? notes.map((n) => (
              <ActivityItem
                key={n.id}
                note={n}
                trackId={n.trackId}
                places={
                  n.trackId
                    ? (places.get(n.trackId) ?? [])
                    : playlists
                        .filter((p) => p.id === n.playlistId)
                        .map((playlist) => ({ playlist }))
                }
              />
            ))
          : likes.map((like) => (
              <ActivityItem
                key={like.trackId}
                trackId={like.trackId}
                places={places.get(like.trackId) ?? []}
              />
            ))}
      </ul>
      {!(comments ? notes : likes).length && (
        <p className="profile-empty">
          {comments
            ? "Вы пока не оставляли комментариев"
            : "Вы пока не поставили ни одного лайка"}
        </p>
      )}
    </div>
  );
}
