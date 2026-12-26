"use client";
import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, Sun, Moon, Monitor, Music2, ArrowUpRight } from "lucide-react";
import { useTheme } from "next-themes";
import type { Playlist } from "../lib/music";
export function usePreference<T>(name: string, initial: T) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    try {
      const v = localStorage.getItem(name);
      if (v !== null) setValue(JSON.parse(v));
    } catch {}
  }, [name]);
  function save(v: T) {
    setValue(v);
    try {
      localStorage.setItem(name, JSON.stringify(v));
    } catch {}
  }
  return [value, save] as const;
}
export function Art({
  src,
  alt = "",
  className = "",
  fallback,
}: {
  src?: string | null;
  alt?: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const [broken, fail] = useState("");
  return src && src !== broken ? (
    <img
      loading={className === "cover" ? "eager" : "lazy"}
      className={"art " + className}
      src={src}
      alt={alt}
      onError={() => fail(src)}
    />
  ) : (
    <span className={"art placeholder " + className}>
      {fallback ?? <Music2 />}
    </span>
  );
}
export function SpotifyMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22">
      <circle cx="12" cy="12" r="12" fill="#1ed760" />
      <g fill="none" stroke="#101010" strokeLinecap="round">
        <path d="M5 8.5Q12 6.3 19 10" strokeWidth="2.1" />
        <path d="M6 12q6-1.9 12 1.4" strokeWidth="1.8" />
        <path d="M7 15.5q5-1.5 10 1" strokeWidth="1.6" />
      </g>
    </svg>
  );
}
export function Owner({
  list,
  arrow = false,
}: {
  list: Playlist;
  arrow?: boolean;
}) {
  const name = (
    <>
      {list.avatar && (
        <img
          className="avatar"
          alt=""
          src={list.avatar}
          referrerPolicy="no-referrer"
        />
      )}
      <span className="truncate">{list.owner}</span>
      {list.mine && <b className="mine">Мой</b>}
    </>
  );
  return list.telegram ? (
    <a
      className="owner"
      href={"https://t.me/" + list.telegram}
      target="_blank"
      rel="noreferrer"
      title={"@" + list.telegram}
    >
      {name}
      {arrow && <ArrowUpRight size={15} />}
    </a>
  ) : (
    <span className="owner">{name}</span>
  );
}
export function trackCount(n: number) {
  return (
    n +
    " " +
    (n % 100 >= 11 && n % 100 <= 14
      ? "треков"
      : n % 10 === 1
        ? "трек"
        : n % 10 > 1 && n % 10 < 5
          ? "трека"
          : "треков")
  );
}
export function Popup({
  label,
  children,
  options,
  className = "icon",
}: {
  label: string;
  children: ReactNode;
  className?: string;
  options: {
    text: string;
    icon?: ReactNode;
    selected?: boolean;
    action?: () => void;
    href?: string;
  }[];
}) {
  return (
    <Menu.Root>
      <Menu.Trigger className={className} title={label} aria-label={label}>
        {children}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="popup"
          align="end"
          sideOffset={6}
          collisionPadding={10}
        >
          {options.map((o) => (
            <Menu.Item key={o.text} asChild={!!o.href} onSelect={o.action}>
              {o.href?.startsWith("/") ? (
                <Link href={o.href}>
                  {o.icon}
                  {o.text}
                </Link>
              ) : o.href ? (
                <a href={o.href} target="_blank" rel="noreferrer">
                  {o.icon}
                  {o.text}
                </a>
              ) : (
                <>
                  {o.icon}
                  {o.text}
                  {o.selected && <Check size={17} className="ml-auto accent" />}
                </>
              )}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
export function Theme() {
  const { theme, setTheme } = useTheme();
  return (
    <Popup
      label="Тема оформления"
      className="icon theme"
      options={[
        ["system", "Системная", <Monitor key="s" />],
        ["light", "Светлая", <Sun key="l" />],
        ["dark", "Тёмная", <Moon key="d" />],
      ].map(([id, text, icon]) => ({
        text: String(text),
        icon,
        selected: theme === id,
        action: () => setTheme(String(id)),
      }))}
    >
      <Sun />
      <Moon />
    </Popup>
  );
}
