import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function announcement(markdown) {
  const entry = markdown.trim().split(/^## +/m)[1]?.trim();
  if (!entry) throw Error("В CHANGELOG.md нет записи с заголовком ##");
  const text = "Фонотека · " + entry;
  if (text.length > 4096) throw Error("Сократите запись до 4096 символов");
  return text;
}

export async function telegram(mode, text, env, request = fetch) {
  const { TG_API_TOKEN: token, TG_CHAT_ID: chat, TG_THREAD_ID: topic } = env;
  if (!token || !/^\d+:[\w-]+$/.test(token))
    throw Error("Проверьте TG_API_TOKEN");
  if (!/^-\d+$/.test(chat)) throw Error("Укажите числовой TG_CHAT_ID группы");
  if (topic && !/^[1-9]\d*$/.test(topic)) throw Error("Проверьте TG_THREAD_ID");

  async function call(method, args = {}) {
    // Never log a request error or URL. The Telegram API path contains the token.
    let data;
    try {
      const response = await request(
        `https://api.telegram.org/bot${token}/${method}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(args),
          signal: AbortSignal.timeout(15000),
          redirect: "error",
        },
      );
      data = await response.json();
    } catch {
      throw Error(
        `Нет ответа Telegram на ${method}. Перед повтором проверьте чат.`,
      );
    }
    if (!data.ok)
      throw Error(`Telegram отклонил ${method} (код ${data.error_code})`);
    return data.result;
  }

  const bot = await call("getMe");
  const target = await call("getChat", { chat_id: chat });
  if (
    String(target.id) !== chat ||
    !["group", "supergroup"].includes(target.type)
  )
    throw Error("Проверьте группу для объявлений");
  if (topic && !target.is_forum) throw Error("В этой группе нет тем");
  const membership = await call("getChatMember", {
    chat_id: chat,
    user_id: bot.id,
  });
  if (
    membership.status !== "administrator" &&
    !(
      membership.status === "member" && target.permissions?.can_send_messages
    ) &&
    !(
      membership.status === "restricted" &&
      membership.is_member &&
      membership.can_send_messages
    )
  )
    throw Error("Бот не может отправлять сообщения в эту группу");
  if (mode === "--check")
    return { username: bot.username, title: target.title };
  if (mode !== "--send") throw Error("Неизвестный режим");
  await call("sendMessage", {
    chat_id: chat,
    ...(topic && { message_thread_id: Number(topic) }),
    text,
    link_preview_options: { is_disabled: true },
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const mode = process.argv[2] ?? "--preview";
    const text = announcement(
      readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8"),
    );
    if (mode === "--preview") console.log(text);
    else {
      const group = await telegram(mode, text, process.env);
      if (group)
        console.log(
          `@${group.username} может писать в группу «${group.title}». Сообщения не отправлялись.`,
        );
      else console.log("Объявление отправлено");
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
