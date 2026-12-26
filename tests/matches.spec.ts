import { useImportedProfiles } from "./profiles";
import { expect, test } from "@playwright/test";
import { compare, within } from "../lib/compare";
import { load } from "../scripts/legacy";
import { band, songKey } from "../lib/music";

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
