import { useImportedProfiles } from "./profiles";
import { test, expect, type Page } from "@playwright/test";
import { load } from "../scripts/legacy";
import { compare } from "../lib/compare";

test("guests can browse and sort but cannot edit", async ({
  page,
  request,
  baseURL,
}) => {
  expect((await request.get("/edit")).status()).toBe(404);
  expect((await request.post("/member", { data: {} })).status()).toBe(405);
  const people = load();
  expect(await (await request.get("/state")).json()).toEqual(people);
  await page.route("**/*", (route) =>
    route.request().url().startsWith(baseURL!)
      ? route.continue()
      : route.abort(),
  );
  await page.route("**/catalog?*", (route) =>
    route.fulfill({ status: 503, json: { error: "offline" } }),
  );
  await useImportedProfiles(page);
  await page.goto("/");
  await expect(page).toHaveTitle("Фонотека");
  await expect(page.locator(".brand a")).toHaveText("Фонотека");
  await expect(page.locator("li")).toHaveCount(people[0].tracks.length);
  await expect(page.locator("li").first()).toContainText("Dark Horse");
  await expect(page.locator("aside .playlist-link")).toHaveCount(13);
  await expect(page.locator(".hero h1")).toHaveText("Max100");
  await expect(page.locator(".hero .owner")).toHaveAttribute(
    "href",
    "https://t.me/Nya1a",
  );
  await expect(page.locator("aside .match-link")).toBeVisible();
  await expect(page.getByText("Сохранить сборник в файл")).toHaveCount(0);
  await page.fill("#filter", "missing-track-123456789");
  await expect(page.locator(".track")).toHaveCount(0);
  await page.fill("#filter", "");
  await page.getByTitle("Сортировка").click();
  await page.getByRole("button", { name: "По названию" }).click();
  await expect(page.locator(".songinfo>span").first()).toHaveText(
    people[0].tracks
      .map((t) => t.n)
      .sort((a, b) => a.localeCompare(b, "ru"))[0],
  );
  await page.locator("aside .playlist-link").nth(2).click();
  await expect(page).toHaveURL(/playlists\/vitya$/);
  await expect(page.locator("h1")).toHaveText("Ulti100");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Ulti100");
});
test("matches transliterated artists across song versions", () => {
  const result = compare([
    { name: "A", tracks: [{ id: "a", a: "Сплин", n: "Романс" }] },
    { name: "B", tracks: [{ id: "b", a: "Splean", n: "Romans - Live" }] },
  ]);
  expect(result.songs).toHaveLength(1);
  expect(result.matrix[0][1].score).toBe(100);
});
test("Spotify details update the visible list while preserving the imported titles", async ({
  page,
  baseURL,
  request,
}) => {
  expect((await request.get("/catalog?q=invalid")).status()).toBe(400);
  expect(
    (await request.get("/catalog?q=0000000000000000000000")).status(),
  ).toBe(403);
  const t = load()[0].tracks[0];
  await page.route("**/*", (route) =>
    route.request().url().startsWith(baseURL!)
      ? route.continue()
      : route.abort(),
  );
  await page.route("**/catalog?*", (route) =>
    route.fulfill({
      json: {
        [t.sp!]: {
          credits: ["Alpha", "Beta"],
          al: "Verified album",
          img: "https://example.org/cover.jpg",
        },
      },
    }),
  );
  await useImportedProfiles(page);
  await page.goto("/");
  const row = page.locator("li").first();
  await expect(row).toContainText(t.n);
  await expect(row).toContainText("Alpha, Beta");
  await expect(row).toContainText("Verified album");
  await row.locator(".icon").click();
  await expect(page.locator(".popup a").first()).toHaveAttribute(
    "href",
    "https://open.spotify.com/track/" + t.sp,
  );
});
test("mobile themes, navigation, search and uninterrupted playback", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.route("**/*", (r) =>
    r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
  );
  await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  await mockSpotify(page);
  await useImportedProfiles(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass("dark");
  await page.locator("aside .theme").click();
  await page.getByRole("menuitem", { name: "Светлая" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass("light");
  await page.locator("aside .playlist-link").first().click();
  await expect(page.locator(".hero .cover")).toBeVisible();
  const picker = page.locator(".source-picker");
  await picker.getByText("YouTube").click();
  await page.reload();
  await expect(picker.getByText("YouTube")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await picker.getByText("Spotify").click();
  await page.locator(".primary").click();
  await expect(page.locator("footer iframe")).toBeVisible();
  await expect(page.locator(".progress")).toContainText("3:19");
  await page.getByTitle("Открыть плеер").click();
  await page.getByTitle("Очередь", { exact: true }).click();
  await page.locator(".queue-item").nth(1).click();
  await expect(page.locator(".now")).toContainText("Crow Song");
  await page.getByTitle("Свернуть", { exact: true }).click();
  await page.locator(".bottom").getByText("Поиск").click();
  await page.fill("#global", "Nickelback");
  await expect(page.locator(".search-page .track").first()).toBeVisible();
  await expect(page.locator(".now")).toContainText("Crow Song");
  await expect(page.locator("footer iframe")).toBeVisible();
  await page.getByTitle("Открыть плеер").click();
  await page.getByTitle("Приостановить").click();
  await expect(page.getByTitle("Воспроизвести")).toBeVisible();
  await page.getByTitle("Свернуть", { exact: true }).click();
  await page.locator(".bottom").getByText("Плейлисты").click();
  await page.locator("aside .playlist-link").last().click();
  await expect(page.locator(".hero .owner")).toHaveText("Илья");
  await expect(
    page.locator('.hero a[title="Открыть в Spotify"]'),
  ).toHaveAttribute("href", /5gf2Y5sqm6vwypLkxCbbxB/);
});

async function mockSpotify(page: Page) {
  await page.route("**/embed/iframe-api/v1", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `
window.onSpotifyIframeApiReady({createController(node,opts,cb){
 const frame=document.createElement('iframe')
 frame.title='Spotify'
 frame.height=opts.height
 node.replaceWith(frame)
 let paused=true
 const handlers={}
 function update(){handlers.playback_update({data:{position:1000,duration:199000,isPaused:paused}})}
 cb({addListener(name,fn){handlers[name]=fn},play(){paused=false;update()},pause(){paused=true;update()},togglePlay(){paused=!paused;update()},seek(){}})
 handlers.ready()
}})`,
    }),
  );
}

test("volume is available from the mini player and follows playback across layouts", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await page.route("**/*", (r) =>
    r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
  );
  await useImportedProfiles(page);
  await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  await mockSpotify(page);
  await page.route("**/yt?*", (r) => r.fulfill({ json: { id: "video" } }));
  await page.route("**/iframe_api", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `
window.YT = { Player: class {
  constructor(node, options) {
    this.node = node
    options.events.onReady({target: this})
  }
  setVolume(value) { this.node.dataset.volume = value }
  playVideo() {}
  destroy() {}
}}
window.onYouTubeIframeAPIReady()`,
    }),
  );
  await page.goto("/");
  await page.locator("aside .playlist-link").first().click();
  await page.locator(".hero .primary").click();
  await expect(page.locator("footer iframe")).toBeVisible();
  const speaker = page.getByRole("button", { name: "Громкость", exact: true });
  await speaker.click();
  await expect(page.getByRole("dialog")).toContainText("на устройстве");
  await page.getByRole("slider", { name: "Громкость YouTube" }).fill("37");
  await expect(page.locator("footer iframe")).toBeVisible();
  await page.getByRole("button", { name: "Начать заново на YouTube" }).click();
  const video = page.locator(".video > div");
  await expect(video).toHaveAttribute("data-volume", "37");
  await speaker.click();
  const slider = page.getByRole("slider", { name: "Громкость", exact: true });
  await slider.press("ArrowRight");
  await expect(video).toHaveAttribute("data-volume", "38");
  await page.getByTitle("Выключить звук").click();
  await expect(video).toHaveAttribute("data-volume", "0");
  await page.getByTitle("Включить звук").click();
  await expect(video).toHaveAttribute("data-volume", "38");
  await page.keyboard.press("Escape");
  await page.getByTitle("Открыть плеер").click();
  await expect(slider).toHaveValue("38");
  await page.getByTitle("Свернуть", { exact: true }).click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await slider.fill("25");
  await page.getByTitle("Дальше").click();
  await expect(video).toHaveAttribute("data-volume", "25");
  await page.reload();
  await expect(slider).toHaveValue("25");
  await page.getByTitle("Выключить звук").click();
  await page.reload();
  await page.getByTitle("Включить звук").click();
  await expect(slider).toHaveValue("25");
});

test("profile follows shared recordings to each playlist and only lists my activity", async ({
  page,
  baseURL,
}) => {
  const library = await (await page.request.get("/collection")).json();
  const first = library.people[0].tracks[0];
  const last = library.people[1].tracks.at(-1);
  const trackId = library.trackIds[first.id];
  library.trackIds[last.id] = trackId;
  first.n = last.n = "ОченьДлинноеНазвание".repeat(6);
  library.playlists[1].title = "Длинный плейлист ".repeat(6);
  const mine = { name: "Анна", mine: true, trackId };
  const other = { name: "Михаил", mine: false, trackId };
  const notes = Array.from({ length: 12 }, (_, i) => ({
    ...other,
    id: String(i),
    body: "Чужой комментарий " + i,
  }));
  notes.push({ ...mine, id: "mine", body: "Мой комментарий" });
  let signedIn = true;
  await page.route("**/*", (r) =>
    r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
  );
  await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  await page.route("**/collection", (r) => r.fulfill({ json: library }));
  await page.route("**/auth/telegram/session", (r) => {
    if (r.request().method() === "DELETE") {
      signedIn = false;
      return r.fulfill({ status: 204 });
    }
    return r.fulfill({
      json: {
        enabled: true,
        profiles: [],
        exceptions: [],
        me: signedIn
          ? { name: mine.name, id: "me", playlistId: library.playlists[0].id }
          : null,
        hearts: signedIn ? [mine, other] : [other],
        marks: signedIn ? [mine, other] : [other],
        notes: signedIn ? notes : [],
      },
    });
  });
  await mockSpotify(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/playlists/" + library.playlists[0].slug);
  await page.locator(".primary").click();
  await expect(page.locator("footer iframe")).toBeVisible();
  await page.locator(".bottom").getByText("Профиль").click();
  await expect(page.locator(".listen-total strong")).toHaveText("1");
  await expect(page.locator(".profile-items li")).toHaveCount(1);
  await expect(page.locator("footer iframe")).toBeVisible();
  await expect(page.locator("footer .now")).toContainText(first.n);
  expect(
    await page
      .locator("main")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  const second = page.locator(".activity-places a").nth(1);
  await expect(second).toHaveAttribute(
    "href",
    "/playlists/" + library.playlists[1].slug + "#track-" + last.id,
  );
  await second.click();
  await expect(page.locator(".track[data-linked]")).toBeInViewport();
  await page.goBack();
  await page.getByRole("link", { name: "1 комментарий" }).click();
  await expect(page.locator(".profile-items")).not.toContainText(
    "Чужой комментарий",
  );
  await second.click();
  await expect(page.locator("article[data-linked]")).toBeInViewport();
  await expect(page.locator("article[data-linked]")).toContainText(
    "Мой комментарий",
  );
  await page.goBack();
  await expect(page.locator(".comment-body")).toHaveText("Мой комментарий");
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page.locator("main")).toContainText("Войдите, чтобы увидеть");
  await expect(page.locator(".profile-items")).toHaveCount(0);
});

test("accent and New Year decorations persist across theme menus and expire independently", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.clock.setFixedTime(new Date("2026-12-31T12:00:00"));
  await page.emulateMedia({ colorScheme: "light" });
  await page.route("**/*", (r) =>
    r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
  );
  await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
  await useImportedProfiles(page);
  await page.goto("/");
  const html = page.locator("html");
  const snow = page.locator(".snowfall");
  const tree = page.locator(".new-year");
  const menu = page.getByRole("button", { name: "Тема оформления" });
  const decor = page.getByRole("menuitemcheckbox", {
    name: "Новогодний декор",
  });
  await expect(html).toHaveAttribute("data-accent", "purple");
  await expect(tree).toBeVisible();
  await expect(snow).toBeVisible();
  await expect(snow).toHaveCSS("pointer-events", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(snow).toBeHidden();
  await expect(tree).toBeVisible();
  await menu.click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(4);
  await page.getByRole("menuitemradio", { name: "Синий" }).click();
  await expect(html).toHaveAttribute("data-accent", "blue");
  await decor.click();
  await expect(tree).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Тёмная" }).click();
  await page.locator("aside .playlist-link").first().click();
  await page.reload();
  await expect(html).toHaveClass("dark");
  await expect(page.locator(".primary").first()).toHaveCSS(
    "background-color",
    "rgb(25, 97, 203)",
  );
  await menu.click();
  await expect(
    page.getByRole("menuitemradio", { name: "Синий" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(decor).toHaveAttribute("aria-checked", "false");
  await decor.click();
  await page.keyboard.press("Escape");
  await page.clock.setFixedTime(new Date("2027-01-11T12:00:00"));
  await page.reload();
  await menu.click();
  await expect(decor).toHaveCount(0);
  await expect(snow).toHaveCount(0);
  await expect(html).toHaveAttribute("data-accent", "blue");
});
