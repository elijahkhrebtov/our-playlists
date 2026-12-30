import { useImportedProfiles } from "./profiles";
import { expect, test } from "@playwright/test";
import { averageTaste, type TasteTrack } from "../lib/taste";
import { matchFeatures } from "../lib/reccobeats";
import {
  averageGenres,
  type Classification,
  type Genre,
  type GenreTrack,
} from "../lib/genres";
import { byAlbum, byRecording, bySong } from "../scripts/genre-match";
import { compare, compareTaste, compareGenres, within } from "../lib/compare";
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

const classified = (...genres: Genre[]): Classification => ({
  source: "musicbrainz",
  confidence: "high",
  tags: genres.map((genre) => ({ genre, name: genre })),
});

test("genre matches require corroborating credits and reject ambiguous labels", () => {
  const t = {
    a: "Auktyon",
    n: "Дорога",
    isrc: "AAABB0100001",
    album: "Птица",
    id: "track",
  };
  const recording = {
    isrcs: [t.isrc],
    title: t.n,
    "artist-credit": [{ artist: { name: "Аукцыон" } }],
    tags: [
      { name: "rock", count: 8 },
      { name: "alternative rock", count: 4 },
      { name: "metal", count: 1 },
      { name: "pop", count: -1 },
      { name: "1990s", count: 12 },
    ],
  };
  expect(byRecording(t, [recording])?.tags).toEqual([
    { name: "rock", genre: "rock" },
    { name: "alternative rock", genre: "alternative" },
  ]);
  expect(byRecording({ ...t, isrc: "OTHER" }, [recording])).toBeNull();
  expect(byRecording({ ...t, n: "Иначе" }, [recording])).toBeNull();
  const dz = {
    artist: t.a,
    title: t.n,
    album: t.album,
    genres: ["Alternative", "Indie Rock"],
  };
  expect(byAlbum(t, dz)).toMatchObject({ source: "deezer", confidence: "low" });
  expect(byAlbum(t, { ...dz, artist: "Другая группа" })).toBeNull();
  expect(byAlbum(t, { ...dz, album: "Best of 1993" })).toBeNull();
  expect(byAlbum(t, { ...dz, genres: ["Films/Games", "Rock"] })).toBeNull();
  const song = { artistName: t.a, trackName: t.n, primaryGenreName: "Rock" };
  expect(bySong(t, [{ ...song, primaryGenreName: "Soundtrack" }])).toBeNull();
  expect(bySong(t, [song, { ...song, primaryGenreName: "Pop" }])).toBeNull();
  expect(
    bySong(t, [
      { ...song, collectionName: t.album },
      { ...song, primaryGenreName: "Pop" },
    ]),
  ).toMatchObject({ source: "itunes", tags: [{ genre: "rock" }] });
});

test("genre shares split a composition once and separate zero overlap from missing data", () => {
  const list = (genre: Genre, size = 5): GenreTrack[] =>
    Array.from({ length: size }, (_, i) => ({
      id: String(i),
      a: "Band",
      n: "Song " + i,
      classification: classified(genre),
    }));
  const mixed = list("rock");
  mixed[0].classification = classified("rock", "rock", "pop");
  mixed.unshift({
    ...mixed[0],
    id: "remaster",
    n: "Song 0 - Remastered",
    classification: {
      ...classified("jazz"),
      confidence: "low",
      source: "deezer",
    },
  });
  const partial = list("rock", 11);
  partial.slice(5).forEach((t) => (t.classification = null));
  const data = compareGenres(
    new Map([
      ["mixed", mixed],
      ["rock", list("rock", 20)],
      ["pop", list("pop")],
      ["short", list("rock", 4)],
      ["partial", partial],
    ]),
  );
  expect(data.profiles.mixed).toMatchObject({ total: 5, covered: 5 });
  expect(data.profiles.mixed.shares?.rock).toBeCloseTo(0.9);
  expect(data.profiles.mixed.shares?.pop).toBeCloseTo(0.1);
  expect(data.pairs.mixed.rock.score).toBe(90);
  expect(data.pairs.rock.mixed).toEqual(data.pairs.mixed.rock);
  expect(data.pairs.pop.rock.score).toBe(0);
  expect(data.pairs.short).toEqual({});
  expect(data.profiles.partial.shares).toBeNull();
  expect(averageGenres(data, "short")).toBeNull();
  const average = averageGenres(data, "mixed")!;
  expect(average.count).toBe(2);
  expect(average.values.rock).toBeCloseTo(0.5);
  expect(average.values.pop).toBeCloseTo(0.5);
});

test.describe("Совпадения", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.route("**/*", (r) =>
      r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
    );
    await useImportedProfiles(page);
    await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  });
  test("genres preserve selection, sources, averages and symmetric matrix links", async ({
    page,
    request,
  }) => {
    const { playlists, people }: CollectionData = await (
      await request.get("/collection")
    ).json();
    const data = compareGenres(
      new Map(
        playlists.map((p, i) => [
          p.id,
          people[i].tracks.map((t, j) => {
            const classification = classified(
              p.slug === "ilya" ? "rock" : "pop",
            );
            if (p.slug === "ilya" && j === 0)
              classification.tags.push({ genre: "rock", name: "hard rock" });
            return { ...t, classification };
          }),
        ]),
      ),
    );
    await page.route("**/genres", (r) => r.fulfill({ json: data }));
    await page.route("**/taste", (r) => r.fulfill({ status: 503, json: {} }));
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/matches/ilya?view=taste");
    await page.getByRole("link", { name: "Жанры", exact: true }).click();
    await expect(page).toHaveURL(/ilya\?view=genres$/);
    await expect(page.locator(".taste-key")).toContainText("12 плейлистов");
    await expect(page.locator(".taste-radar circle")).toHaveCount(22);
    await expect(page.locator(".taste-ranking a")).toHaveCount(12);
    await page.locator(".genre-family summary").first().click();
    await expect(page.locator(".genre-tags").first()).toContainText(
      "MusicBrainz",
    );
    await page
      .getByRole("combobox", { name: "Тег · Рок" })
      .selectOption("hard rock");
    await expect(page.locator(".genre-family .m-song")).toHaveCount(1);
    await expect(page.locator(".genre-tags")).toContainText("hard rock");
    await page.locator(".taste-ranking a").filter({ hasText: "Даша" }).click();
    await expect(page.locator(".taste-score strong")).toHaveText("0%");
    await page.locator(".swap").click();
    await expect(page).toHaveURL(/dasha\/ilya\?view=genres$/);
    await page.goBack();
    await expect(page).toHaveURL(/ilya\/dasha\?view=genres$/);
    await page.getByRole("button", { name: "Сравнить с" }).click();
    await page
      .locator(".picker-items .queue-item")
      .filter({ hasText: "Саша" })
      .click();
    await page.getByRole("button", { name: "Сравнить · 2" }).click();
    await expect(page).toHaveURL(/with=dasha,sasha&view=genres/);
    await page.reload();
    await expect(page.locator(".taste-ranking a")).toHaveCount(2);
    await expect(
      page.locator(".taste-radar polygon[stroke-width]"),
    ).toHaveCount(3);
    await page.getByRole("button", { name: "На графике · Саша" }).click();
    await expect(page.locator(".taste-radar polygon[clip-path]")).toHaveCount(
      1,
    );
    await expect(
      page.locator("main").evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).resolves.toBe(true);
    await page.locator(".m-nav").getByText("Матрица").click();
    await page.getByRole("button", { name: "Жанры", exact: true }).click();
    await page.getByRole("button", { name: "Илья × Даша · Жанры: 0%" }).click();
    await page.locator(".inspect").click();
    await expect(page).toHaveURL(/ilya\/dasha\?view=genres$/);
    await expect(page.locator(".taste-score strong")).toHaveText("0%");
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
    await expect(page.locator('.taste-radar circle[fill="none"]')).toHaveCount(
      7,
    );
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
