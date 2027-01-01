// Rings mum's phone. The bot key stays in the Fly connector: this file only knows the connector's address.
export function telegram({ base, files, chatOf }) {
  async function call(method, body) {
    if (!base) throw new Error('no Telegram connector');
    const r = await fetch(`${base}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(`Telegram ${method}: ${j.description ?? r.status}`);
    return j.result;
  }
  const buttons = (id) => ({
    inline_keyboard: [
      [
        { text: '✅ Oui', callback_data: `yes:${id}` },
        { text: '✋ Non', callback_data: `no:${id}` },
      ],
      [
        { text: "🍲 Mange d'abord", callback_data: `eat:${id}` },
        { text: '😴 Dors', callback_data: `sleep:${id}` },
      ],
    ],
  });
  return {
    call,
    ring: (ask, again) =>
      call('sendMessage', {
        chat_id: chatOf(),
        text: `📞 ${again ? 'Bonjour ! Cette nuit, tu dormais.\n' : ''}${ask.sentence}`,
        reply_markup: buttons(ask.id),
      }),
    say: (text, undoId, chat = chatOf()) =>
      call('sendMessage', {
        chat_id: chat,
        text,
        ...(undoId
          ? {
              reply_markup: { inline_keyboard: [[{ text: '↩️ Remets comme avant', callback_data: `undo:${undoId}` }]] },
            }
          : {}),
      }),
    show: (ask, url) =>
      call('sendMessage', {
        chat_id: chatOf(),
        text: ask.sentence,
        reply_markup: {
          inline_keyboard: [
            ...(url ? [[{ text: '👀 Avant / après', url }]] : []),
            [
              { text: '✅ Oui, comme ça', callback_data: `yes:${ask.id}` },
              { text: '✋ Non, laisse', callback_data: `no:${ask.id}` },
            ],
          ],
        },
      }),
    link: (text, label, url, chat) =>
      call('sendMessage', { chat_id: chat, text, reply_markup: { inline_keyboard: [[{ text: label, url }]] } }),
    close: (ask, text) =>
      ask.message_id
        ? call('editMessageText', { chat_id: chatOf(), message_id: ask.message_id, text: `${ask.sentence}\n\n${text}` })
        : null,
    listens: Boolean(files),
    async download(fileId) {
      const { file_path: path } = await call('getFile', { file_id: fileId });
      const r = await fetch(`${files}/${path}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`Telegram file: ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    },
    answer: (id, text) => call('answerCallbackQuery', { callback_query_id: id, text }),
  };
}
