import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { callback, clientId, cookie, issuer, secret } from "./telegram";

export function GET(request: Request) {
  if (!clientId || !secret || !callback)
    return new Response("Вход через Telegram не настроен", { status: 503 });

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const url = new URL("/auth", issuer);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: "code",
    scope: "openid profile",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  const mode =
    new URL(request.url).searchParams.get("popup") === "1" ? "popup" : "tab";
  response.cookies.set("tg_login", [state, verifier, mode].join("."), {
    ...cookie,
    maxAge: 600,
  });
  return response;
}
