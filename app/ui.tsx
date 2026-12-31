"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Check,
  Sun,
  Moon,
  Monitor,
  Music2,
  ArrowUpRight,
  Snowflake,
} from "lucide-react";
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
const accents = [
  ["purple", "Фиолетовый"],
  ["blue", "Синий"],
  ["rose", "Малиновый"],
  ["orange", "Оранжевый"],
] as const;

const AppearanceContext = createContext<{
  accent: string;
  setAccent: (color: string) => void;
  season: boolean;
  festive: boolean;
  setFestive: (enabled: boolean) => void;
} | null>(null);

export function Appearance({ children }: { children: ReactNode }) {
  const [color, setAccent] = usePreference("accent", "purple");
  const accent = accents.some(([id]) => id === color) ? color : "purple";
  const [festive, setFestive] = usePreference("newYear2027", true);
  const [season, setSeason] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);
  useEffect(() => {
    // Use the listener's local date, including when the player stays open overnight.
    const start = new Date(2026, 11, 20).getTime();
    const end = new Date(2027, 0, 11).getTime();
    let timer: number;
    function update() {
      const now = Date.now();
      setSeason(now >= start && now < end);
      if (now < end)
        timer = window.setTimeout(
          update,
          Math.min(86400000, (now < start ? start : end) - now),
        );
    }
    update();
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <AppearanceContext.Provider
      value={{ accent, setAccent, season, festive, setFestive }}
    >
      {children}
      {season && festive && (
        <div aria-hidden="true" className="snowfall">
          {Array.from({ length: 24 }, (_, i) => (
            <span
              key={i}
              style={{
                left: ((i * 37) % 100) + "%",
                animationDuration: 10 + ((i * 7) % 9) + "s",
                animationDelay: -((i * 5.3) % 13) + "s",
              }}
            >
              {i % 3 === 0 ? <Snowflake size={12 + (i % 7)} /> : null}
            </span>
          ))}
        </div>
      )}
    </AppearanceContext.Provider>
  );
}

export function BrandIcon() {
  const { season, festive } = useContext(AppearanceContext)!;
  return (
    <svg className="brand-icon" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="var(--solid)" />
      <g fill="none" stroke="white" strokeLinecap="round" strokeWidth="3">
        <circle cx="24" cy="24" r="15" />
        <circle cx="24" cy="24" r="4" />
        <path d="M14 24a10 10 0 0 1 10-10m10 10a10 10 0 0 1-10 10" />
      </g>
      {season && festive && (
        <g className="new-year">
          <path
            d="M2 8Q5-2 16-2H32Q43-2 46 8Q40 6 36 9T26 8Q24 6 19 10T10 9Q8 6 2 8Z"
            stroke="#aecde2"
            strokeWidth="1.2"
            fill="#f3fcff"
          />
          <path
            d="M42 23L32 36H36L28 47Q42 52 56 47L48 36H52Z"
            stroke="var(--side)"
            strokeWidth="3.5"
            strokeLinejoin="round"
            paintOrder="stroke"
            fill="#108359"
          />
          <path
            d="M42 16L44 21L50 21L45 25L47 30L42 27L37 30L39 25L34 21L40 21Z"
            fill="#ffbe36"
          />
          <circle cx="40" cy="34" r="2.1" fill="white" />
          <circle cx="46" cy="40" r="2.5" fill="#ff7666" />
          <circle cx="37" cy="44" r="2" fill="#ffd354" />
        </g>
      )}
    </svg>
  );
}

export function Theme() {
  const { theme, setTheme } = useTheme();
  const { accent, setAccent, season, festive, setFestive } =
    useContext(AppearanceContext)!;
  return (
    <Menu.Root>
      <Menu.Trigger
        className="icon theme"
        title="Тема оформления"
        aria-label="Тема оформления"
      >
        <Sun />
        <Moon />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="popup appearance"
          align="end"
          sideOffset={6}
          collisionPadding={10}
        >
          {(
            [
              ["system", "Системная", Monitor],
              ["light", "Светлая", Sun],
              ["dark", "Тёмная", Moon],
            ] as const
          ).map(([id, text, Icon]) => (
            <Menu.Item key={id} onSelect={() => setTheme(id)}>
              <Icon />
              {text}
              {theme === id && <Check className="ml-auto accent" />}
            </Menu.Item>
          ))}
          <Menu.Separator />
          <Menu.Label className="appearance-label">Цвет акцента</Menu.Label>
          <Menu.RadioGroup
            className="swatches"
            value={accent}
            onValueChange={setAccent}
            aria-label="Цвет акцента"
          >
            {accents.map(([id, label]) => (
              <Menu.RadioItem
                key={id}
                value={id}
                data-accent={id}
                title={label}
                aria-label={label}
                onSelect={(e) => e.preventDefault()}
              >
                <span>
                  <Menu.ItemIndicator>
                    <Check />
                  </Menu.ItemIndicator>
                </span>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          {season && (
            <>
              <Menu.Separator />
              <Menu.CheckboxItem
                checked={festive}
                onCheckedChange={setFestive}
                onSelect={(e) => e.preventDefault()}
              >
                <Snowflake />
                Новогодний декор
                <Menu.ItemIndicator className="ml-auto accent">
                  <Check />
                </Menu.ItemIndicator>
              </Menu.CheckboxItem>
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
