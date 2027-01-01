// Listens to a voice message twice, once per language she might use, and stays on the careful side.
import { understand } from './words.js';

// Only the words that hold things back are boosted. Boosting « oui » would make a yes easier to imagine.
const HINTS = {
  fr: ['non', 'dors', 'mange', 'remets comme avant'],
  'ar-TN': ['لا', 'ارقد', 'كول', 'رجع'],
  en: ['no', 'sleep', 'eat', 'put it back'],
};
const SURE = 0.7,
  words = (s) => s.split(/\s+/).filter(Boolean).length;

export function settle(ears) {
  const heard = ears
    .filter((e) => e.text)
    .map((e) => ({ ...e, verdict: understand(e.text) }))
    .sort((a, b) => b.sure - a.sure);
  const says = (...v) => heard.find((e) => v.includes(e.verdict));
  const others = (e) => heard.filter((o) => o !== e);
  const no = says('no', 'eat', 'sleep');
  if (no) return no; // one ear is enough to hold everything back
  // Moving the site takes a sure ear, and no other ear that heard a whole sentence instead.
  for (const e of heard)
    if (
      ['yes', 'undo'].includes(e.verdict) &&
      e.sure >= SURE &&
      others(e).every((o) => o.verdict === e.verdict || (o.verdict === 'unclear' && words(o.text) <= 4))
    )
      return e;
  return { text: heard[0]?.text ?? '', sure: 0, verdict: 'unclear' };
}

export function listener({ base }) {
  async function ear(audio, type, language) {
    const q = new URLSearchParams({ model: 'nova-3', language, mip_opt_out: 'true' }); // her voice trains nobody's model
    for (const k of HINTS[language] ?? []) q.append('keyterm', k);
    let r;
    for (let i = 0; i < 4; i++) {
      // the Fly gateway answers 502 when too many voices arrive at once
      if (i) await new Promise((w) => setTimeout(w, 400 * i + Math.random() * 300));
      r = await fetch(`${base}/v1/listen?${q}`, {
        method: 'POST',
        headers: { 'content-type': type },
        body: audio,
        signal: AbortSignal.timeout(30000),
      });
      if (r.status !== 502) break;
    }
    if (!r.ok) throw new Error(`Deepgram ${language}: ${r.status} ${(await r.text()).slice(0, 160)}`);
    const best = (await r.json()).results?.channels?.[0]?.alternatives?.[0];
    return { language, text: best?.transcript?.trim() ?? '', sure: best?.confidence ?? 0 };
  }
  return {
    ready: Boolean(base),
    // Both ears must work: with only one, nobody would hear the other language say no.
    hear: async (audio, type, languages = ['ar-TN', 'fr']) =>
      settle(await Promise.all(languages.map((l) => ear(audio, type, l)))),
  };
}
