// The gate: git over HTTPS on one side, mum's phone on the other.
import http from 'node:http';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { promisify } from 'node:util';
import { openDb } from './lib/db.js';
import { telegram } from './lib/telegram.js';
import { workos } from './lib/identity.js';
import { listener } from './lib/voice.js';
import { createFlow } from './lib/flow.js';
import { TEXTS, spoken } from './lib/texts.js';
import { createRooms } from './lib/rooms.js';
import { createCoder } from './lib/coder.js';
import { understand, wish } from './lib/words.js';

const env = process.env,
  here = import.meta.dirname,
  sh = promisify(execFile);
const cfg = {
  data: env.GATE_DATA,
  repo: `${env.GATE_DATA}/site.git`,
  port: Number(env.PORT || 8080),
  tz: env.MUM_TZ || 'Africa/Tunis',
  always: env.ALWAYS_ASK !== '0',
  wait: Number(env.WAIT_MS || 600000),
  keepVoices: true,
  siteUrl: env.SITE_URL || '',
  cell: env.CELL_URL,
  deploy: env.DEPLOY_URL,
  ctl: env.SPRITE_CTL || 'sprite-env',
  prodName: env.PROD_SPRITE || 'approved-by-mum',
  cellName: env.CELL_SPRITE || 'mum-cell',
  cellClean: env.CELL_CLEAN || '',
};
mkdirSync(`${cfg.data}/held`, { recursive: true });
const db = openDb(`${cfg.data}/registry.db`);
if (!existsSync(cfg.repo)) {
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', cfg.repo]);
  for (const [k, v] of [
    ['receive.advertisePushOptions', 'true'],
    ['receive.denyDeletes', 'true'],
    ['receive.denyNonFastForwards', 'true'],
    ['receive.maxInputSize', '20m'],
    ['receive.fsckObjects', 'true'],
    ['core.hooksPath', `${here}/hooks`],
  ])
    execFileSync('git', ['-C', cfg.repo, 'config', k, v]);
}

const timed = async (name, f) => {
  const t = Date.now();
  try {
    return await f();
  } finally {
    console.log(`${name}: ${Date.now() - t} ms`);
  }
};
const ctl = (...args) => timed(`${args[0]} ${args[1]}`, () => sh(cfg.ctl, ['sprite', ...args], { timeout: 60000 }));
const post = async (url, body, headers = {}) => {
  const r = await fetch(url, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/octet-stream', ...headers },
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
};
// A sleeping Sprite cannot be saved or rewound. Any request to one of its services wakes it. A request can get lost on the way: ask again.
const again = async (times, f) => {
  for (let n = 1; ; n++)
    try {
      return await f();
    } catch (e) {
      if (n >= times) throw e;
      console.error(`try ${n}:`, e.message);
      await new Promise((r) => setTimeout(r, 700));
    }
};
const wake = (url) =>
  timed(`wake ${new URL(url).host}`, () =>
    again(5, () => fetch(url, { signal: AbortSignal.timeout(9000) }).then((r) => r.arrayBuffer())),
  );
// One version at a time: the cell is wiped before each one.
let turn = Promise.resolve();
const cell = {
  run(tar) {
    const mine = turn.then(() =>
      again(2, async () => {
        // wiped each time, so a second try is as clean as the first
        await wake(cfg.cell);
        if (cfg.cellClean) await ctl('restore', cfg.cellName, cfg.cellClean);
        return timed('checks', () => post(`${cfg.cell}/run`, tar));
      }),
    );
    turn = mine.catch(() => {});
    return mine;
  },
};
const prod = {
  async checkpoint(id) {
    await wake(cfg.deploy);
    await ctl('checkpoint', cfg.prodName, id);
    return id;
  },
  async restore(id) {
    await wake(cfg.deploy);
    await ctl('restore', cfg.prodName, id);
  },
  async release(tar, info) {
    const r = await post(`${cfg.deploy}/release`, tar, {
      'x-release': JSON.stringify(info),
    });
    if (r.sha !== info.sha) throw new Error('production kept another version');
  },
};
const herLanguage = () => spoken(db.setting('mum'));
const tg = telegram({
  base: env.TELEGRAM_BASE,
  files: env.TELEGRAM_FILES,
  chatOf: () => db.setting('mum')?.chat,
  lang: herLanguage,
});
const id = workos({
  base: env.WORKOS_BASE,
  clientId: env.WORKOS_CLIENT_ID,
  redirect: env.GATE_URL && `${env.GATE_URL}/signed`,
});
const ears = listener({ base: env.DEEPGRAM_BASE });
const coder = createCoder({
  base: env.OPENROUTER_BASE,
  models: (
    env.CODER_MODELS ||
    'nvidia/nemotron-3-ultra-550b-a55b:free,particle-ai/particle-1:free,z-ai/glm-5.3:free,google/gemma-4-31b-it:free,prime-intellect/intellect-4:free'
  ).split(','),
});
// Before and after, side by side, behind an address nobody can guess. Kept three days.
cfg.preview = ({ before, after, page }) => {
  if (!env.GATE_URL) return null;
  const dir = `${cfg.data}/look`,
    token = randomBytes(16).toString('hex');
  mkdirSync(dir, { recursive: true });
  for (const d of readdirSync(dir))
    if (Date.now() - statSync(`${dir}/${d}`).mtimeMs > 3 * 86400000)
      rmSync(`${dir}/${d}`, { recursive: true, force: true });
  for (const [name, tar] of [
    ['before', before],
    ['after', after],
  ]) {
    mkdirSync(`${dir}/${token}/${name}`, { recursive: true });
    execFileSync('tar', ['-x', '-C', `${dir}/${token}/${name}`], {
      input: tar,
    });
  }
  return `${env.GATE_URL}/look/${token}/?page=${encodeURIComponent(page)}`;
};
const flow = createFlow({ db, tg, cell, prod, id, ears, coder, cfg });
const rooms = createRooms({
  dir: `${cfg.data}/rooms`,
  here,
  cell,
  ears,
  coder,
  gateUrl: env.GATE_URL || `http://127.0.0.1:${cfg.port}`,
  wait: Number(env.ROOM_WAIT_MS || 120000),
  atOnce: Number(env.ROOMS_AT_ONCE || 14),
  count: (v) => {
    const n = db.setting('strangers') ?? {};
    db.set('strangers', { ...n, [v]: (n[v] ?? 0) + 1 });
  },
});

const same = (a, b) => {
  const [x, y] = [a, b].map((s) => createHash('sha256').update(String(s)).digest());
  return timingSafeEqual(x, y);
};
const readBody = async (q, max) => {
  const parts = [];
  let n = 0;
  for await (const c of q) {
    n += c.length;
    if (n > max) throw new Error('too big');
    parts.push(c);
  }
  return Buffer.concat(parts);
};

function gitHttp(q, r, u, { root = cfg.data, path = u.pathname, known = db.setting('pushHash'), room = '' } = {}) {
  const pass = Buffer.from((q.headers.authorization || '').replace(/^Basic /, ''), 'base64')
    .toString()
    .split(':')
    .slice(1)
    .join(':');
  if (!known || !same(createHash('sha256').update(pass).digest('hex'), known)) {
    r.writeHead(401, { 'www-authenticate': 'Basic realm="git push mum"' });
    return r.end('Only her son can push here.\n');
  }
  const p = spawn('git', ['http-backend'], {
    env: {
      PATH: env.PATH,
      HOME: env.HOME,
      GIT_PROJECT_ROOT: root,
      GIT_HTTP_EXPORT_ALL: '1',
      REMOTE_USER: 'son',
      REMOTE_ADDR: '0.0.0.0',
      PATH_INFO: path,
      QUERY_STRING: u.search.slice(1),
      REQUEST_METHOD: q.method,
      CONTENT_TYPE: q.headers['content-type'] || '',
      HTTP_CONTENT_ENCODING: q.headers['content-encoding'] || '',
      GIT_PROTOCOL: q.headers['git-protocol'] || '',
      GATE_DATA: root,
      GATE_SOCK: `${cfg.data}/gate.sock`,
      GATE_PUSH: `/push${room && `?room=${room}`}`,
      GATE_NODE: process.execPath,
      GATE_HOOK: `${here}/hook.js`,
      GITLEAKS: env.GITLEAKS || 'gitleaks',
    },
  });
  q.pipe(p.stdin);
  p.stdin.on('error', () => {});
  p.stderr.on('data', (d) => console.error('git:', d.toString().trim()));
  // Output keeps being read even if his laptop closes, so the push can still finish.
  let head = Buffer.alloc(0),
    open = false;
  p.stdout.on('data', (d) => {
    if (open) return r.write(d);
    head = Buffer.concat([head, d]);
    const i = head.indexOf('\r\n\r\n');
    if (i < 0) return;
    open = true;
    let status = 200;
    for (const l of head.subarray(0, i).toString().split('\r\n')) {
      const [k, ...v] = l.split(': ');
      if (k === 'Status') status = parseInt(v[0]);
      else r.setHeader(k, v.join(': '));
    }
    r.writeHead(status);
    r.write(head.subarray(i + 4));
  });
  p.on('close', () => r.end());
  r.on('error', () => {});
}

// What everybody may read: no names, no phone, no code, and rehearsals clearly marked.
const registry = () =>
  db.where("status NOT IN ('checking', 'approved') ORDER BY id DESC LIMIT 200").map((a) => ({
    id: a.id,
    asked_by: a.kind === 'wish' ? 'mum' : 'son',
    version: a.sha.slice(0, 7),
    asked_at: a.created_at,
    answered_at: a.answered_at,
    sentence: a.sentence,
    in_english: a.sentence_en,
    plea: a.plea,
    status: a.status,
    words: a.words,
    by_voice: a.channel === 'voice',
    meaning: a.words ? understand(a.words) : null,
    reason: a.reason,
    rehearsal: !!a.stand_in,
    asked_mum: !!a.sentence,
    seal: a.seal || null,
  }));

// The pages she opens herself look like the comic too.
const COMIC =
  '@font-face{font-family:Londrina;font-weight:900;src:url(/fonts/londrina-solid-900.woff2)}@font-face{font-family:Rubik;font-weight:600;src:url(/fonts/rubik-600.woff2)}body{margin:0;background:#f6ecd2;color:#2a1230;font:600 24px/1.35 Rubik,sans-serif}';

// What she sees after signing in. Big letters, and one thing to do next.
const page = (text) => {
  const safe = text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`),
    french = !/^(You|Her) /.test(text);
  return `<!doctype html><html lang="${french ? 'fr' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>git push mum</title><link rel="icon" href="/icon.svg" type="image/svg+xml">
<style>${COMIC}body{min-height:100vh;display:grid;place-items:center;background:radial-gradient(#27b0cf 28%,transparent 31%) 0 0/12px 12px #1784a6}main{box-sizing:border-box;width:min(21em,92vw);margin:1em 0;padding:.9em 1em 1em;background:#fffaf0;border:.2em solid #2a1230;text-align:center}p{margin:.1em 0;font:900 1.3em/1.1 Londrina,sans-serif}small{display:block;margin-top:.8em;font-size:.8em}</style>
<main><p>${safe}</p>${french ? '<small>Tu peux fermer cette page et retourner dans Telegram.</small>' : ''}</main></html>`;
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
};
function file(r, root, path, csp) {
  const f = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  if (!f.startsWith(`${root}/`) || !existsSync(f) || !statSync(f).isFile()) return r.writeHead(404).end();
  r.writeHead(200, {
    'content-type': TYPES[extname(f)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    'content-security-policy': csp,
  });
  r.end(readFileSync(f));
}
const SITE_CSP =
  "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";
const json = (r, o, code = 200) => {
  r.writeHead(code, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
  });
  r.end(JSON.stringify(o));
};

// A stranger's rehearsal. Nothing here can reach the real phone, the real site or the real registry.
let voices = { day: '', n: 0 }; // strangers share one day of listening, so they cannot use up hers
const doors = new Map(); // address -> when its last rooms were opened
async function visit(q, r, u) {
  if (u.pathname === '/v' && q.method === 'POST') {
    const who = q.headers['fly-client-ip'] || q.socket.remoteAddress /* written by Fly: a visitor cannot fake it */,
      hour = Date.now() - 3600000,
      mine = (doors.get(who) ?? []).filter((t) => t > hour);
    if (mine.length >= Number(env.ROOMS_PER_HOUR || 60) || rooms.size() >= 300) return json(r, { error: 'busy' }, 429);
    doors.set(who, [...mine, Date.now()]);
    if (doors.size > 5000) doors.clear();
    const room = rooms.open(u.searchParams.get('lang') === 'fr' ? 'fr' : 'en');
    room.push();
    return json(r, { room: room.token });
  }
  const [, token, rest = '/'] = u.pathname.match(/^\/v\/([0-9a-f]{32})(\/.*)?$/) ?? [],
    room = rooms.get(token);
  if (!room) return json(r, { error: 'gone' }, 404);
  room.seen = Date.now();
  if (rest.startsWith('/site.git/'))
    return gitHttp(q, r, u, {
      root: room.home,
      path: rest,
      known: room.keyHash,
      room: token,
    });
  if (rest.startsWith('/page/')) return file(r, `${room.home}/live`, rest.slice(5), SITE_CSP);
  if (rest.startsWith('/draft/')) return file(r, `${room.home}/draft`, rest.slice(6), SITE_CSP);
  if (rest === '/events') {
    r.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    });
    const send = (e) => r.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`);
    room.events.slice(Number(q.headers['last-event-id'] || 0)).forEach(send);
    room.listeners.add(send);
    // A forgotten tab must not keep the Sprite awake all night.
    const beat = setInterval(() => {
      if (!room.busy && Date.now() - room.seen > 5 * 60000) {
        r.write('event: bye\ndata: {}\n\n');
        r.end();
      } else r.write(': \n\n');
    }, 10000);
    return r.on('close', () => {
      clearInterval(beat);
      room.listeners.delete(send);
      setTimeout(
        () => {
          if (!room.listeners.size) room.flow.hangUp();
        },
        Number(env.GONE_MS || 20000),
      ).unref();
    }); // she left: free the line for the next one
  }
  if (q.method !== 'POST') return r.writeHead(404).end();
  if (rest === '/voice') {
    const type = (q.headers['content-type'] || '').split(';')[0];
    if (!/^(audio|video)\/(webm|mp4|ogg|mpeg|wav|x-m4a|aac)$/.test(type) || (room.voices = (room.voices ?? 0) + 1) > 15)
      return json(r, { ok: false }, 400);
    const today = new Date().toDateString();
    if (voices.day !== today) voices = { day: today, n: 0 };
    if ((voices.n += 1) > Number(env.VOICES_PER_DAY || 400)) return json(r, { ok: false }, 429);
    const sound = await readBody(q, 400 << 10);
    room.tell('hearing');
    await room.flow.listen(async () => sound, type, room.languages);
    return json(r, { ok: true });
  }
  if (rest === '/again') return json(r, { ok: room.push() });
  if (rest === '/wish') {
    const words = (await readBody(q, 2000))
      .toString()
      .replace(/[\p{C}\s]+/gu, ' ')
      .trim()
      .slice(0, 140);
    if (!words || room.busy || (room.asked = (room.asked ?? 0) + 1) > 8) return json(r, { ok: false }, 400);
    return json(r, {
      ok: await room.flow.wish(words, 'text', wish(words) ?? 'other'),
    });
  }
  if (rest === '/undo') {
    const last = rooms.settled(room);
    return json(r, {
      ok: last?.status === 'published' && (await room.flow.undo(null, last.id)),
    });
  }
  if (rest === '/diff') return json(r, rooms.settled(room) ? rooms.diff() : []);
  const verdict = rest.match(/^\/(yes|no|eat|sleep)$/)?.[1];
  return verdict ? json(r, { ok: await rooms.answer(room, verdict) }) : r.writeHead(404).end();
}

async function web(q, r) {
  const u = new URL(q.url, 'http://gate');
  if (u.pathname === '/v' || u.pathname.startsWith('/v/')) return visit(q, r, u);
  if (u.pathname.startsWith('/site.git/')) return gitHttp(q, r, u);
  if (u.pathname === '/telegram' && q.method === 'POST') {
    const secret = db.setting('webhookSecret');
    if (!secret || !same(q.headers['x-telegram-bot-api-secret-token'] || '', secret)) return r.writeHead(403).end();
    const update = JSON.parse(await readBody(q, 1 << 20));
    // The request stays open until the work is done: an open request is what keeps the Sprite awake.
    await flow.update(update).catch((e) => console.error('update:', e.message));
    return r.end('ok');
  }
  if (u.pathname === '/signed' && q.method === 'GET') {
    const code = u.searchParams.get('code'),
      state = u.searchParams.get('state');
    const says =
      code && state
        ? await flow.signed(state, code).catch((e) => {
            console.error('signed:', e.message);
            return "Ça n'a pas marché. Rien n'a changé.";
          })
        : "La connexion n'est pas allée au bout. Rien n'a changé.";
    r.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    });
    return r.end(page(says));
  }
  const [, seen, side] = u.pathname.match(/^\/look\/([0-9a-f]{32})\/(?:(before|after)\/.*)?$/) ?? [];
  if (seen && existsSync(`${cfg.data}/look/${seen}`)) {
    if (side)
      return file(
        r,
        `${cfg.data}/look/${seen}/${side}`,
        decodeURIComponent(u.pathname.slice(`/look/${seen}/${side}`.length)),
        SITE_CSP,
      );
    const p = /^[\w./-]+\.html$/.test(u.searchParams.get('page') ?? '') ? u.searchParams.get('page') : 'index.html';
    r.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex',
    });
    const [before, after, next] = TEXTS[herLanguage()].page;
    return r.end(`<!doctype html><html lang="${herLanguage()}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${before} / ${after}</title>
<style>${COMIC}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr));gap:1rem;padding:1rem}h2{display:table;margin:0 0 -4px;padding:.1em .5em .2em;background:#ffce3d;border:4px solid #2a1230;font:900 1.3em/1.1 Londrina,sans-serif}iframe{width:100%;height:max(36vh,15rem);border:4px solid #2a1230;background:#fff;box-sizing:border-box}p{padding:0 1rem 1rem;margin:0}</style><body class="look">
<main><section><h2>${before}</h2><iframe title="${before}" src="before/${p}"></iframe></section><section><h2>${after}</h2><iframe title="${after}" src="after/${p}"></iframe></section></main><p>${next}</p><script type="module" src="/look.js"></script></body></html>`);
  }
  if (u.pathname === '/registry.json') {
    r.setHeader('content-type', 'application/json');
    r.setHeader('access-control-allow-origin', '*'); // her site reads it too
    return r.end(JSON.stringify(registry()));
  }
  if (u.pathname === '/strangers.json') return json(r, db.setting('strangers') ?? {});
  if (u.pathname === '/tricks.json') return json(r, db.setting('tricks') ?? []);
  if (u.pathname === '/registry') u.pathname = '/registry.html';
  if (q.method !== 'GET' && q.method !== 'HEAD') return r.writeHead(404).end();
  return file(
    r,
    `${here}/public`,
    decodeURIComponent(u.pathname),
    "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'",
  );
}
// Only reachable from inside the gate: the git hook, the morning alarm and the son's own commands.
async function inside(q, r) {
  const [path, room] = q.url.split('?room=');
  if (path === '/push') {
    const push = JSON.parse(await readBody(q, 4 << 20));
    const say = (text) => r.write(`say ${String(text).replace(/\s+/g, ' ')}\n`); // one line each: her words can never look like an order
    const exit = await (room ? rooms.get(room).flow : flow).handlePush(push, say).catch((e) => {
      console.error(e);
      say('Something broke at the gate. Nothing goes live.');
      return 1;
    });
    return r.end(`exit ${exit === 0 ? 0 : 1}\n`);
  }
  if (q.url === '/morning') {
    await flow.morning();
    return r.end('ok\n');
  }
  r.writeHead(404).end();
}
const guard = (f) => (q, r) =>
  f(q, r).catch((e) => {
    console.error(e.message);
    const unreadable = e instanceof URIError || e.code === 'ERR_INVALID_URL';
    if (!r.headersSent) r.writeHead(unreadable ? 400 : 500);
    r.end();
  });
const server = http.createServer(guard(web));
server.requestTimeout = 0;
server.listen(cfg.port, '0.0.0.0', () => console.log(`gate on ${cfg.port}`));
rmSync(`${cfg.data}/gate.sock`, { force: true });
http.createServer(guard(inside)).listen(`${cfg.data}/gate.sock`, () => rooms.warm());
