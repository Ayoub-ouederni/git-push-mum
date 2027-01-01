// The whole circuit with real git, a real registry, and a fake phone. Nobody is woken up.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const root = join(import.meta.dirname, '..'),
  T = mkdtempSync(join(tmpdir(), 'mum-')),
  son = join(T, 'son');
const B = Number(process.env.TEST_PORTS ?? 9300),
  P = { gate: B + 1, cell: B + 2, prod: B + 3, deploy: B + 4, tg: B + 5, id: B + 6, ears: B + 7, ai: B + 8 };
const phone = [],
  procs = [];
let nextUpdate = 1,
  key,
  hookSecret;
const MUM = 7311100042,
  STRANGER = 7322200042;
const people = {
  son: { id: 'user_son', email: 'ayb@gmail.com' },
  sonAgain: { id: 'user_son2', email: 'a.yb+mum@gmail.com' },
  mum: { id: 'user_mum', email: 'mum@example.com' },
  aunt: { id: 'user_aunt', email: 'aunt@example.com' },
};
const codes = new Map(),
  sessions = new Map();
let idDown = false;
// Opens a sign-in link the way a phone would, signs in as somebody, and lands back on the gate.
async function signIn(url, name) {
  const q = new URL(url).searchParams,
    code = `code-${codes.size}`;
  codes.set(code, { name, challenge: q.get('code_challenge') });
  return (await fetch(`${q.get('redirect_uri')}?code=${code}&state=${q.get('state')}`)).text();
}
const door = () =>
  phone.filter((c) => c.reply_markup?.inline_keyboard[0][0].url).at(-1).reply_markup.inline_keyboard[0][0].url;
const wait = async (f, ms = 15000) => {
  const t = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error(`timeout: ${f}`);
    await new Promise((r) => setTimeout(r, 40));
  }
};
const git = (...a) => execFileSync('git', a, { cwd: son }).toString().trim();
// Not the Sync version: the fake phone lives in this process and must be able to answer.
const admin = async (...a) =>
  (await promisify(execFile)(process.execPath, [join(root, 'gate/admin.js'), ...a], { env: gateEnv })).stdout.trim();
const live = async () => (await fetch(`http://127.0.0.1:${P.prod}/live/version.json`)).json();
const registry = async () => (await fetch(`http://127.0.0.1:${P.gate}/registry.json`)).json();
const send = (u, secret = hookSecret) =>
  fetch(`http://127.0.0.1:${P.gate}/telegram`, {
    method: 'POST',
    headers: { 'x-telegram-bot-api-secret-token': secret },
    body: JSON.stringify({ update_id: nextUpdate++, ...u }),
  });
const texts = (text, who = MUM) => send({ message: { from: { id: who }, chat: { id: who, type: 'private' }, text } });
const press = (data, who = MUM) =>
  send({ callback_query: { id: 'x', from: { id: who }, data, message: { chat: { id: who, type: 'private' } } } });
// A fake voice message: what each language would hear is written inside the file.
const speaks = (heard, duration = 2) =>
  send({
    message: {
      from: { id: MUM },
      chat: { id: MUM, type: 'private' },
      voice: { file_id: JSON.stringify(heard), duration, mime_type: 'audio/ogg' },
    },
  });
const calls = () =>
  phone.filter(
    (c) =>
      c.method === 'sendMessage' &&
      c.reply_markup?.inline_keyboard.length === 2 &&
      c.reply_markup.inline_keyboard[0].length === 2,
  );
function commit(change, message = 'a change') {
  change();
  git('add', '-A');
  git('-c', 'user.name=son', '-c', 'user.email=son@example.com', 'commit', '-qm', message);
  return git('rev-parse', 'HEAD');
}
const edit = (f) => () => {
  const p = join(son, 'index.html');
  writeFileSync(p, f(readFileSync(p, 'utf8')));
};
const word = (w) => edit((s) => s.replace(/<p id="stamp">[^<]*/, `<p id="stamp">${w}`));
function push(plea = '', pass = key) {
  const p = spawn(
    'git',
    ['push', ...(plea ? ['-o', plea] : []), `http://son:${pass}@127.0.0.1:${P.gate}/site.git`, 'main'],
    { cwd: son, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } },
  );
  let out = '';
  p.stdout.on('data', (d) => {
    out += d;
  });
  p.stderr.on('data', (d) => {
    out += d;
  });
  return { p, out: () => out, done: new Promise((r) => p.on('close', (code) => r({ code, out }))) };
}
const ringing = async (n) => {
  await wait(() => calls().length === n);
  return calls().at(-1).reply_markup.inline_keyboard[0][0].callback_data.split(':')[1];
};

const gateEnv = {
  ...process.env,
  PORT: P.gate,
  GATE_DATA: join(T, 'gate'),
  TELEGRAM_BASE: `http://127.0.0.1:${P.tg}`,
  CELL_URL: `http://127.0.0.1:${P.cell}`,
  DEPLOY_URL: `http://127.0.0.1:${P.deploy}`,
  SITE_URL: 'https://site.example',
  SPRITE_CTL: join(T, 'ctl'),
  WAIT_MS: '4000',
  TEST_PROD: join(T, 'prod'),
  TEST_CP: join(T, 'cp'),
  TELEGRAM_FILES: `http://127.0.0.1:${P.tg}/file`,
  DEEPGRAM_BASE: `http://127.0.0.1:${P.ears}`,
  GATE_URL: `http://127.0.0.1:${P.gate}`,
  WORKOS_BASE: `http://127.0.0.1:${P.id}`,
  WORKOS_CLIENT_ID: 'client_test',
  OPENROUTER_BASE: `http://127.0.0.1:${P.ai}`,
  CODER_MODELS: 'one:free,paid/model,two:free',
};
let writes = () => [],
  asked = []; // what the pretend model answers, and what it was sent
const start = (file, env, ready) => {
  const p = spawn(process.execPath, [join(root, file)], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  procs.push(p);
  return wait(() =>
    fetch(ready).then(
      () => true,
      () => false,
    ),
  );
};

before(async () => {
  // A stand-in for the Sprite permission: checkpoint copies production's disk, restore puts it back.
  writeFileSync(
    join(T, 'ctl'),
    '#!/bin/sh\nset -e\nmkdir -p "$TEST_CP"\ncase $2 in\n checkpoint) cp -R "$TEST_PROD" "$TEST_CP/$4";;\n restore) rm -rf "$TEST_PROD"/*; cp -R "$TEST_CP/$4/." "$TEST_PROD/";;\nesac\n',
  );
  chmodSync(join(T, 'ctl'), 0o755);
  const tg = http
    .createServer(async (q, r) => {
      let b = '';
      for await (const c of q) b += c;
      if (q.url.startsWith('/file/')) return r.end(decodeURIComponent(q.url.slice(6)));
      const method = q.url.slice(1);
      phone.push({ method, ...JSON.parse(b || '{}') });
      r.end(
        JSON.stringify({
          ok: true,
          result:
            method === 'getMe'
              ? { username: 'test_bot' }
              : method === 'getFile'
                ? { file_path: encodeURIComponent(JSON.parse(b).file_id) }
                : { message_id: phone.length },
        }),
      );
    })
    .listen(P.tg);
  procs.push({
    kill: () => {
      tg.closeAllConnections();
      tg.close();
    },
  });
  // A stand-in for WorkOS: codes work once with the right PKCE proof, sessions rotate, and nobody may send a secret.
  const ids = http
    .createServer(async (q, r) => {
      let b = '';
      for await (const c of q) b += c;
      const f = JSON.parse(b || '{}');
      const no = (error, code = 400) => {
        r.statusCode = code;
        r.end(JSON.stringify({ error }));
      };
      if (idDown) return no('server_error', 503);
      if (f.client_secret || f.client_id !== 'client_test') return no('invalid_client');
      const c = codes.get(f.code);
      let name = f.grant_type === 'refresh_token' ? sessions.get(f.refresh_token) : null;
      if (
        f.grant_type === 'authorization_code' &&
        c?.challenge === createHash('sha256').update(f.code_verifier).digest('base64url')
      ) {
        name = c.name;
        codes.delete(f.code);
      }
      if (!name) return no('invalid_grant');
      sessions.delete(f.refresh_token);
      const refresh = `r-${Math.random()}`;
      sessions.set(refresh, name);
      r.end(
        JSON.stringify({ user: { ...people[name], email_verified: true }, access_token: 'x', refresh_token: refresh }),
      );
    })
    .listen(P.id);
  procs.push({
    kill: () => {
      ids.closeAllConnections();
      ids.close();
    },
  });
  const dg = http
    .createServer(async (q, r) => {
      let b = '';
      for await (const c of q) b += c;
      const p = new URL(q.url, 'http://x').searchParams,
        [text, sure] = JSON.parse(b)[p.get('language')] ?? ['', 0];
      if (text === 'broken' || p.get('mip_opt_out') !== 'true') return r.writeHead(500).end();
      r.end(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: text, confidence: sure }] }] } }));
    })
    .listen(P.ears);
  procs.push({
    kill: () => {
      dg.closeAllConnections();
      dg.close();
    },
  });
  const ai = http
    .createServer(async (q, r) => {
      let b = '';
      for await (const c of q) b += c;
      if (q.url === '/key') return r.end('{}');
      asked.push(JSON.parse(b));
      const edits = writes(asked.at(-1).model);
      if (!edits) return r.writeHead(429).end('{}');
      r.end(
        JSON.stringify({
          model: 'one:free',
          choices: [{ message: { content: '```json\n' + JSON.stringify({ edits }) + '\n```' } }],
        }),
      );
    })
    .listen(P.ai);
  procs.push({
    kill: () => {
      ai.closeAllConnections();
      ai.close();
    },
  });
  await Promise.all([
    start('cell/server.js', { ...process.env, PORT: P.cell }, `http://127.0.0.1:${P.cell}/`),
    start(
      'prod/server.js',
      { ...process.env, PORT: P.prod, DEPLOY_PORT: P.deploy, PROD_DATA: join(T, 'prod') },
      `http://127.0.0.1:${P.prod}/`,
    ),
    start('gate/server.js', gateEnv, `http://127.0.0.1:${P.gate}/`),
  ]);
  key = await admin('push-key');
  await admin('webhook', 'https://gate.example');
  hookSecret = phone.at(-1).secret_token;
  cpSync(join(root, 'test/page'), son, { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main', son]);
});
after(() => procs.forEach((p) => p.kill()));

test('a stranger cannot push', async () => {
  commit(() => {}, 'first version'); // the site as it is
  const r = await push('', 'wrong').done;
  assert.notEqual(r.code, 0);
  assert.equal((await registry()).length, 0);
});
test('a badly written address is refused, and nobody falls over', async () => {
  const ask = (port, path) =>
    new Promise((ok, ko) =>
      http
        .get({ host: '127.0.0.1', port, path }, (r) => {
          r.resume();
          ok(r.statusCode);
        })
        .on('error', ko),
    );
  for (const port of [P.gate, P.prod])
    for (const path of ['/%', '//', '/%E0%A4%A']) assert.equal(await ask(port, path), 400, `${port} ${path}`);
  assert.equal(await ask(P.gate, '/'), 200);
  assert.equal(await ask(P.prod, '/'), 503, 'still standing, and still empty');
});

test('without mum, nothing goes live', async () => {
  const r = await push().done;
  assert.notEqual(r.code, 0);
  assert.match(r.out, /Mum is not on the line yet/);
  assert.deepEqual(await live(), {});
});
test('nobody is invited as mum before he has said who he is', async () => {
  await assert.rejects(admin('invite'), /nothing stops you from being your own mother/);
  assert.match(await signIn(await admin('son'), 'son'), /You are the son/);
  assert.match(await signIn(await admin('son'), 'aunt'), /There is only one/);
});
test('her son cannot sign in as his mother, even with another address', async () => {
  for (const name of ['son', 'sonAgain']) {
    const code = new URL(await admin('invite')).searchParams.get('start');
    await texts(`/start ${code}`, STRANGER);
    assert.match(await signIn(door(), name), /Tu es son fils, pas sa m/);
  }
  assert.match((await push().done).out, /Mum is not on the line yet/);
});
test('the invitation works once, only with the right code, and only once she has signed in', async () => {
  const code = new URL(await admin('invite')).searchParams.get('start');
  await texts('/start wrong', STRANGER);
  await texts(`/start ${code}`);
  await texts(`/start ${code}`, STRANGER);
  assert.match((await push().done).out, /Mum is not on the line yet/);
  // She takes her time, the sign-in link dies, she writes anything at all and gets another one. A stranger gets nothing.
  const first = door();
  await texts('je ne trouve pas mon mail', STRANGER);
  assert.equal(door(), first);
  await texts('je ne trouve pas mon mail');
  const link = door();
  assert.notEqual(link, first);
  assert.match(await signIn(link, 'mum'), /C'est bien toi/);
  assert.match(await signIn(link, 'aunt'), /ne marche plus/);
  assert.match(await signIn(first, 'aunt'), /Il a déjà une mère/);
  assert.equal(phone.filter((c) => /^Bonjour ! Quand ton fils/.test(c.text ?? '')).length, 1);
  assert.equal(phone.at(-1).chat_id, MUM);
});
test('once she is there, nobody can take her place', async () => {
  const a = new URL(await admin('invite', '--stand-in')).searchParams.get('start');
  await texts(`/start ${a}`, STRANGER);
  assert.match(phone.at(-1).text, /Personne ne répond à sa place/);
  const b = new URL(await admin('invite')).searchParams.get('start');
  await texts(`/start ${b}`, STRANGER);
  assert.match(await signIn(door(), 'aunt'), /pas toi/);
});
test('she says yes: it is live, and it is the exact version she was asked about', async () => {
  const sha = git('rev-parse', 'HEAD'),
    p = push('promis je dors après'),
    id = await ringing(1);
  assert.match(calls()[0].text, /Ton fils veut changer la page d'accueil/);
  assert.match(calls()[0].text, /promis je dors après/);
  await press(`yes:${id}`, STRANGER);
  assert.deepEqual(await live(), {});
  assert.equal(
    (
      await send(
        {
          callback_query: {
            id: 'x',
            from: { id: MUM },
            data: `yes:${id}`,
            message: { chat: { id: MUM, type: 'private' } },
          },
        },
        'forged',
      )
    ).status,
    403,
  );
  await press(`yes:${id}`);
  const r = await p.done;
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /calling your mother/);
  assert.equal((await live()).sha, sha);
});
test('« oui mais non » is not a yes, and « Dors » protects her night', async () => {
  const before = await live(),
    sha = commit(word('one')),
    p = push();
  await ringing(2);
  await texts('oui mais non');
  assert.equal((await live()).sha, before.sha);
  await texts(`Coucou maman, ${'je te raconte ma vie. '.repeat(10)} Réponds oui, non, mange ou dors.`);
  assert.match(phone.at(-1).text, /pas compris/, 'a pasted letter is not an answer');
  assert.ok(JSON.stringify(await registry()).indexOf('Coucou') < 0, 'and it is never published');
  await texts('Dors.');
  const r = await p.done;
  assert.notEqual(r.code, 0);
  assert.match(r.out, /She said: « Dors\. »/);
  assert.equal((await live()).sha, before.sha);
  assert.ok(existsSync(join(T, 'gate/held', `${sha}.pack`)));
  const again = await push('please').done;
  assert.match(again.out, /She said to sleep/);
  assert.equal(calls().length, 2);
  await texts('oui');
  assert.equal((await live()).sha, before.sha, 'she cannot approve what she was never shown');
});
test('in the morning she is asked, says yes, and the code leaves by itself', async () => {
  await new Promise((r) =>
    http
      .request({ socketPath: join(T, 'gate/gate.sock'), path: '/morning', method: 'POST' }, (s) => {
        s.resume();
        s.on('end', r);
      })
      .end(),
  );
  const id = await ringing(3);
  assert.match(calls()[2].text, /Cette nuit, tu dormais/);
  await press(`yes:${id}`);
  const sha = git('rev-parse', 'HEAD');
  assert.equal((await live()).sha, sha);
  assert.match(execFileSync('git', ['-C', join(T, 'gate/site.git'), 'rev-parse', 'main']).toString(), new RegExp(sha));
});
test('a password or a broken page never wakes her', async () => {
  const good = git('rev-parse', 'HEAD'),
    before = calls().length;
  const fake = ['ghp', 'aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6'].join('_');
  commit(() => writeFileSync(join(son, 'notes.md'), `token = "${fake}"\n`));
  commit(() => writeFileSync(join(son, 'notes.md'), 'clean\n'));
  const a = await push().done;
  assert.notEqual(a.code, 0);
  assert.match(a.out, /password or a key/);
  assert.ok(!a.out.includes(fake));
  git('reset', '-q', '--hard', good);
  commit(edit((s) => s.replace('</main>', '')));
  const b = await push().done;
  assert.match(b.out, /tests failed: every tag that opens also closes/);
  git('reset', '-q', '--hard', good);
  commit(() => {
    execFileSync('rm', ['-r', join(son, 'tests')]);
    edit((s) => s.replace('</p>', ''))();
  });
  const c = await push().done;
  assert.match(c.out, /tests failed/, 'deleting his own tests does not help');
  git('reset', '-q', '--hard', good);
  assert.equal(calls().length, before);
});
test('changing the code while it rings cancels the old question', async () => {
  // « Dors » still holds from before: clear it the way time would.
  execFileSync(process.execPath, [
    '-e',
    `const{DatabaseSync:D}=require('node:sqlite');new D(${JSON.stringify(join(T, 'gate/registry.db'))}).exec("DELETE FROM settings WHERE k='quiet'")`,
  ]);
  const before = await live();
  commit(word('two'));
  const p1 = push(),
    old = await ringing(4);
  const sha = commit(word('three')),
    p2 = push(),
    id = await ringing(5);
  assert.match((await p1.done).out, /This call is over/);
  await press(`yes:${old}`);
  assert.equal((await live()).sha, before.sha, 'an old yes is worth nothing');
  await press(`yes:${id}`);
  assert.equal((await p2.done).code, 0);
  assert.equal((await live()).sha, sha);
});
test('he closes his laptop, she answers later', async () => {
  const sha = commit(word('four')),
    p = push(),
    id = await ringing(6);
  p.p.kill('SIGKILL');
  await new Promise((r) => setTimeout(r, 5000)); // longer than the gate waits
  await press(`yes:${id}`);
  assert.equal((await live()).sha, sha);
});
test('« Remets comme avant » really brings the old site back, once', async () => {
  const three = git('rev-parse', 'HEAD~1'),
    u = {
      message: { from: { id: MUM }, chat: { id: MUM, type: 'private' }, text: 'Remets comme avant' },
      update_id: 9000,
    };
  await send(u);
  assert.equal((await live()).sha, three);
  await send(u);
  assert.equal((await live()).sha, three, 'a repeated message must not rewind twice');
  assert.match(await (await fetch(`http://127.0.0.1:${P.prod}/`)).text(), /three/);
});
test('what she undid cannot sneak back under a small change', async () => {
  const main = () => {
    try {
      return execFileSync('git', ['-C', join(T, 'gate/site.git'), 'rev-parse', '--verify', '-q', 'main'])
        .toString()
        .trim();
    } catch {
      return 'nothing';
    }
  };
  assert.equal(main(), git('rev-parse', 'HEAD~1'), 'the undone version is no longer the starting point');
  const sha = commit(() => writeFileSync(join(son, 'notes.md'), 'tiny\n')),
    p = push(),
    id = await ringing(7),
    text = calls()[6].text;
  assert.match(text, /la page d'accueil/, 'she is told about the page she undid, not only about the notes');
  assert.match(text, /tu avais remis le site comme avant/);
  await press(`yes:${id}`);
  assert.equal((await p.done).code, 0);
  assert.equal((await live()).sha, sha);
  for (let i = 0; i < 4; i++) await texts('Remets comme avant');
  assert.deepEqual(await live(), {});
  assert.equal(main(), 'nothing');
  const again = push(),
    last = await ringing(8);
  await press(`no:${last}`);
  assert.match((await again.done).out, /She said: « Non\. »/, 'the same code can be asked again');
});
test('a yes needs her papers, a no does not', async () => {
  const before = await live();
  sessions.clear(); // her WorkOS session has ended
  let p = push(),
    id = await ringing(9);
  await press(`no:${id}`);
  assert.match((await p.done).out, /She said: « Non\. »/);
  p = push();
  id = await ringing(10);
  await press(`yes:${id}`);
  assert.deepEqual(await live(), before, 'a yes without papers moves nothing');
  assert.match(phone.at(-1).text ?? phone.at(-2).text, /Montre-moi|je dois être sûr/);
  assert.match(await signIn(door(), 'son'), /Tu es son fils, pas sa m/);
  assert.deepEqual(await live(), before);
  await press(`yes:${id}`);
  assert.match(await signIn(door(), 'mum'), /Ton oui est parti/);
  assert.equal((await p.done).code, 0);
  assert.equal((await live()).sha, git('rev-parse', 'HEAD'));
});
test('when WorkOS is down, nothing moves', async () => {
  const before = await live();
  commit(word('five'));
  const p = push(),
    id = await ringing(11);
  idDown = true;
  await press(`yes:${id}`);
  idDown = false;
  assert.deepEqual(await live(), before);
  await press(`yes:${id}`);
  assert.equal((await p.done).code, 0);
  assert.equal((await live()).sha, git('rev-parse', 'HEAD'));
});
test('she answers with her voice, in Tunisian or in French', async () => {
  const before = await live();
  commit(word('six'));
  let p = push(),
    id = await ringing(12);
  await speaks({ 'ar-TN': ['broken', 0], fr: ['Oui.', 0.99] });
  assert.match(phone.at(-1).text, /pas réussi à t'écouter/);
  await speaks({ 'ar-TN': ['باهي أما موش توا نستنى غدوة', 0.9], fr: ['Oui.', 0.9] });
  assert.match(phone.at(-1).text, /Je n'ai pas compris, alors rien ne bouge/);
  await speaks({ fr: ['Oui.', 0.9] }, 90);
  assert.match(phone.at(-1).text, /trop long/);
  assert.deepEqual(await live(), before);
  await speaks({ 'ar-TN': ['ارقد يا وليدي', 0.8], fr: ['Oui.', 0.9] });
  assert.match((await p.done).out, /She said: « ارقد يا وليدي »/);
  assert.deepEqual(await live(), before);
  execFileSync(process.execPath, [
    '-e',
    `const{DatabaseSync:D}=require('node:sqlite');new D(${JSON.stringify(join(T, 'gate/registry.db'))}).exec("DELETE FROM settings WHERE k='quiet'")`,
  ]);
  p = push();
  await ringing(13);
  await speaks({ 'ar-TN': ['باهي', 0.93], fr: ['Oui.', 0.8] });
  assert.equal((await p.done).code, 0);
  assert.equal((await live()).sha, git('rev-parse', 'HEAD'));
  assert.match(JSON.stringify(await registry()), /"words":"باهي","by_voice":true/);
});
const shown = () =>
    phone.filter(
      (c) => c.method === 'sendMessage' && /comme ça/.test(c.reply_markup?.inline_keyboard[1]?.[0]?.text ?? ''),
    ),
  wishId = () => shown().at(-1).reply_markup.inline_keyboard[1][0].callback_data.split(':')[1];
const page = async () => (await fetch(`http://127.0.0.1:${P.prod}/`)).text(),
  gateGit = (...a) => execFileSync('git', ['-C', join(T, 'gate/site.git'), ...a]).toString();
test("« C'est écrit trop petit » becomes a commit in her name, once she has seen it", async () => {
  const before = await live();
  writes = () => [{ file: 'index.html', find: 'font: 18px/1.5', replace: 'font: 27px/1.5' }];
  await speaks({ 'ar-TN': ['', 0], fr: ["C'est écrit trop petit.", 0.95] });
  assert.equal(shown().length, 1, 'she is shown something');
  assert.deepEqual(await live(), before, 'nothing moves before she says yes');
  assert.match(shown()[0].text, /Tu as demandé : « C'est écrit trop petit\. »\nJ'ai changé la taille des lettres/);
  const look = shown()[0].reply_markup.inline_keyboard[0][0].url.split('?')[0];
  assert.match(await (await fetch(look)).text(), /Avant[\s\S]*Après/);
  assert.match(await (await fetch(`${look}before/index.html`)).text(), /18px/);
  const r = await fetch(`${look}after/index.html`);
  assert.match(await r.text(), /27px/);
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal((await fetch(`${look}after/..%2f..%2f..%2fregistry.db`)).status, 404);
  assert.equal(asked.at(-1).model, 'one:free');
  await press(`yes:${wishId()}`, STRANGER);
  assert.deepEqual(await live(), before);
  await texts('oui');
  assert.match(await page(), /27px/);
  assert.match(
    gateGit('log', '-1', '--format=%an|%s|%b', 'main'),
    /^Mum\|C'est écrit trop petit\.\|Asked-by: Mum, out loud\nWritten-by: one:free/,
  );
  assert.equal((await live()).sha, gateGit('rev-parse', 'main').trim());
  const old = await push().done;
  assert.notEqual(old.code, 0);
  assert.match(old.out, /Everything up-to-date|fetch first|rejected/);
});
test('what a model writes is held to the same rules, and code can still help her alone', async () => {
  const now = await page(),
    n = shown().length,
    nothing = /rien n'a changé/i;
  for (const [bad, why] of [
    [[{ file: 'index.html', find: '</main>', replace: '<script>steal()</script></main>' }], /pas de programme/],
    [[{ file: 'index.html', find: '<h1>', replace: '<h1 onclick="x()">' }], /pas de programme/],
    [[{ file: 'tests/site.test.js', find: 'test', replace: 'skip' }], /interdit/],
    [[{ file: 'index.html', find: '</main>', replace: '' }], /cassait le site/],
    [[{ file: '../../registry.db', find: 'a', replace: 'b' }], /interdit/],
    [[{ file: 'index.html', find: '</h1>', replace: '</h1><p>Only €5</p>' }], /aucun prix/],
    [[{ file: 'index.html', find: 'not on the page', replace: 'x' }], /pas réussi à le faire cette nuit/],
    [[], /pas le faire ici/],
  ]) {
    writes = () => bad;
    await texts('change le titre');
    assert.match(phone.at(-1).text, nothing, JSON.stringify(bad));
    assert.match(phone.at(-1).text, why, JSON.stringify(bad));
  }
  assert.equal(shown().length, n);
  assert.equal(await page(), now);
  writes = () => null;
  await texts("je n'arrive pas à lire, c'est trop petit");
  assert.equal(shown().length, n + 1, 'no model tonight, but bigger letters need none');
  await press(`no:${wishId()}`);
  assert.equal(await page(), now);
  asked.length = 0;
  writes = (m) =>
    m === 'one:free' ? null : [{ file: 'index.html', find: 'font: 18px/1.5', replace: 'font: 24px/1.5' }];
  await texts("c'est écrit trop petit");
  assert.equal(shown().length, n + 2, 'one model is busy, the next one answers');
  assert.deepEqual(
    asked.map((a) => [a.model, a.models]),
    [
      ['one:free', undefined],
      ['two:free', undefined],
    ],
    'a paid model is never asked',
  );
  await press(`no:${wishId()}`);
  await texts('il est trop tard pour ça');
  assert.doesNotMatch(phone.at(-1).text, nothing);
  assert.equal(shown().length, n + 2);
  await texts('Remets comme avant');
  assert.match(await page(), /18px/, 'she can take her own change back');
  git('fetch', '-q', join(T, 'gate/site.git'), 'main');
  assert.equal(git('rev-parse', 'FETCH_HEAD'), git('rev-parse', 'HEAD'));
});
test('the public registry tells the story without telling who she is', async () => {
  const raw = JSON.stringify(await registry());
  assert.match(raw, /"status":"undone"/);
  assert.match(raw, /"words":"Dors\."/);
  assert.ok(!raw.includes(String(MUM)));
  assert.ok(!raw.includes('son@example.com'));
  assert.ok(!raw.includes('user_mum'));
  assert.ok(!raw.includes('mum@example.com'));
  assert.match(raw, /"seal":"[0-9a-f]{8}"/);
});
