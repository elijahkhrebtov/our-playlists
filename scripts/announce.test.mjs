import { test } from "node:test";
import assert from "node:assert/strict";
import { announcement, telegram } from "./announce.mjs";

const env = {
  TG_API_TOKEN: "1:fixture",
  TG_CHAT_ID: "-42",
  TG_THREAD_ID: "17",
};
function fixture(allowed = true) {
  const calls = [];
  const request = async (url, init) => {
    const method = url.split("/").pop();
    calls.push({ method, body: JSON.parse(init.body) });
    const result = {
      getMe: { id: 1, username: "example_bot" },
      getChat: {
        id: -42,
        type: "supergroup",
        title: "Test",
        is_forum: true,
        permissions: { can_send_messages: allowed },
      },
      getChatMember: { status: "member" },
      sendMessage: { message_id: 10 },
    }[method];
    return { json: async () => ({ ok: true, result }) };
  };
  return { calls, request };
}

test("only preview the latest entry and reject oversized announcements", () => {
  assert.equal(
    announcement("## Первая\nТекст\n## Вторая\nСтарый текст"),
    "Фонотека · Первая\nТекст",
  );
  assert.throws(() => announcement("## " + "a".repeat(4096)));
  assert.throws(() => announcement(""));
});
test("checking the target never posts or changes bot settings", async () => {
  const { calls, request } = fixture();
  await telegram("--check", "", env, request);
  assert.deepEqual(
    calls.map((x) => x.method),
    ["getMe", "getChat", "getChatMember"],
  );
});
test("post plain text with a link to the live library in the selected topic", async () => {
  const { calls, request } = fixture();
  const result = await telegram("--send", "<текст>", env, request);
  assert.equal(result.messageId, 10);
  assert.deepEqual(
    calls.filter((c) => c.method === "sendMessage").map((c) => c.body),
    [
      {
        chat_id: "-42",
        message_thread_id: 17,
        text: "<текст>",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "Открыть Фонотеку",
                url: "https://our-playlists.vercel.app/",
              },
            ],
          ],
        },
        link_preview_options: { is_disabled: true },
      },
    ],
  );
});
test("fail closed on an unavailable group and redact the bot token", async () => {
  const { calls, request } = fixture(false);
  await assert.rejects(telegram("--send", "text", env, request));
  await assert.rejects(
    telegram("--send", "text", { ...env, TG_CHAT_ID: "-99" }, request),
  );
  assert.equal(
    calls.some((x) => x.method === "sendMessage"),
    false,
  );
  await assert.rejects(
    telegram("--send", "text", env, async (url) => {
      throw Error(url);
    }),
    (e) => !e.message.includes(env.TG_API_TOKEN),
  );
});
