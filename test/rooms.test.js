// Strangers standing in for the mother: real pushes, separate rooms, and no way through to the real thing.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..'),
  T = mkdtempSync(join(tmpdir(), 'rooms-')),
  B = Number(process.env.TEST_PORTS ?? 9300) + 100,
  G = `http://127.0.0.1:${B + 1}`,
  procs = [],
  reached = [];
let printed = '';
const wait = async (f, ms = 12000) => {
  const t = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error(`timeout: ${f}`);
    await new Promise((r) => setTimeout(r, 30));
  }
};
const start = (file, env, ready) => {
  const p = spawn(process.execPath, [join(root, file)], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  procs.push(p);
  p.stdout.on('data', (d) => {
    printed += d;
  });
  return wait(() =>
    fetch(ready).then(
      () => true,
      () => false,
    ),
  );
};
const post = async (path, body, type) =>
  (await fetch(G + path, { method: 'POST', body, headers: type ? { 'content-type': type } : {} })).json();

async function visitor(lang = 'en') {
  const { room } = await post(`/v?lang=${lang}`),
    events = [],
    stop = new AbortController(),
    r = await fetch(`${G}/v/${room}/events`, { signal: stop.signal });
  (async () => {
    let rest = '';
    for await (const d of r.body.pipeThrough(new TextDecoderStream())) {
      const l = (rest + d).split('\n');
      rest = l.pop();
      for (const x of l) if (x.startsWith('data: ')) events.push(JSON.parse(x.slice(6)));
    }
  })().catch(() => {});
  const seen = (type, n = 1) =>
    wait(() => {
      const e = events.filter((x) => x.type === type);
      return e.length >= n && e[n - 1];
    });
  return {
    room,
    events,
    seen,
    stop,
    lines: () =>
      events
        .filter((e) => e.type === 'line')
        .map((e) => e.text)
        .join('\n'),
    page: async (f = 'pay.html') => (await fetch(`${G}/v/${room}/page/${f}`)).text(),
    post: (p, b, t) => post(`/v/${room}/${p}`, b, t),
  };
}
before(async () => {
  const ears = http
    .createServer(async (q, r) => {
      let b = '';
      for await (const c of q) b += c;
      const [text, sure] = JSON.parse(b)[new URL(q.url, 'http://x').searchParams.get('language')] ?? ['', 0];
      r.end(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: text, confidence: sure }] }] } }));
    })
    .listen(B + 3);
  const tg = http
    .createServer((q, r) => {
      reached.push(q.url);
      r.end('{"ok":true,"result":{}}');
    })
    .listen(B + 4); // the real phone: must never be called
  procs.push({
    kill: () => {
      for (const s of [ears, tg]) {
        s.closeAllConnections();
        s.close();
      }
    },
  });
  await start('cell/server.js', { PORT: B + 2 }, `http://127.0.0.1:${B + 2}/`);
  await start(
    'gate/server.js',
    {
      PORT: B + 1,
      GATE_DATA: join(T, 'gate'),
      GATE_URL: G,
      CELL_URL: `http://127.0.0.1:${B + 2}`,
      DEEPGRAM_BASE: `http://127.0.0.1:${B + 3}`,
      TELEGRAM_BASE: `http://127.0.0.1:${B + 4}`,
      DEPLOY_URL: 'http://127.0.0.1:1',
      SPRITE_CTL: 'false',
      ROOM_WAIT_MS: '5000',
      ROOMS_AT_ONCE: '2',
      ROOMS_PER_HOUR: '13',
      GONE_MS: '300',
    },
    `${G}/registry.json`,
  );
});
after(() => procs.forEach((p) => p.kill()));

test('it rings as soon as she arrives, with true facts, and « go to sleep » stops a real push', async () => {
  const v = await visitor(),
    ring = await v.seen('ring');
  assert.match(ring.sentence, /^Your son wants to change the page where people pay\. It is 3:12 in the morning\./);
  assert.match(ring.sentence, /two minutes, I promise/);
  assert.deepEqual(await v.post('diff'), []);
  await v.post('sleep');
  assert.equal((await v.seen('end')).code, 1);
  assert.match(v.lines(), /She said: « Go to sleep\. »/);
  assert.match(v.lines(), /remote rejected/);
  assert.match(await v.page(), /€12\.00/);
  assert.ok(!v.lines().includes(v.room));
  assert.ok(
    (await v.post('diff')).some((l) => l.includes('€1.20')),
    'afterwards she can see what he was about to do',
  );
  await v.post('again');
  await v.seen('end', 2);
  assert.match(v.lines(), /She said to sleep\. She will be asked in the morning/);
  v.stop.abort();
});
test('two visitors at once never touch each other, and a yes can be taken back', async () => {
  const [a, b] = await Promise.all([visitor('en'), visitor('fr')]);
  await Promise.all([a.seen('ring'), b.seen('ring')]);
  assert.match((await b.seen('ring')).sentence, /^Ton fils veut changer la page où les gens paient\. Il est 3 h 12\./);
  await a.post('yes');
  assert.equal((await a.seen('end')).code, 0);
  assert.match(await a.page(), /€1\.20/);
  assert.match(await b.page(), /€12\.00/);
  await b.post('no');
  assert.equal((await b.seen('end')).code, 1);
  await b.post('wish', "C'est trop petit", 'text/plain');
  await b.seen('shown');
  await b.post('no');
  await b.post('again');
  assert.match(
    (await b.seen('ring', 2)).sentence,
    /C'est son 2e essai de la nuit/,
    'what she asked for is not one of his tries',
  );
  await b.post('no');
  await b.seen('end', 2);
  assert.equal((await a.post('undo')).ok, true);
  assert.match(await a.page(), /€12\.00/);
  assert.equal((await a.post('undo')).ok, false);
  await a.post('again');
  assert.match((await a.seen('ring', 2)).sentence, /2nd try tonight.*\n.*put the site back/);
  await a.post('eat');
  await a.seen('end', 2);
  a.stop.abort();
  b.stop.abort();
});
test('a voice works too, in the visitor’s language', async () => {
  const v = await visitor();
  await v.seen('ring');
  await v.post('voice', JSON.stringify({ en: ['maybe tomorrow my son', 0.99] }), 'audio/webm;codecs=opus');
  assert.match((await v.seen('say')).text, /nothing moves/);
  await v.post('voice', JSON.stringify({ en: ['Go to sleep, habibi.', 0.99] }), 'audio/mp4');
  await v.seen('end');
  assert.match(v.lines(), /She said: « Go to sleep, habibi\. »/);
  assert.equal((await v.seen('verdict')).verdict, 'sleep');
  v.stop.abort();
});
test('when the line is busy, the next one waits for its turn', async () => {
  const [a, b] = await Promise.all([visitor(), visitor()]);
  await Promise.all([a.seen('ring'), b.seen('ring')]);
  const c = await visitor();
  assert.equal((await c.seen('queue')).before, 1);
  assert.ok(!c.events.some((e) => e.type === 'ring'));
  await a.post('no');
  await c.seen('ring');
  await b.post('no');
  await c.post('no');
  await c.seen('end');
  [a, b, c].forEach((x) => x.stop.abort());
});
test('a closed page frees the line', async () => {
  const [a, b] = await Promise.all([visitor(), visitor()]);
  await Promise.all([a.seen('ring'), b.seen('ring')]);
  const c = await visitor();
  await c.seen('queue');
  const t = Date.now();
  a.stop.abort();
  await c.seen('ring');
  assert.ok(Date.now() - t < 2500, 'long before the call would have timed out');
  assert.ok(!b.events.some((e) => e.type === 'end'), 'the others keep ringing');
  await b.post('no');
  await c.post('no');
  await c.seen('end');
  [b, c].forEach((x) => x.stop.abort());
});
test('a stranger can ask for bigger letters, and her son finds the commit', async () => {
  const v = await visitor();
  await v.seen('ring');
  assert.equal((await v.post('wish', 'It is written too small')).ok, false, 'one thing at a time');
  await v.post('no');
  await v.seen('end');
  assert.equal((await v.post('wish', 'It is written too small', 'text/plain')).ok, true);
  const s = await v.seen('shown');
  assert.equal(s.by, 'a rule in the code');
  assert.match(s.sentence, /You asked: “It is written too small”/);
  assert.match(await v.page('style.css'), /11px/);
  assert.match(await (await fetch(`${G}/v/${v.room}/draft/style.css`)).text(), /18px/);
  const runs = printed.match(/checks:/g).length;
  assert.equal((await v.post('wish', 'Please, the letters are too small', 'text/plain')).ok, true);
  await v.seen('shown', 2);
  assert.equal(printed.match(/checks:/g).length, runs, 'other words, same files: the cell is not bothered again');
  await v.post('yes');
  await v.seen('hers');
  assert.match(await v.page('style.css'), /18px/);
  assert.match(v.lines(), /Author: Mum \(rehearsal\)/);
  await v.post('again');
  assert.equal((await v.seen('end', 2)).code, 1);
  assert.match(v.lines(), /fetch first/);
  v.stop.abort();
});
test('a stranger cannot push, cannot reach the real phone, and leaves no trace in the real registry', async () => {
  const v = await visitor();
  await v.seen('ring');
  const r = await fetch(`${G}/v/${v.room}/site.git/info/refs?service=git-receive-pack`, {
    headers: { authorization: `Basic ${btoa('son:guess')}` },
  });
  assert.equal(r.status, 401);
  assert.equal((await fetch(`${G}/v/${'0'.repeat(32)}/yes`, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${G}/v/${v.room}/page/..%2f..%2fsite.git/config`)).status, 404);
  await v.post('sleep');
  await v.seen('end');
  assert.deepEqual(reached, []);
  assert.deepEqual(await (await fetch(`${G}/registry.json`)).json(), []);
  const n = await (await fetch(`${G}/strangers.json`)).json();
  assert.equal(n.yes, 1);
  assert.ok(n.sleep >= 2);
  await visitor();
  assert.equal((await fetch(`${G}/v`, { method: 'POST' })).status, 429, 'nobody can open rooms all night');
  v.stop.abort();
});
