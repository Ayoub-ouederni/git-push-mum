// A rehearsal may speak English, so that a judge can follow it. His mother always gets her own language.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { TEXTS, spoken } from '../gate/lib/texts.js';
import { telegram } from '../gate/lib/telegram.js';

test('only a rehearsal can be in English', () => {
  assert.equal(spoken({ standIn: true, lang: 'en' }), 'en');
  assert.equal(spoken({ standIn: true }), 'fr');
  assert.equal(spoken({ standIn: false, lang: 'en' }), 'fr', 'a leftover setting never changes what she reads');
  assert.equal(spoken(undefined), 'fr');
});

test('nothing is missing in English, except what only she can receive', () => {
  for (const k of Object.keys(TEXTS.fr)) if (k !== 'signIn') assert.equal(typeof TEXTS.en[k], typeof TEXTS.fr[k], k);
});

test('the buttons follow the language, and keep the same meaning', async () => {
  const sent = [];
  const fake = http.createServer((q, r) => {
    let b = '';
    q.on('data', (d) => (b += d));
    q.on('end', () => {
      sent.push(JSON.parse(b));
      r.end('{"ok":true,"result":{}}');
    });
  });
  await new Promise((ok) => fake.listen(0, ok));
  const base = `http://127.0.0.1:${fake.address().port}`;
  let lang = 'fr';
  const tg = telegram({ base, chatOf: () => 1, lang: () => lang });
  for (lang of ['fr', 'en']) await tg.ring({ id: 7, sentence: '…' });
  const [fr, en] = sent.map((m) => m.reply_markup.inline_keyboard.flat());
  assert.deepEqual(
    en.map((b) => b.text),
    ['✅ Yes', '✋ No', '🍲 Eat first', '😴 Go to sleep'],
  );
  assert.deepEqual(
    en.map((b) => b.callback_data),
    fr.map((b) => b.callback_data),
  );
  await tg.show({ id: 7, sentence: '…' }, 'https://example.com/');
  assert.deepEqual(
    sent
      .at(-1)
      .reply_markup.inline_keyboard.flat()
      .map((b) => b.text),
    ['👀 Before / after', '✅ Yes, like that', '✋ No, leave it'],
  );
  fake.close();
});
