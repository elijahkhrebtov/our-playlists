import { db } from "../../../../db";
import { signIn } from "../../../../db/activity";
import { NextRequest, NextResponse } from "next/server";
import {
  callback,
  clientId,
  cookie,
  issuer,
  secret,
  verifyTelegram,
} from "../telegram";

function finish(success: boolean) {
  const message = success
    ? "Вы вошли через Telegram. Это окно можно закрыть."
    : "Не удалось войти через Telegram. Попробуйте ещё раз.";
  const response = new NextResponse(
    `<!doctype html><html lang="ru"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light dark"><title>Наша сотня</title>
    <p>${message}</p><a href="/">Вернуться к плейлистам</a>
    ${success ? '<script>if ("BroadcastChannel" in window) new BroadcastChannel("telegram").postMessage("login"); window.close()</script>' : ""}</html>`,
    {
      status: success ? 200 : 400,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
  response.cookies.set("tg_login", "", { ...cookie, maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const [state, verifier, mode] =
    request.cookies.get("tg_login")?.value.split(".") ?? [];
  if (
    !code ||
    !state ||
    state !== params.get("state") ||
    !verifier ||
    !clientId ||
    !secret ||
    !callback
  )
    return finish(false);

  try {
    const result = await fetch(issuer + "/token", {
      method: "POST",
      headers: {
        Authorization:
          "Basic " + Buffer.from(clientId + ":" + secret).toString("base64"),
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        redirect_uri: callback,
        code_verifier: verifier,
        code,
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) return finish(false);
    const { id_token } = await result.json();
    const profile = await verifyTelegram(id_token);
    const { token, expires } = await signIn(db, profile);
    const response =
      mode === "popup"
        ? finish(true)
        : NextResponse.redirect(new URL("/", callback), 303);
    if (mode !== "popup") {
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("Referrer-Policy", "no-referrer");
      response.cookies.set("tg_login", "", { ...cookie, maxAge: 0 });
    }
    response.cookies.set("tg_session", token, {
      ...cookie,
      expires,
    });
    return response;
  } catch {
    return finish(false);
  }
}
