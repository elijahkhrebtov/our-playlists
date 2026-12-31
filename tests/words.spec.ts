import { expect, test } from "@playwright/test";
import { compareWords, countWords, wordKey } from "../lib/lexicon";
import { commonWords, type WordCounts, type WordTrack } from "../lib/words";
import type { CollectionData } from "../lib/music";
import { lyricsKey, matchLyrics } from "../scripts/lyrics";
import { useImportedProfiles } from "./profiles";

test("a repeated chorus counts once and service words are skipped", () => {
  const chorus = "Ветер, ветер над рекой\nИ ночь над городом";
  const once = countWords("Тихая ночь\n" + chorus);
  expect(
    countWords("Тихая ночь\n" + [chorus, chorus, chorus].join("\n\n")),
  ).toEqual(once);
  expect(once).toEqual({
    тихая: 1,
    ночь: 2,
    ветер: 1,
    рекой: 1,
    городом: 1,
  });
  // Punctuation and letter case do not make a line different.
  expect(countWords("[Chorus]\nBurning river\nburning river!")).toEqual({
    burning: 1,
    river: 1,
  });
  expect(countWords("I don't know why, it's you and me, yeah")).toEqual({
    know: 1,
  });
});

test("word forms share a key while different words stay apart", () => {
  for (const forms of [
    ["ночь", "ночи", "ночью"],
    ["любовь", "любви", "любовью"],
    ["сон", "сны", "снов"],
    ["друг", "друзья", "друга"],
    ["день", "дни", "дней"],
    ["знаю", "знаешь", "знает"],
    ["love", "loves", "loving", "loved", "lovin'"],
    ["run", "running", "ran"],
    ["dream", "dreams", "dream's"],
  ])
    expect(new Set(forms.map(wordKey)).size, forms.join()).toBe(1);
  for (const [a, b] of [
    ["бой", "боюсь"],
    ["лето", "летит"],
    ["горе", "горит"],
    ["страна", "странный"],
    ["car", "care"],
    ["sing", "sin"],
  ])
    expect(wordKey(a)).not.toBe(wordKey(b));
  for (const word of [
    "the",
    "I'm",
    "gonna",
    "меня",
    "ещё",
    "другим",
    "君",
    "우리는",
    "我們",
  ])
    expect(wordKey(word), word).toBe("");
});

test("Japanese, Korean and Chinese words lose particles and endings", () => {
  expect(countWords("君の夢を見ている\n心の声が聞こえる\nキラキラ")).toEqual({
    夢: 1,
    見る: 1,
    心: 1,
    声: 1,
    聞く: 1,
    キラキラ: 1,
  });
  expect(countWords("눈을 감아도 사랑해\n밤이 와 my love")).toMatchObject({
    눈: 1,
    사랑: 1,
    밤: 1,
    love: 1,
  });
  expect(countWords("我的心\n月亮代表我的心")).toMatchObject({
    心: 2,
    月亮: 1,
  });
  for (const [form, key] of [
    ["사랑을", "사랑"],
    ["기억해", "기억하는"],
    ["忘れない", "忘れる"],
    ["思い出す", "思い出"],
  ])
    expect(wordKey(form)).toBe(wordKey(key));
  expect(wordKey("思い出")).not.toBe(wordKey("思う"));
  // Stored forms must keep their key when they are read back.
  for (const word of ["보다", "고양이가", "見る", "마음", "나이", "바다"]) {
    const [form] = Object.keys(countWords(word));
    expect(wordKey(form), word).toBe(wordKey(word));
  }
});

test("Asian words in the tops carry a translation", () => {
  const tracks = Array.from({ length: 5 }, (_, i) => ({
    id: "s" + i,
    n: "Song " + i,
    a: "A",
    words: countWords("사랑해\n夢を見る\nlove"),
  }));
  const { glosses, matrix } = compareWords(new Map([["a", tracks]]));
  expect(matrix).toHaveLength(4);
  expect(glosses).toEqual({ 사랑: "любовь", 夢: "мечта, сон", 見る: "видеть" });
});

test("service words of another language stay countable in English", () => {
  expect(countWords("We die in the war")).toEqual({ die: 1, war: 1 });
  expect(wordKey("constructor")).toBe("constructor");
  const german = ["ich", "und", "nicht", "ist", "ich"]
    .map((w, i) => w + " die Sonne " + "abcde"[i] + "x")
    .join("\n");
  expect(countWords(german).die).toBeUndefined();
});

test("tops need enough lyrics and count versions of a song once", () => {
  const list = (words: WordCounts[], missing = 0) => [
    ...words.map((w, i) => ({ id: "s" + i, n: "Song " + i, a: "A", words: w })),
    ...Array.from({ length: missing }, (_, i) => ({
      id: "m" + i,
      n: "Missing " + i,
      a: "A",
      words: null,
    })),
  ];
  const five = Array.from({ length: 5 }, () => ({ ночь: 1, river: 2 }));
  const data = compareWords(
    new Map([
      ["a", [...list(five), { ...list(five)[0], id: "v", n: "Song 0 - Live" }]],
      ["b", list([{ ночи: 9 }, ...five.slice(1).map(() => ({ sky: 1 }))])],
      ["few", list(five.slice(1))],
      ["sparse", list(five, 6)],
    ]),
  );
  expect(data.profiles.a).toMatchObject({ total: 5, covered: 5 });
  expect(data.profiles.a.top).toEqual([
    { word: "river", count: 10, songs: ["s0", "s1", "s2", "s3", "s4"] },
    // The spelling is shared by the whole collection.
    { word: "ночь", count: 5, songs: ["s0", "s1", "s2", "s3", "s4"] },
  ]);
  expect(commonWords(data, "a", "b")).toEqual(["ночь"]);
  expect(data.profiles.few.top).toBeNull();
  expect(data.profiles.sparse).toMatchObject({ covered: 5, top: null });
  expect(commonWords(data, "a", "few")).toBeNull();
  expect(data.matrix[0]).toEqual({
    word: "ночь",
    tops: 2,
    counts: { a: 5, b: 9 },
    songs: { a: ["s0", "s1", "s2", "s3", "s4"], b: ["s0"] },
  });
  expect(data.matrix).toHaveLength(3);
});

test("a word outside the other top ten still counts once per song", () => {
  const list = (words: WordCounts) =>
    Array.from({ length: 5 }, (_, i) => ({
      id: "s" + i,
      n: "Song " + i,
      a: "A",
      words: i === 0 ? { ...words, life: 3 } : words,
    }));
  const data = compareWords(
    new Map([
      ["a", list({ life: 1 })],
      [
        "b",
        list({
          river: 1,
          sky: 1,
          eyes: 1,
          night: 1,
          love: 1,
          time: 1,
          dream: 1,
          heart: 1,
          rain: 1,
          world: 1,
        }),
      ],
    ]),
  );
  expect(data.profiles.b.top?.map((t) => t.word)).not.toContain("life");
  const life = data.matrix.find((row) => row.word === "life")!;
  expect(life.songs.a).toHaveLength(5);
  expect(life.songs.b).toEqual(["s0"]);
});

test("lyrics must belong to the same artist and song", () => {
  const t = { a: "Сплин", n: "Can't Stop - Live" };
  const row = {
    artistName: "Splean",
    trackName: "Cant Stop",
    plainLyrics: "x",
  };
  expect(matchLyrics(t, [row])).toBe("x");
  expect(matchLyrics(t, [{ ...row, artistName: "Other" }])).toBeNull();
  expect(matchLyrics(t, [{ ...row, trackName: "Stop" }])).toBeNull();
  expect(matchLyrics(t, [{ ...row, plainLyrics: null }])).toBeNull();
  expect(lyricsKey(t)).toBe(lyricsKey({ a: "Splean", n: "Can't Stop" }));
});

test.describe("Тексты", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.route("**/*", (r) =>
      r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
    );
    await useImportedProfiles(page);
    await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  });

  test("top words, overlaps, songs and the word matrix", async ({
    page,
    request,
  }) => {
    const { playlists, people }: CollectionData = await (
      await request.get("/collection")
    ).json();
    const data = compareWords(
      new Map(
        playlists.map((p, i) => [
          p.id,
          people[i].tracks.map((t, j): WordTrack => ({
            ...t,
            words:
              p.slug === "ilya"
                ? { ночь: 2, ...(j === 0 && { маяк: 1 }) }
                : p.slug === "dasha"
                  ? { ночи: 1, river: 1, 사랑: 1 }
                  : { sky: 1 },
          })),
        ]),
      ),
    );
    await page.route("**/words", (r) => r.fulfill({ json: data }));
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/playlists/ilya");
    await page.getByRole("link", { name: "Топ слов" }).click();
    await expect(page).toHaveURL(/ilya\?view=words$/);
    await expect(page.locator(".m-nav").getByText("Тексты")).toHaveAttribute(
      "aria-current",
      "page",
    );
    const cloud = page.locator(".cloud-plot");
    await expect(cloud.locator("button")).toHaveCount(2);
    const lighthouse = cloud.getByRole("button", { name: "маяк" });
    await lighthouse.click();
    await expect(page.getByRole("dialog").locator(".m-song")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(lighthouse).toBeFocused();
    await page.getByRole("button", { name: "Перемешать слова" }).click();
    await expect(page.locator(".word-stats details")).toHaveCount(2);
    await page
      .locator(".word-stats summary")
      .filter({ hasText: "маяк" })
      .click();
    await expect(page.locator(".word-songs")).toContainText("1 раз в 1 песне");
    await expect(page.locator(".word-songs .m-song")).toHaveCount(1);
    await expect(page.locator(".word-ranking a")).toHaveCount(12);
    await expect(page.locator(".word-ranking a").first()).toContainText("Даша");
    await expect(page.locator(".heat")).toHaveCount(0);
    const matrix = page.locator(".m-nav").getByText("Матрица");
    const words = page.getByRole("button", { name: "Слова", exact: true });
    await matrix.click();
    await expect(page).toHaveURL(/matrix\?metric=words$/);
    await expect(words).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".heat .gloss")).toHaveText(["любовь"]);
    await expect(page.locator(".heat-row")).toHaveCount(5);
    await page
      .getByRole("button", { name: /^sky · Саша: .*в топ-10$/ })
      .click();
    await expect(page.locator(".inspect")).toContainText("sky · Саша");
    await expect(
      page.locator("main").evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).resolves.toBe(true);

    await page.goBack();
    await page.locator(".word-ranking a").first().click();
    await expect(page).toHaveURL(/ilya\/dasha\?view=words$/);
    await expect(cloud.locator("button")).toHaveCount(4);
    await expect(cloud.getByText("ночь")).toHaveAttribute("data-tone", "even");
    await expect(cloud.getByText("river")).toHaveAttribute(
      "data-tone",
      "second",
    );
    await cloud.getByText("river").click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.locator("summary")).toHaveCount(2);
    await expect(sheet.locator("summary").first()).toContainText("Илья · 0 из");
    await sheet.locator("summary").last().click();
    await expect(sheet.locator(".m-song").first()).toBeVisible();
    await page.keyboard.press("Escape");
    const chart = page.locator(".word-comparison");
    await expect(chart.locator("summary")).toHaveCount(4);
    await expect(chart.locator(".gloss")).toHaveText(["любовь"]);
    const river = chart.locator("details").filter({ hasText: "river" });
    await expect(river.locator(".word-bars > span")).toHaveText([
      "Илья0%",
      "Даша100%",
    ]);
    await river.locator("summary").click();
    await expect(river.locator(".word-songs").first()).toContainText(
      "Илья · 0 из",
    );
    await expect(river.locator(".m-song").first()).toBeVisible();
    await expect(page.locator(".heat")).toHaveCount(0);
    await page.locator(".swap").click();
    await expect(page).toHaveURL(/dasha\/ilya\?view=words$/);
    await expect(river.locator(".word-bars > span")).toHaveText([
      "Даша100%",
      "Илья0%",
    ]);
    await page.goto("/matches/ilya?with=dasha,sasha&view=words");
    await expect(page.locator(".word-stats")).toHaveCount(3);
    await expect(cloud).toHaveCount(0);
    await matrix.click();
    await expect(page).toHaveURL(/matrix\?metric=words&with=ilya,dasha,sasha$/);
    await page.reload();
    await expect(page.locator(".heat .col")).toHaveCount(3);
    await page
      .getByRole("link", { name: "Все плейлисты", exact: true })
      .click();
    await expect(page.locator(".heat .col")).toHaveCount(13);
    await page.getByRole("button", { name: "Треки", exact: true }).click();
    await expect(page.locator(".heat-row")).toHaveCount(13);
    await words.click();
    await expect(page.locator(".heat-row")).toHaveCount(5);
    await page.goBack();
    await page.goBack();
    await page.locator(".m-nav").getByText("Вкусы").click();
    await expect(page).toHaveURL(/with=dasha,sasha&view=taste$/);
  });

  test("missing lyrics and outages explain themselves", async ({ page }) => {
    let fail = true;
    await page.route("**/words", (r) =>
      fail
        ? r.fulfill({ status: 503, json: {} })
        : r.fulfill({ json: { profiles: {}, matrix: [], glosses: {} } }),
    );
    await page.goto("/matches/ilya?view=words");
    const retry = page.getByRole("button", { name: "Повторить" });
    await expect(retry).toBeVisible();
    fail = false;
    await retry.click();
    await expect(page.locator(".taste")).toContainText("не хватает текстов");
    await page.goto("/matches/matrix?metric=words");
    await expect(page.getByText(/Для матрицы нужны/)).toBeVisible();
    await expect(page.locator(".heat")).toHaveCount(0);
  });
});
