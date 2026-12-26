import { test, expect } from "@playwright/test";
import { load } from "../lib/storage";
import { compare } from "../lib/compare";

test("guests can browse and compare but cannot edit", async ({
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
  await page.goto("/");
  await expect(page.locator("li")).toHaveCount(people[0].tracks.length);
  await expect(page.locator("#tools")).toHaveCount(0);
  await expect(page.locator("body")).toHaveCSS("display", "grid");
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator("body")).toHaveCSS("display", "block");
  await page.fill("#q", "missing-track-123456789");
  await expect(page.locator("li")).toHaveCount(0);
  await page.getByText("Совпадения").click();
  await expect(page.locator("summary")).toHaveCount(3);
  await page.locator("summary").first().click();
  await expect(page.locator("li")).toHaveCount(compare(people).songs.length);
});
test("matches transliterated artists across song versions", () => {
  const result = compare([
    { name: "A", tracks: [{ id: "a", a: "Сплин", n: "Романс" }] },
    { name: "B", tracks: [{ id: "b", a: "Splean", n: "Romans - Live" }] },
  ]);
  expect(result.songs).toHaveLength(1);
  expect(result.similar[0][0].p).toBe(100);
});
