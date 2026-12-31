"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  Globe,
  Heart,
  Lock,
  LogOut,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import {
  Avatar,
  Help,
  TelegramLogin,
  TrackPrivacy,
  useActivity,
  useVisibility,
} from "../../activity";
import { useLibrary } from "../../collection";
import { Art, Theme } from "../../ui";
import { noun, percent } from "../../shared";
import type { Playlist, Track } from "../../../lib/music";
import type { Activity } from "../../../db/activity";
import "./profile.css";

const labels = {
  publicListens: "Прослушивания",
  publicLikes: "Лайки",
  publicComments: "Комментарии",
};

function Privacy() {
  const { me, action } = useActivity();
  if (!me) return null;
  return (
    <section className="profile-privacy">
      <h2>
        <ShieldCheck size={19} /> Приватность
      </h2>
      <p>
        Включите, чтобы показывать всем, включая гостей. Скрытые лайки и
        комментарии останутся личными.
      </p>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <button
          className="switch-row"
          key={k}
          role="switch"
          aria-checked={me[k]}
          disabled={action.isPending}
          onClick={() =>
            action.mutate({ type: "privacy", key: k, value: !me[k] })
          }
        >
          {labels[k]}
          <span />
        </button>
      ))}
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

type Destination = { playlist: Playlist; track?: Track };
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
  const { likePublic, commentsPublic } = useVisibility(trackId);
  const { playlist, track } = places[0] ?? {};
  const visible = note ? commentsPublic && !note.hidden : likePublic;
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
      <div className="activity-access">
        <small>
          {visible ? (
            <>
              <Globe size={14} />
              Видно всем
            </>
          ) : (
            <>
              <Lock size={14} />
              Только вы
            </>
          )}
        </small>
        {trackId && (
          <TrackPrivacy
            id={trackId}
            setting={note ? "hideComments" : "hideLike"}
          />
        )}
      </div>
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
        <Privacy />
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
