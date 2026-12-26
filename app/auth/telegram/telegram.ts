import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

export const issuer = "https://oauth.telegram.org";
export const clientId = process.env.TG_CLIENT_ID;
export const secret = process.env.TG_CLIENT_SECRET;
const app = URL.parse(process.env.APP_URL ?? "");
export const callback = app && new URL("/auth/telegram/callback", app).href;
export const cookie = {
  path: "/auth/telegram",
  httpOnly: true,
  secure: app?.protocol === "https:",
  sameSite: "lax",
} as const;

const keys = createRemoteJWKSet(new URL("/.well-known/jwks.json", issuer));

export async function verifyTelegram(token: string) {
  if (!clientId) throw Error("Вход через Telegram не настроен");
  const { payload } = await jwtVerify(token, keys, {
    issuer,
    audience: clientId,
    algorithms: ["RS256", "ES256"],
    requiredClaims: ["exp", "sub", "iat"],
  });
  return payload;
}
