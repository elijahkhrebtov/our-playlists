import { NextRequest, NextResponse } from "next/server";
import { callback, clientId, cookie, secret } from "../telegram";
import { db } from "../../../../db";
import {
  account,
  activity,
  change,
  command,
  signOut,
} from "../../../../db/activity";

const headers = { "Cache-Control": "private, no-store" };
async function viewer(request: NextRequest) {
  const token = request.cookies.get("tg_session")?.value;
  return token ? account(db, token) : undefined;
}
export async function GET(request: NextRequest) {
  try {
    const data = await activity(db, await viewer(request));
    return NextResponse.json(
      { ...data, enabled: !!(clientId && secret && callback) },
      { headers },
    );
  } catch {
    return new Response("Не удалось загрузить профиль", {
      status: 503,
      headers,
    });
  }
}
export async function POST(request: NextRequest) {
  if (
    !callback ||
    request.headers.get("origin") !== new URL(callback).origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  const input = command.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  try {
    const me = await viewer(request);
    if (!me) return new Response(null, { status: 401 });
    if (request.headers.get("x-account") !== me.id)
      return new Response(null, { status: 409 });
    const ok = await change(db, me, input.data);
    return new Response(null, { status: ok ? 204 : 403 });
  } catch {
    return new Response("Не удалось сохранить изменения", { status: 503 });
  }
}
export async function DELETE(request: NextRequest) {
  const token = request.cookies.get("tg_session")?.value;
  if (token) {
    try {
      await signOut(db, token);
    } catch {
      return new Response("Не удалось выйти", { status: 503 });
    }
  }
  const response = new NextResponse(null, { status: 204, headers });
  response.cookies.set("tg_session", "", { ...cookie, maxAge: 0 });
  return response;
}
