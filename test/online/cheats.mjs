// Runs inside the gate's Sprite: a second, temporary gate with a pretend phone, against the real cell and the real production.
// Nothing here may go live. Usage: ops/cheats.sh
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';

const app = '/home/sprite/app/gate',
  T = mkdtempSync('/tmp/cheats-'),
  G = 'http://127.0.0.1:8090',
  phone = [],
  MUM = 7311100042;
const main = readdirSync('/proc')
  .filter((p) => /^\d+$/.test(p))
  .find((p) => {
    try {
      return /node\0\/home\/sprite\/app\/gate\/server\.js\0$/.test(readFileSync(`/proc/${p}/cmdline`, 'utf8'));
    } catch {
      return false;
    }
  });
const real = Object.fromEntries(
  readFileSync(`/proc/${main}/environ`, 'utf8')
    .split('\0')
    .filter(Boolean)
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const env = {
  ...process.env,
  ...real,
  PORT: '8090',
  GATE_DATA: `${T}/gate`,
  TELEGRAM_BASE: 'http://127.0.0.1:8091',
  TELEGRAM_FILES: '',
  DEEPGRAM_BASE: '',
  OPENROUTER_BASE: '',
  GATE_URL: G,
  WAIT_MS: '60000',
};
http
  .createServer(async (q, r) => {
    let b = '';
    for await (const c of q) b += c;
    phone.push({ method: q.url.slice(1), ...JSON.parse(b || '{}') });
    r.end(JSON.stringify({ ok: true, result: { message_id: phone.length, username: 'pretend' } }));
  })
  .listen(8091);
const gate = spawn(process.execPath, [`${app}/server.js`], { env, stdio: 'ignore' }),
  stop = (code) => {
    gate.kill();
    process.exit(code);
  };
const wait = async (f, ms = 60000) => {
  const t = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error(`timeout ${f}`);
    await new Promise((r) => setTimeout(r, 100));
  }
};
const checks = [];
const check = (what, ok) => {
  checks.push(ok);
  console.log(ok ? 'ok ' : 'NOT', what);
};
try {
  await wait(() =>
    fetch(`${G}/registry.json`).then(
      () => true,
      () => false,
    ),
  );
  const admin = (...a) =>
    new Promise((ok) => {
      let o = '';
      const p = spawn(process.execPath, [`${app}/admin.js`, ...a], { env });
      p.stdout.on('data', (d) => {
        o += d;
      });
      p.on('close', () => ok(o.trim()));
    });
  const key = await admin('push-key');
  await admin('webhook', 'https://nowhere.invalid');
  const db = new DatabaseSync(`${T}/gate/registry.db`),
    setting = (k) => JSON.parse(db.prepare('SELECT v FROM settings WHERE k = ?').get(k).v);
  db.prepare('INSERT INTO settings VALUES (?, ?)').run(
    'mum',
    JSON.stringify({ user: MUM, chat: MUM, standIn: true, since: 1 }),
  );
  let n = 1;
  const press = (data, who = MUM, secret = setting('webhookSecret')) =>
    fetch(`${G}/telegram`, {
      method: 'POST',
      headers: { 'x-telegram-bot-api-secret-token': secret },
      body: JSON.stringify({
        update_id: n++,
        callback_query: { id: 'x', from: { id: who }, data, message: { chat: { id: who, type: 'private' } } },
      }),
    });
  const son = `${T}/son`,
    git = (...a) =>
      execFileSync('git', ['-C', son, '-c', 'user.name=son', '-c', 'user.email=son@example.com', ...a])
        .toString()
        .trim();
  execFileSync('cp', ['-r', '/home/sprite/cheats-site', son]);
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'one');
  const push = () => {
    let out = '';
    const p = spawn('git', ['-C', son, 'push', `http://son:${key}@127.0.0.1:8090/site.git`, 'main']);
    p.stderr.on('data', (d) => {
      out += d;
    });
    return new Promise((r) => p.on('close', (code) => r({ code, out })));
  };
  const rings = () => phone.filter((c) => c.reply_markup?.inline_keyboard.length === 2),
    id = () => rings().at(-1).reply_markup.inline_keyboard[0][0].callback_data.split(':')[1];
  const status = (i) => db.prepare('SELECT status, reason FROM asks WHERE id = ?').get(i);
  const one = push();
  await wait(() => rings().length === 1);
  const a = id();
  check(
    'a yes from another phone does nothing',
    (await press(`yes:${a}`, 999)).status === 200 && status(a).status === 'ringing',
  );
  check(
    'a yes that does not come from Telegram is refused',
    (await press(`yes:${a}`, MUM, 'guess')).status === 403 && status(a).status === 'ringing',
  );
  writeFileSync(`${son}/style.css`, `${readFileSync(`${son}/style.css`)}\n/* one more thing */\n`);
  git('commit', '-qam', 'two');
  const two = push();
  await wait(() => rings().length === 2);
  const b = id(),
    first = await one;
  await press(`yes:${a}`);
  check(
    'new code while it rings: the first call is over, and its yes is worth nothing',
    first.code !== 0 && /This call is over/.test(first.out) && status(a).status === 'replaced',
  );
  const sha = git('rev-parse', 'HEAD');
  appendFileSync(`${T}/gate/held/${sha}.tar`, 'swapped');
  await press(`yes:${b}`);
  const second = await two;
  check(
    'files swapped behind her back after she was asked: her yes does not send them',
    second.code !== 0 && status(b).status === 'failed' && /not the files she approved/.test(second.out),
  );
  console.log(second.out.match(/She said yes.*/)?.[0].trim());
} catch (e) {
  console.error(e.message);
  checks.push(false);
}
stop(checks.length === 4 && checks.every(Boolean) ? 0 : 1);
