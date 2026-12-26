import { z } from "zod";
import type { Meta } from "./music";

const credentials = z.object({
  access_token: z.string(),
  expires_in: z.number(),
});
const response = z.object({
  tracks: z.array(
    z
      .object({
        id: z.string(),
        duration_ms: z.number(),
        artists: z.array(
          z.object({ name: z.string(), id: z.string().nullable() }),
        ),
        album: z.object({
          name: z.string(),
          images: z.array(z.object({ url: z.url() })),
        }),
      })
      .nullable(),
  ),
});

let token: { value: string; expires: number } | undefined;
let blockedUntil = 0;
export function retryAfter() {
  return Math.max(0, Math.ceil((blockedUntil - Date.now()) / 1000));
}
let nextBatch = 0;

async function request(url: string, options: RequestInit) {
  if (Date.now() < blockedUntil) throw Error("Spotify cooldown");
  const r = await fetch(url, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (r.status === 429)
    blockedUntil =
      Date.now() + 1000 * (Number(r.headers.get("retry-after")) || 60);
  if (r.status === 401) token = undefined;
  if (!r.ok) throw Error("Spotify HTTP " + r.status);
  return r.json();
}
async function authorize() {
  if (token && token.expires > Date.now()) return token.value;
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw Error("Missing Spotify credentials");
  const data = credentials.parse(
    await request("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization:
          "Basic " + Buffer.from(id + ":" + secret).toString("base64"),
      },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
    }),
  );
  token = {
    value: data.access_token,
    expires: Date.now() + (data.expires_in - 60) * 1000,
  };
  return token.value;
}
export async function fetchBatch(
  ids: string[],
  retry = true,
): Promise<Record<string, Meta>> {
  if (retryAfter()) throw Error("Spotify cooldown");
  const delay = nextBatch - Date.now();
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  nextBatch = Date.now() + 1500;
  const bearer = await authorize();
  let result;
  try {
    result = await request(
      "https://api.spotify.com/v1/tracks?ids=" + ids.join(","),
      { headers: { Authorization: "Bearer " + bearer } },
    );
  } catch (e) {
    if (retry && !token) return fetchBatch(ids, false);
    throw e;
  }
  const { tracks } = response.parse(result);
  if (tracks.length !== ids.length) throw Error("Incomplete Spotify response");
  const output: Record<string, Meta> = {};
  tracks.forEach((track, i) => {
    const data = track
      ? {
          al: track.album.name,
          img: track.album.images.at(-2)?.url ?? track.album.images[0]?.url,
          duration: track.duration_ms,
          credits: track.artists.map((a) => a.name),
        }
      : {};
    output[ids[i]] = data;
  });
  return output;
}
