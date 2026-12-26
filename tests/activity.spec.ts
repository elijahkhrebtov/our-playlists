import { test, expect } from "@playwright/test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import {
  signOut,
  signIn,
  account,
  activity,
  change,
  command,
} from "../db/activity";
import { sessions, entries, members, playlists, tracks } from "../db/schema";

test("Telegram links are stable and activity is private per category and author", async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client, { casing: "snake_case" });
    await migrate(db, { migrationsFolder: "drizzle" });
    const [m] = await db
      .insert(members)
      .values({ name: "A", telegram: "Author", position: 0 })
      .returning();
    const [{ id: playlistId }] = await db
      .insert(playlists)
      .values({ memberId: m.id, name: "List", position: 0 })
      .returning();
    const [{ id: trackId }, { id: other }] = await db
      .insert(tracks)
      .values(["A", "B"].map((title) => ({ title, artistCredit: "Artist" })))
      .returning();
    await db.insert(entries).values(
      [trackId, other].map((trackId, position) => ({
        trackId,
        playlistId,
        position,
      })),
    );
    const first = await signIn(db, { sub: "1", preferred_username: "author" });
    await signIn(db, {
      sub: "1",
      preferred_username: "renamed",
      name: "Новое имя",
    });
    const second = await signIn(db, { sub: "2", preferred_username: "Author" });
    const a = await account(db, first.token),
      b = await account(db, second.token);
    expect(await account(db, "1")).toBeUndefined();
    expect(a.playlistId).toBe(playlistId);
    expect(a.name).toBe("Новое имя");
    expect(b.playlistId).toBeNull();
    expect(await change(db, b, { type: "bulk", playlistId, value: true })).toBe(
      false,
    );
    expect(await change(db, b, { type: "listen", trackId, value: true })).toBe(
      false,
    );
    await change(db, a, { type: "listen", trackId, value: true });
    await change(db, a, { type: "bulk", playlistId, value: true });
    await change(db, a, { type: "like", trackId, value: true });
    for (const target of ["track", "playlist"] as const)
      await change(db, a, {
        type: "comment",
        target,
        id: target === "track" ? trackId : playlistId,
        body: "<b>text</b>",
        hidden: target === "track",
      });
    const self = await activity(db, a);
    expect(self.marks.find((x) => x.trackId === trackId)?.viaPlaylist).toBe(
      false,
    );
    expect(self.marks.find((x) => x.trackId === other)?.viaPlaylist).toBe(true);
    expect(self.notes).toHaveLength(2);
    expect(await activity(db, b)).toMatchObject({
      hearts: [],
      marks: [],
      notes: [],
    });
    const id = self.notes.find((n) => n.hidden)!.id;
    expect(
      await change(db, b, { type: "edit", id, body: "wrong", hidden: false }),
    ).toBe(false);
    expect(await change(db, b, { type: "delete", id })).toBe(false);
    await change(db, a, { type: "privacy", key: "publicLikes", value: true });
    expect(await activity(db)).toMatchObject({
      hearts: [{ mine: false }],
      marks: [],
      notes: [],
    });
    await change(db, a, {
      type: "privacy",
      key: "publicComments",
      value: true,
    });
    expect((await activity(db, b)).notes).toMatchObject([
      { playlistId, body: "<b>text</b>" },
    ]);
    await change(db, a, {
      type: "edit",
      id,
      body: "Исправлено",
      hidden: false,
    });
    expect((await activity(db)).notes).toHaveLength(2);
    await change(db, a, { type: "delete", id });
    await change(db, a, { type: "privacy", key: "publicListens", value: true });
    await change(db, a, { type: "bulk", playlistId, value: false });
    expect((await activity(db)).marks).toMatchObject([
      { trackId, viaPlaylist: false },
    ]);
    await change(db, a, { type: "bulk", playlistId, value: true });
    await change(db, a, { type: "listen", trackId: other, value: true });
    expect((await activity(db)).marks.every((x) => !x.viaPlaylist)).toBe(true);
    await signOut(db, first.token);
    expect(await account(db, first.token)).toBeUndefined();
    expect((await account(db, second.token)).id).toBe(b.id);
    await db.update(sessions).set({ expiresAt: new Date(0) });
    expect(await account(db, second.token)).toBeUndefined();
  } finally {
    await client.close();
  }
});

test("profile switches, listening and plain text comments on mobile", async ({
  page,
  baseURL,
}) => {
  const data = await (await page.request.get("/collection")).json();
  const client = new PGlite();
  try {
    const db = drizzle(client, { casing: "snake_case" });
    await migrate(db, { migrationsFolder: "drizzle" });
    const [m] = await db
      .insert(members)
      .values({ name: "Анна", telegram: "anna", position: 0 })
      .returning();
    const playlistId = data.playlists[0].id;
    await db
      .insert(playlists)
      .values({ id: playlistId, name: "Тест", memberId: m.id, position: 0 });
    const ids: string[] = Array.from(
      new Set<string>(
        data.people[0].tracks.map((t: { id: string }) => data.trackIds[t.id]),
      ),
    );
    await db
      .insert(tracks)
      .values(ids.map((id) => ({ id, title: "Тест", artistCredit: "Тест" })));
    await db
      .insert(entries)
      .values(
        ids.map((trackId, position) => ({ trackId, position, playlistId })),
      );
    const first = await signIn(db, {
      sub: "1",
      name: "Анна",
      preferred_username: "anna",
    });
    await page.context().addCookies([
      {
        name: "tg_session",
        value: first.token,
        domain: new URL(baseURL!).hostname,
        path: "/auth/telegram",
        httpOnly: true,
        sameSite: "Lax",
        expires: Math.floor(first.expires.getTime() / 1000),
      },
    ]);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.route("**/*", (r) =>
      r.request().url().startsWith(baseURL!) ? r.continue() : r.abort(),
    );
    await page.route("**/catalog?*", (r) => r.fulfill({ json: {} }));
    await page.route("**/auth/telegram/session", async (r) => {
      const cookies = await r.request().headerValue("cookie");
      const token = cookies?.match(/(?:^|; )tg_session=([^;]+)/)?.[1];
      const me = token ? await account(db, token) : undefined;
      if (r.request().method() === "GET")
        return r.fulfill({
          json: { ...(await activity(db, me)), enabled: true },
        });
      if (!me) return r.fulfill({ status: 401 });
      const c = command.parse(r.request().postDataJSON());
      expect(r.request().headers()["x-account"]).toBe(me.id);
      expect(await change(db, me, c)).toBe(true);
      return r.fulfill({ status: 204 });
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Справка" }).click();
    await expect(page.getByRole("dialog")).toContainText("В составе плейлиста");
    await page.keyboard.press("Escape");
    await page.getByTitle("Профиль и приватность").click();
    await expect(page.getByRole("switch")).toHaveCount(3);
    await page.getByRole("switch", { name: "Комментарии" }).click();
    await expect(
      page.getByRole("switch", { name: "Комментарии" }),
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await page.locator("aside .playlist-link").first().click();
    await expect(page).toHaveURL(/playlists\//);
    await expect(page.locator(".hero .mine")).toBeVisible();
    await expect(page.locator(".hero .owner")).toContainText("Анна");
    await page.reload();
    await page.getByText("Отметить весь плейлист", { exact: false }).click();
    await expect(
      page.getByText("Снять общую отметку", { exact: false }),
    ).toBeVisible();
    const done = page
      .locator("aside .playlist-item")
      .first()
      .getByText("Готово");
    await page.locator(".bottom").getByText("Плейлисты").click();
    await expect(done).toBeVisible();
    await page.setViewportSize({ width: 1080, height: 760 });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(done).toBeVisible();
    await page.setViewportSize({ width: 320, height: 740 });
    await page.locator("aside .playlist-link").first().click();
    await page.locator(".activity-icon").first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Прослушано", { exact: true }).click();
    await dialog.getByText("Нравится", { exact: true }).click();
    await dialog.getByRole("textbox").fill("<i>Мой текст</i>");
    await dialog.getByRole("checkbox").check();
    await dialog.getByText("Добавить").click();
    await expect(dialog.locator("article")).toContainText("<i>Мой текст</i>");
    await dialog.getByText("Изменить").click();
    await dialog.getByRole("textbox").fill("Другой текст");
    await dialog.getByText("Сохранить").click();
    await expect(dialog.locator("article")).toContainText("Другой текст");
    page.once("dialog", (d) => d.accept());
    await dialog.getByText("Удалить").click();
    await expect(dialog.locator("article")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByText("Снять общую отметку", { exact: false }).click();
    await expect(page.locator(".playlist-actions")).toContainText("1/");
    await expect(done).toHaveCount(0);
    await page.locator(".playlist-actions").getByText("Комментарии").click();
    await dialog.getByRole("textbox").fill("О плейлисте");
    await dialog.getByText("Добавить").click();
    await expect(dialog.locator("article")).toContainText("О плейлисте");
    const guest = await activity(db);
    expect(guest.notes).toMatchObject([{ playlistId, body: "О плейлисте" }]);
    expect(guest.hearts).toHaveLength(0);
    expect(guest.marks).toHaveLength(0);
    await page.keyboard.press("Escape");
    await signOut(db, first.token);
    await page.locator(".activity-icon").first().click();
    await dialog.getByRole("button", { name: "Прослушано" }).click();
    await expect(page.getByText(/Сеанс истёк/)).toBeVisible();
    await expect(page.locator(".hero .mine")).toHaveCount(0);
    await expect(page.locator(".track").first()).toBeVisible();
  } finally {
    await client.close();
  }
});
