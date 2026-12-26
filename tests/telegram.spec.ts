import { test, expect } from "@playwright/test";

for (const mode of ["mobile", "blocked popup", "desktop"])
  test(
    "Telegram login rejects an unrelated callback and leaves browsing available on " +
      mode,
    async ({ page, context, baseURL }) => {
      if (mode === "mobile")
        await page.setViewportSize({ width: 320, height: 680 });
      if (mode !== "desktop")
        await page.addInitScript(() => {
          window.open = () => null;
        });
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== baseURL) return route.abort();
        if (url.pathname !== "/auth/telegram") return route.continue();

        expect(url.searchParams.has("popup")).toBe(mode === "desktop");
        // Inspect the redirect without contacting Telegram.
        const start = await route.fetch({ maxRedirects: 0 });
        const auth = new URL(start.headers().location);
        expect(auth.origin + auth.pathname).toBe(
          "https://oauth.telegram.org/auth",
        );
        expect(auth.searchParams.get("redirect_uri")).toBe(
          baseURL + "/auth/telegram/callback",
        );
        expect(auth.searchParams.get("scope")).toBe("openid profile");
        expect(auth.searchParams.get("code_challenge_method")).toBe("S256");
        expect(auth.searchParams.get("code_challenge")).toHaveLength(43);
        expect(auth.searchParams.get("state")).toBeTruthy();
        await route.fulfill({
          status: 302,
          headers: {
            "set-cookie": start.headers()["set-cookie"],
            location: "/auth/telegram/callback?code=fixture&state=unrelated",
          },
        });
      });
      await page.goto("/");
      const login = page.getByRole("button", { name: "Войти через Telegram" });
      const popup = mode === "desktop" ? context.waitForEvent("page") : null;
      await login.click();
      const result = popup ? await popup : page;
      await expect(result.locator("body")).toContainText("Не удалось войти");
      if (!popup) await result.getByText("Вернуться к плейлистам").click();
      await expect(login).toBeVisible();
      await expect(page.locator("aside .playlist-link").first()).toBeVisible();
      expect(
        (await context.cookies()).some((c) => c.name === "tg_session"),
      ).toBe(false);
    },
  );
