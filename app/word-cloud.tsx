"use client";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Shuffle, X } from "lucide-react";
import { cloudSize, type CloudWord, type WordData } from "../lib/words";
import { useLibrary } from "./collection";
import { PlayAll, Songs } from "./match-lists";
import { percent } from "./shared";

// Walk out from the centre on an elliptical spiral. Smaller words can
// start close to the centre again, filling gaps between earlier ones.
function pack(box: HTMLElement, seed: number) {
  const width = box.clientWidth;
  if (!width) return;
  const buttons = Array.from(box.querySelectorAll("button"));
  const count = Math.min(buttons.length, Math.round(width / 6 + 6));
  const max = Number(buttons[0].dataset.score);
  const min = Number(buttons[count - 1].dataset.score);
  const ratio = Math.min(1.85, width / 390);
  buttons.forEach((button, i) => {
    button.hidden = i >= count;
    if (button.hidden) return;
    const weight = (Number(button.dataset.score) - min) / (max - min || 1);
    const size = 13 + Math.pow(weight, 0.85) * Math.min(width * 0.112, 66);
    button.style.fontSize = size + "px";
    button.style.fontWeight = String(Math.round(510 + weight * 240));
  });
  const visible = buttons.slice(0, count);
  const widths = visible.map((button) => button.offsetWidth);
  visible.forEach((button, i) => {
    if (widths[i] > width - 8)
      button.style.fontSize =
        (parseFloat(button.style.fontSize) * (width - 8)) / widths[i] + "px";
  });
  const sizes = visible.map((button) => ({
    w: button.offsetWidth + 4,
    h: button.offsetHeight + 3,
  }));
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  let top = 0,
    bottom = 0;
  for (const { w, h } of sizes) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const start = (seed / 4294967296) * Math.PI * 2;
    let x = 0,
      y = bottom + h / 2;
    for (let t = 0; t < 350; t += 0.06) {
      const dx = 1.4 * t * ratio * Math.cos(start + t);
      const dy = 1.4 * t * Math.sin(start + t);
      if (Math.abs(dx) * 2 + w > width) continue;
      if (
        placed.some(
          (p) =>
            Math.abs(p.x - dx) * 2 < p.w + w &&
            Math.abs(p.y - dy) * 2 < p.h + h,
        )
      )
        continue;
      x = dx;
      y = dy;
      break;
    }
    placed.push({ x, y, w, h });
    top = Math.min(top, y - h / 2);
    bottom = Math.max(bottom, y + h / 2);
  }
  box.style.height = bottom - top + "px";
  placed.forEach(({ x, y }, i) => {
    buttons[i].style.left = width / 2 + x + "px";
    buttons[i].style.top = y - top + "px";
  });
  box.style.visibility = "visible";
}

export function WordCloud({ ids, data }: { ids: number[]; data: WordData }) {
  const { playlists, people } = useLibrary();
  const lists = ids.map((i) => playlists[i]);
  const pair = lists.length === 2;
  const [seed, shuffle] = useState(42);
  const [selected, select] = useState<CloudWord>();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const rows = [...data.matrix, ...data.cloud]
    .map((row) => {
      const rates = lists.map(
        (p) => (row.songs[p.id]?.length ?? 0) / data.profiles[p.id].covered,
      );
      const [a, b = a] = rates;
      const tone =
        Math.min(a, b) >= 0.8 * Math.max(a, b)
          ? "even"
          : a > b
            ? "first"
            : "second";
      return { row, score: (a + b) / 2, tone, rates };
    })
    .filter((item) => item.score > 0)
    .sort(
      (a, b) => b.score - a.score || a.row.word.localeCompare(b.row.word, "ru"),
    )
    .slice(0, cloudSize);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    let width = 0;
    function layout() {
      if (node?.isConnected) pack(node, seed);
    }
    const observer = new ResizeObserver(() => {
      if (width !== node.clientWidth) {
        width = node.clientWidth;
        layout();
      }
    });
    observer.observe(node);
    let active = true;
    document.fonts.ready.then(() => {
      if (active) layout();
    });
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [seed, data]);
  if (!rows.length) return null;
  return (
    <section className="word-cloud">
      <div className="cloud-heading">
        <h2>{pair ? "Общее облако" : "Облако слов"}</h2>
        <button
          className="icon"
          title="Перемешать слова"
          onClick={() => shuffle(seed + 1)}
        >
          <Shuffle size={18} />
        </button>
      </div>
      <p className="m-caption">
        {pair
          ? "Чем крупнее слово, тем чаще оно встречается в песнях. Цвет показывает, у кого доля песен с этим словом выше."
          : "Чем крупнее слово, тем в большем числе песен оно встречается."}{" "}
        Нажмите на слово, чтобы открыть песни.
      </p>
      {pair && (
        <div className="cloud-key">
          <span data-tone="first">{lists[0].owner}</span>
          <span data-tone="second">{lists[1].owner}</span>
          <span>Примерно поровну</span>
        </div>
      )}
      <Dialog.Root
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        <div className="cloud-plot" ref={box}>
          {rows.map(({ row, score, tone, rates }, i) => (
            <button
              key={row.word}
              data-score={score}
              data-tone={pair ? tone : undefined}
              style={
                pair ? undefined : { color: "var(--cloud-" + (i % 8) + ")" }
              }
              title={lists
                .map((p, j) => p.owner + " · " + percent(rates[j] * 100))
                .join(" / ")}
              onClick={(event) => {
                trigger.current = event.currentTarget;
                select(row);
              }}
            >
              {row.word}
            </button>
          ))}
        </div>
        {selected && (
          <Dialog.Portal>
            <Dialog.Overlay className="overlay" />
            <Dialog.Content
              className="sheet queue cloud-sheet"
              aria-describedby={undefined}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                trigger.current?.focus();
              }}
            >
              <Dialog.Title>
                {selected.word} {data.glosses[selected.word]}
              </Dialog.Title>
              <Dialog.Close className="icon close" title="Закрыть">
                <X />
              </Dialog.Close>
              {lists.map((p, j) => {
                const keys = new Set(selected.songs[p.id]);
                const tracks = people[ids[j]].tracks.filter((t) =>
                  keys.has(t.id),
                );
                const covered = data.profiles[p.id].covered;
                return (
                  <details key={p.id} open={!pair}>
                    <summary>
                      {p.owner} · {keys.size} из {covered} (
                      {percent((keys.size * 100) / covered)})
                    </summary>
                    <PlayAll tracks={tracks} />
                    <Songs
                      tracks={tracks}
                      empty="В песнях этого плейлиста слово не встречается."
                    />
                  </details>
                );
              })}
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </section>
  );
}
