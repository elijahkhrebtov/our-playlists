import { useImportedProfiles } from "./profiles";
import { expect, test } from "@playwright/test";
import { averageTaste, type TasteTrack } from "../lib/taste";
import { matchFeatures } from "../lib/reccobeats";
import { compare, compareTaste, within } from "../lib/compare";
import { load } from "../scripts/legacy";
import { band, songKey, type CollectionData } from "../lib/music";

test("collection, pair and subgroup counts match the imported snapshot", () => {
  const people = load(),
    m = compare(people);
  expect([m.songs.length, m.artists.length, m.pairs.length]).toEqual([
    92, 209, 78,
  ]);
  expect(m.pairs.filter((r) => !r.songs)).toHaveLength(35);
  expect(m.pairs.filter((r) => !r.artists)).toHaveLength(5);
  expect(m.stats[12]).toMatchObject({
    shared: 4,
    unique: 121,
    bands: 22,
    artistTotal: 100,
  });
  expect(m.matrix[12][1]).toMatchObject({ songs: 3, artists: 13 });
  for (const { a, b, score, songs, artists } of m.pairs) {
    expect(m.matrix[b][a]).toMatchObject({ score, songs, artists });
    expect(within(m.songs, [a, b])).toHaveLength(songs);
    expect(within(m.artists, [a, b])).toHaveLength(artists);
    const left = people[a].tracks;
    const { discover } = m.differences(a, b);
    expect(
      discover.every(
        (t) =>
          left.some((x) => band(x.a) === band(t.a)) &&
          !left.some((x) => songKey(x) === songKey(t)),
      ),
    ).toBe(true);
  }
  expect(within(m.songs, [12, 1, 4, 7], 4).map((g) => g.track.n)).toEqual([
    "Спокойная ночь",
  ]);
});
test("multiple versions in a single playlist count once", () => {
  const tracks = [
    { id: "1", a: "Muse", n: "Time" },
    { id: "2", a: "Muse", n: "Time - Remastered" },
  ];
  const result = compare([
    { name: "A", tracks },
    { name: "B", tracks: [tracks[0]] },
    { name: "C", tracks: [] },
  ]);
  expect(result.songs).toHaveLength(1);
  expect(result.matrix[0][1].songs).toBe(1);
  expect(result.matrix[0][2].score).toBe(0);
  expect(result.stats[0].unique).toBe(0);
});

test.describe("Совпадения", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.route("**/*", (r) =>
      r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
    );
    await useImportedProfiles(page);
    await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  });
  test("musical profiles, group selection and a symmetric taste matrix", async ({
    page,
    request,
  }) => {
    const { playlists, people }: CollectionData = await (
      await request.get("/collection")
    ).json();
    const data = compareTaste(
      new Map(
        playlists.map((p, i) => [
          p.id,
          people[i].tracks.map((t, j) => ({
            ...t,
            features: {
              energy: 0.1 + i * 0.05,
              valence: (j % 5) / 5,
              tempo: 100 + i,
              danceability: 0.5,
              acousticness: 0.2,
              instrumentalness: 0.2,
              speechiness: 0.1,
            },
          })),
        ]),
      ),
    );
    await page.route("**/taste", (r) => r.fulfill({ json: data }));
    await page.setViewportSize({ width: 320, height: 710 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/playlists/ilya");
    await page.getByRole("link", { name: "Музыкальный профиль" }).click();
    await expect(page.locator(".taste-ranking a")).toHaveCount(12);
    await expect(page.locator(".taste-key")).toContainText("125 из 125");
    await expect(page.locator(".taste-highlights .m-song")).toHaveCount(2);
    await expect(page.locator(".taste-key")).toContainText("12 плейлистов");
    await expect(page.locator(".taste-radar circle")).toHaveCount(14);
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(2);
    await expect(
      page.locator(".taste-measures > div").first().locator("b").last(),
    ).toContainText("38%");
    await expect(
      page.getByText(/Средняя совместимость с остальными/),
    ).toBeVisible();
    const average = page.getByRole("button", {
      name: "На графике · Среднее по остальным",
    });
    await average.click();
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(1);
    await average.click();
    await expect(page.locator(".taste-radar polygon[clip-path]")).toHaveCount(
      1,
    );
    for (const label of ["Энергичность", "Настроение", "Ритмичность"]) {
      await expect(page.locator(".taste-radar").getByText(label)).toBeVisible();
      await expect(
        page.locator(".taste-measures").getByText(label),
      ).toBeVisible();
    }
    await page.getByRole("button", { name: "Карта настроения" }).click();
    await expect(page.locator(".taste-map .inspect")).toContainText(
      /Энергичность.*Настроение/,
    );
    await expect(page.locator(".taste-plot button")).toHaveCount(13);
    await page.getByRole("button", { name: "Рейтинг", exact: true }).click();
    await page.locator(".taste-ranking a").filter({ hasText: "Даша" }).click();
    await expect(page).toHaveURL(/matches\/ilya\/dasha\?view=taste$/);
    const score = await page.locator(".taste-score strong").innerText();
    await expect(average).toHaveCount(0);
    await expect(page.locator(".taste-score")).toContainText("0 общих треков");
    await expect(page.locator(".taste .m-row")).toHaveCount(5);
    await page.reload();
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(2);
    await expect(page.locator(".taste-radar")).toHaveCount(1);
    await expect(page.locator('.taste-radar circle[fill="none"]')).toHaveCount(7);
    await expect(page.locator(".taste-radar polygon[clip-path]")).toHaveCount(
      1,
    );
    const toggle = page.getByRole("button", { name: "На графике · Даша" });
    await toggle.click();
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(1);
    await toggle.click();
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(2);
    await expect(page.locator(".taste-score strong")).toHaveText(score);
    await page.locator(".swap").click();
    await expect(page).toHaveURL(/matches\/dasha\/ilya\?view=taste$/);
    await expect(page.locator(".taste-score strong")).toHaveText(score);
    await page.goBack();
    await expect(page).toHaveURL(/matches\/ilya\/dasha\?view=taste$/);
    await expect(
      page.locator("main").evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).resolves.toBe(true);
    await page.getByRole("button", { name: "Сравнить с" }).click();
    await page
      .locator(".picker-items .queue-item")
      .filter({ hasText: "Саша" })
      .click();
    await page.getByRole("button", { name: "Сравнить · 2" }).click();
    await expect(page).toHaveURL(/with=dasha,sasha&view=taste/);
    await page.reload();
    await expect(page.locator(".taste-ranking a")).toHaveCount(2);
    await expect(page.locator(".taste-radar")).toHaveCount(1);
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(3);
    await page.getByRole("button", { name: "На графике · Саша" }).click();
    await expect(page.locator(".taste-radar polygon[clip-path]")).toHaveCount(
      1,
    );
    await expect(page.locator(".taste-ranking a")).toHaveCount(2);
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator(".m-nav").getByText("Матрица").click();
    await page.getByRole("button", { name: "Вкусы", exact: true }).click();
    await page
      .getByRole("button", { name: "Илья × Даша · Вкусы: " + score })
      .click();
    await page.locator(".inspect").click();
    await expect(page).toHaveURL(/matches\/ilya\/dasha\?view=taste$/);
    await expect(page.locator(".taste-score strong")).toHaveText(score);
    await page.locator(".m-nav").getByText("Сравнение").click();
    await expect(page).toHaveURL(/matches\/ilya\/dasha$/);
    await expect(page.locator(".no-results")).toHaveText("Общих треков нет");
  });
  test("taste outages leave artist and track comparisons usable", async ({
    page,
  }) => {
    await page.route("**/taste", (r) => r.fulfill({ status: 503, json: {} }));
    await page.goto("/matches/ilya?view=taste");
    await expect(page.getByText("Повторить")).toBeVisible();
    await page.route("**/taste", (r) =>
      r.fulfill({ json: { profiles: {}, pairs: {} } }),
    );
    await page.getByText("Повторить").click();
    await expect(page.locator(".taste")).toContainText("Недостаточно данных");
    await expect(page.locator(".taste-ranking strong").first()).toHaveText("—");
    await page.locator(".m-nav").getByText("Сравнение").click();
    await expect(page.locator(".ranking a")).toHaveCount(12);
  });
  test("overview, filtered songs, artist drilldown and matrix deep link", async ({
    page,
  }) => {
    await page.goto("/matches");
    await expect(page.locator(".stat-banner strong")).toHaveText([
      "13",
      "1 542",
      "92",
      "209",
    ]);
    await page.getByText("Все 92").click();
    await page.getByRole("button", { name: "4+" }).click();
    await expect(page.locator(".m-row")).toHaveCount(2);
    await page.locator(".artist-stats summary").first().click();
    await expect(
      page.locator("details[open] .artist-tracks section"),
    ).toHaveCount(8);
    await page.getByRole("link", { name: "Матрица" }).click();
    await page.getByRole("button", { name: "Треки", exact: true }).click();
    await page
      .getByRole("button", { name: "Илья × Саша · Треки: 3", exact: true })
      .click();
    await page.locator(".inspect").click();
    await expect(page).toHaveURL(/matches\/ilya\/sasha$/);
    await expect(page.locator(".m-row")).toHaveCount(3);
    await page.getByText("Различия", { exact: true }).click();
    await expect(page.locator(".overlap strong")).toHaveText([
      "122",
      "3",
      "297",
    ]);
    await page.getByText("Что послушать", { exact: true }).click();
    await expect(page.locator(".m-row").first()).toBeVisible();
    await page.locator(".swap").click();
    await expect(page).toHaveURL(/matches\/sasha\/ilya$/);
  });
  test("a pair with shared artists but no shared tracks stays useful", async ({
    page,
  }) => {
    await page.goto("/matches/ilya/dasha");
    await expect(page.locator(".no-results")).toHaveText("Общих треков нет");
    await page.getByRole("button", { name: "Общие исполнители · 7" }).click();
    await expect(page.locator(".artist-stats details")).toHaveCount(7);
    await page.reload();
    await expect(page.locator(".artist-stats details")).toHaveCount(7);
  });
  test("mobile playlist filter and matching track jump", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/playlists/ilya");
    await page.locator(".match-filter").click();
    await page.getByRole("menuitem", { name: "С совпадениями" }).click();
    await expect(page.locator(".track")).toHaveCount(4);
    await page
      .locator(".track")
      .filter({ hasText: "Спокойная ночь" })
      .locator(".stack-button")
      .click();
    await expect(page.locator(".sheet .queue-item")).toHaveCount(3);
    await page
      .locator(".sheet .queue-item")
      .filter({ hasText: "Саша" })
      .click();
    await expect(page).toHaveURL(/playlists\/sasha#track-/);
    await expect(page.locator(".track[data-linked]")).toContainText(
      "Спокойная ночь",
    );
    await expect(page.locator(".track[data-linked]")).toBeInViewport();
  });
  test("choose a primary playlist, compare multiple people and persist the link", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/matches/timur");
    await page.getByRole("button", { name: "Основной плейлист" }).click();
    await page.fill(".m-input", "Илья");
    await page.locator(".picker-items .queue-item").click();
    await expect(page.locator(".m-summary strong")).toHaveText([
      "4",
      "22",
      "121",
    ]);
    await expect(page.locator(".ranking a")).toHaveCount(12);
    await page.getByRole("button", { name: "Сравнить с" }).click();
    for (const name of ["Саша", "Сева", "Полина"])
      await page
        .locator(".picker-items .queue-item")
        .filter({ hasText: name })
        .click();
    await page.getByRole("button", { name: "Сравнить · 3" }).click();
    await expect(page).toHaveURL(/matches\/ilya\?with=sasha,seva,polina/);
    await page.reload();
    await page.getByRole("button", { name: "У всех", exact: true }).click();
    await expect(page).toHaveURL(/mode=all/);
    await page.reload();
    await expect(page.locator(".m-row")).toHaveCount(1);
    await expect(page.locator(".m-row")).toContainText("Спокойная ночь");
    await page.locator(".m-nav").getByText("Обзор").click();
    await page.locator(".m-nav").getByText("Сравнение").click();
    await expect(page).toHaveURL(/matches\/ilya$/);
  });
});

test("taste compares distributions independently of song and artist overlap", () => {
  const rows = (name: string, energies: number[]) =>
    energies.map((energy, i) => ({
      id: name + i,
      n: "Song " + i,
      a: name,
      features: {
        energy,
        valence: 0.4,
        danceability: 0.6,
        acousticness: 0.5,
        tempo: 120,
        instrumentalness: 0,
        speechiness: 0.1,
      },
    }));
  const first = rows("one", [0, 0, 0, 1, 1, 1]);
  const other = rows("two", [1, 1, 1, 0, 0, 0]);
  const flat = rows("three", Array(6).fill(0.5));
  const copy = {
    ...first[0],
    id: "edition",
    n: "Song 0 - Live",
    features: flat[0].features,
  };
  const result = compareTaste(
    new Map<string, TasteTrack[]>([
      ["a", [{ ...first[0], features: null }, ...first, copy]],
      ["b", other],
      ["c", flat],
      ["empty", []],
      ["tiny", first.slice(0, 4)],
      [
        "partial",
        [
          ...first,
          ...rows("missing", Array(7).fill(0.5)).map((t) => ({
            ...t,
            features: null,
          })),
        ],
      ],
      ["shared", [copy, ...flat]],
    ]),
  );
  expect(result.profiles.a).toMatchObject({
    covered: 6,
    total: 6,
    summary: { values: { energy: 0.5 } },
  });
  expect(result.pairs.a.b.score).toBe(100);
  expect(result.pairs.a.c.score).toBe(80);
  expect(result.pairs.c.a.score).toBe(80);
  expect(result.pairs.a.b.picks).toHaveLength(5);
  expect(result.pairs.a.shared.picks).not.toContain("edition");
  expect(result.profiles.c.summary?.diversity).toBeCloseTo(0);
  for (const key of ["empty", "tiny", "partial"]) {
    expect(result.profiles[key].summary).toBeNull();
    expect(result.pairs.a[key]).toBeUndefined();
  }
});

test("taste average weights each other eligible playlist once", () => {
  const list = (n: number, energy: number, tempo: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: String(i),
      a: "Artist",
      n: "Track " + i,
      features: {
        energy,
        tempo,
        acousticness: 0,
        valence: 0.5,
        danceability: 0.4,
        instrumentalness: 0,
        speechiness: 0,
      },
    }));
  const data = compareTaste(
    new Map([
      ["selected", list(6, 1, 180)],
      ["short", list(5, 0, 80)],
      ["long", list(100, 0.5, 140)],
      ["insufficient", list(2, 1, 200)],
    ]),
  );
  const average = averageTaste(data, "selected");
  expect(average).toMatchObject({
    count: 2,
    values: { energy: 0.25, tempo: 110 },
  });
  expect(average?.diversity).toBeCloseTo(0);
  expect(averageTaste(data, "long")?.values.energy).toBe(0.5);
  expect(averageTaste(data, "insufficient")).toBeNull();
  expect(
    averageTaste(
      { ...data, profiles: { selected: data.profiles.selected } },
      "selected",
    ),
  ).toBeNull();
});

test("audio features require valid measurements and unambiguous recordings", () => {
  const id = "A".repeat(22);
  const track = { trackId: "one", spotify: id, isrc: "abc123" };
  const feature = {
    href: "https://open.spotify.com/track/" + id,
    isrc: "ABC123",
    energy: 0.75,
    valence: 0.6,
    danceability: 0.4,
    acousticness: 0,
    tempo: 140,
    instrumentalness: 0,
    speechiness: 0,
  };
  const fallback = { ...feature, href: null };
  expect(
    matchFeatures([track], [fallback, feature]).get("one")?.matchedBy,
  ).toBe("spotify");
  expect(
    matchFeatures([track], [fallback, fallback]).get("one")?.matchedBy,
  ).toBe("isrc");
  for (const records of [
    [{ ...feature, tempo: 0 }],
    [{ ...feature, valence: 1.1 }],
    [{ ...feature, energy: null }],
    [fallback, { ...fallback, tempo: 75 }],
    [{ ...feature, isrc: "different" }],
  ]) {
    expect(matchFeatures([track], records).size).toBe(0);
  }
});
