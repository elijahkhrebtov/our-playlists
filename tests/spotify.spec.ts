import { test, expect } from "@playwright/test";
import { fetchBatch, retryAfter } from "../lib/spotify";

test("Spotify maps ordered results, reuses tokens and respects Retry-After", async () => {
  const original = globalThis.fetch;
  const saved = process.env;
  process.env = {
    ...saved,
    SPOTIFY_CLIENT_ID: "fixture",
    SPOTIFY_CLIENT_SECRET: "fixture",
  };
  let calls = 0;
  try {
    globalThis.fetch = async (url, options) => {
      calls++;
      if (calls === 1) {
        expect(String(url)).toContain("accounts.spotify.com/api/token");
        return Response.json({ access_token: "token", expires_in: 3600 });
      }
      expect(new Headers(options?.headers).get("Authorization")).toBe(
        "Bearer token",
      );
      if (calls === 2)
        return Response.json({
          tracks: [
            {
              id: "one",
              duration_ms: 60000,
              artists: [
                { name: "Alpha", id: "a" },
                { name: "Beta", id: "b" },
              ],
              album: {
                name: "Album",
                images: [{ url: "https://example.org/art.jpg" }],
              },
            },
            null,
          ],
        });
      return new Response(null, {
        status: 429,
        headers: { "Retry-After": "120" },
      });
    };
    expect(await fetchBatch(["one", "two"])).toEqual({
      one: {
        al: "Album",
        img: "https://example.org/art.jpg",
        duration: 60000,
        credits: ["Alpha", "Beta"],
      },
      two: {},
    });
    await expect(fetchBatch(["three"])).rejects.toThrow("429");
    expect(retryAfter()).toBeGreaterThan(115);
    await expect(fetchBatch(["three"])).rejects.toThrow("cooldown");
    expect(calls).toBe(3);
  } finally {
    globalThis.fetch = original;
    process.env = saved;
  }
});
