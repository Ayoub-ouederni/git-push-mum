// A stranger who only uses their voice, on the live page. VOICES is a folder of .m4a recordings; on a Mac:
//   say -v Thomas -o small.aiff "C'est écrit trop petit." && afconvert -f m4af -d aac small.aiff small.m4a
// VOICES=<folder> node test/online/speak.mjs fr "sleep,wait:end,small,wait:shown,yes,wait:hers"
import { readFileSync } from 'node:fs';
const B = process.env.AT ?? 'https://git-push-mum-caup7.sprites.app',
  [lang, plan] = process.argv.slice(2),
  t0 = Date.now(),
  s = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5);
const { room } = await (await fetch(`${B}/v?lang=${lang}`, { method: 'POST' })).json(),
  seen = [];
let from = 0;
(async () => {
  const r = await fetch(`${B}/v/${room}/events`);
  let b = '';
  for await (const c of r.body) {
    b += Buffer.from(c);
    const l = b.split('\n\n');
    b = l.pop();
    for (const m of l) {
      const d = m.match(/^data: (.*)$/m);
      if (!d) continue;
      const e = JSON.parse(d[1]);
      seen.push(e);
      if (!['line', 'page'].includes(e.type) || /She said|Author|Written|    \S/.test(e.text ?? ''))
        console.log(
          lang,
          s(),
          e.type,
          (e.text ?? e.sentence ?? e.verdict ?? e.code ?? '').toString().slice(0, 140).replace(/\n/g, ' / '),
        );
    }
  }
})();
const until = async (types) => {
  for (let i = 0; i < 700; i++) {
    const k = seen.findIndex((e, j) => j >= from && types.includes(e.type));
    if (k >= 0) {
      from = k + 1;
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no ${types}`);
};
await until(['ring']);
for (const x of plan.split(',')) {
  if (x.startsWith('wait:')) await until(x.slice(5).split('|'));
  else {
    const r = await fetch(`${B}/v/${room}/voice`, {
      method: 'POST',
      body: readFileSync(`${process.env.VOICES}/${x}.m4a`),
      headers: { 'content-type': 'audio/mp4' },
    });
    console.log(lang, s(), '>> voice', x, r.status, (await r.text()).slice(0, 40));
  }
}
process.exit(0);
