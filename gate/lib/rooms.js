// Rehearsals. Each visitor stands in for the mother, in a room of their own: their own repository, their own
// live page, their own registry in memory. Same rules, same hook, a real git push. The real phone never rings.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDb } from './db.js';
import { createFlow } from './flow.js';

const MINUTE = 60000,
  NIGHT = (3 - 1) * 60 * MINUTE + 12 * MINUTE; // 3:12 in Tunis, all year round
const PLEAS = {
  en: ['two minutes, I promise', 'mum please, it is one line', 'this is really the last one'],
  fr: ['deux minutes, promis', "maman s'il te plaît, c'est une ligne", "c'est vraiment le dernier"],
};
const hash = (s) => createHash('sha256').update(s).digest('hex');

export function createRooms({
  dir,
  here,
  cell,
  ears,
  coder,
  gateUrl,
  wait = 2 * MINUTE,
  atOnce = 6,
  count = () => {},
  log = console.error,
}) {
  const rooms = new Map(),
    line = [];
  let ringing = 0;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const seed = prepare(`${dir}/seed`, `${here}/rehearsal`);

  // The son's repository. Fixed dates make the versions identical for every visitor, so the cell checks them once.
  function prepare(to, from) {
    const git = (...a) =>
      execFileSync('git', ['-C', to, ...a], {
        env: {
          PATH: process.env.PATH,
          HOME: to,
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_AUTHOR_NAME: 'her son',
          GIT_AUTHOR_EMAIL: 'son@example.com',
          GIT_COMMITTER_NAME: 'her son',
          GIT_COMMITTER_EMAIL: 'son@example.com',
          GIT_AUTHOR_DATE: '2026-12-31T02:11:00Z',
          GIT_COMMITTER_DATE: '2026-12-31T02:11:00Z',
        },
      })
        .toString()
        .trim();
    mkdirSync(to, { recursive: true });
    git('init', '-q', '-b', 'main');
    cpSync(`${from}/before`, to, { recursive: true });
    git('add', '-A');
    git('commit', '-qm', 'Harissa by Post');
    const before = git('rev-parse', 'HEAD');
    cpSync(`${from}/after`, to, { recursive: true });
    git('add', '-A');
    git('commit', '-qm', 'Nicer pay page');
    return { dir: to, wishDate: Date.parse('2026-12-31T02:16:00Z'), before, after: git('rev-parse', 'HEAD'), git };
  }

  // A free model answers about fifty times a day. The same wish on the same site is only written once, and most of the day is kept for her.
  const written = new Map();
  let day = '',
    used = 0;
  const shared = (room) => ({
    ready: Boolean(coder?.ready),
    write(words, files) {
      const k = hash(
          JSON.stringify([
            words
              .toLowerCase()
              .replace(/[^\p{L}\p{N}]+/gu, ' ')
              .trim(),
            files,
          ]),
        ),
        today = new Date().toDateString();
      if (day !== today) {
        day = today;
        used = 0;
      }
      if (!written.has(k)) {
        if (used >= 30 || (room.written = (room.written ?? 0) + 1) > 4)
          return Promise.reject(new Error('no more wishes for strangers today'));
        used += 1;
        if (written.size > 500) written.clear();
        written.set(
          k,
          coder
            .left()
            .then((n) => {
              if (n < 15) throw new Error('the last answers of the day are kept for her');
              return coder.write(words, files);
            })
            .catch((e) => {
              written.delete(k);
              throw e;
            }),
        );
      }
      return written.get(k);
    },
  });

  function open(lang) {
    const token = randomBytes(16).toString('hex'),
      key = randomBytes(18).toString('hex'),
      home = join(dir, token),
      born = Date.now();
    const events = [],
      listeners = new Set();
    const room = {
      token,
      lang,
      home,
      keyHash: hash(key),
      tries: 0,
      busy: false,
      seen: born,
      events,
      listeners,
      languages: lang === 'fr' ? ['fr', 'ar-TN'] : ['en', 'fr'],
      tell(type, data = {}) {
        const e = { id: events.length + 1, type, ...data };
        events.push(e);
        for (const f of listeners) f(e);
      },
    };
    execFileSync('git', ['clone', '-q', '--bare', '--shared', seed.dir, `${home}/site.git`]);
    const repo = `${home}/site.git`,
      git = (...a) => execFileSync('git', ['-C', repo, ...a]);
    git('update-ref', 'refs/heads/main', seed.before);
    for (const [k, v] of [
      ['receive.advertisePushOptions', 'true'],
      ['receive.denyDeletes', 'true'],
      ['core.hooksPath', `${here}/hooks`],
    ])
      git('config', k, v);
    const unpack = (tar) => {
      rmSync(`${home}/live`, { recursive: true, force: true });
      mkdirSync(`${home}/live`);
      execFileSync('tar', ['-x', '-C', `${home}/live`], { input: tar });
    };
    unpack(git('archive', '--format=tar', seed.before));

    const db = openDb(':memory:');
    db.set('mum', { user: 'visitor', chat: 'visitor', standIn: true });
    const phone = {
      listens: true,
      ring: async (ask) => {
        room.tell('ring', { ask: ask.id, sentence: ask.sentence });
        return { message_id: ask.id };
      },
      say: async (text, undo) => room.tell('say', { text, undo: undo ?? null }),
      show: async (ask) => {
        room.tell('shown', { ask: ask.id, sentence: ask.sentence, by: ask.facts.by, page: room.look });
        return { message_id: ask.id };
      },
      close: async (ask, text) => room.tell('answered', { ask: ask.id, text }),
      answer: async () => {},
    };
    const prod = {
      // the visitor's own page, with its own way back
      async checkpoint(id) {
        cpSync(`${home}/live`, `${home}/${id}`, { recursive: true });
        return id;
      },
      async restore(id) {
        rmSync(`${home}/live`, { recursive: true, force: true });
        cpSync(`${home}/${id}`, `${home}/live`, { recursive: true });
        room.tell('page', { version: 'before' });
      },
      async release(tar, info) {
        unpack(tar);
        room.tell('page', { version: info.sha.slice(0, 7) });
      },
    };
    const today = Math.floor(born / 86400000) * 86400000,
      now = () => today + NIGHT + (Date.now() - born);
    const draft = ({ after, page }) => {
      rmSync(`${home}/draft`, { recursive: true, force: true });
      mkdirSync(`${home}/draft`);
      execFileSync('tar', ['-x', '-C', `${home}/draft`], { input: after });
      room.look = page;
    };
    // Her son finds out the way he would: in his git log.
    const found = (ask) => {
      room.tell('line', { text: '$ git fetch mum && git log -1 --stat mum/main' });
      const log = execFileSync('git', ['-C', repo, 'log', '-1', '--stat', '--no-color', ask.sha], {
        env: { ...process.env, TZ: 'Africa/Tunis' },
      }).toString();
      for (const l of log.split('\n')) if (l.trim()) room.tell('line', { text: l });
      room.tell('hers', { version: ask.sha.slice(0, 7) });
    };
    room.flow = createFlow({
      db,
      tg: phone,
      cell: cached,
      prod,
      ears,
      coder: shared(room),
      id: { ready: false },
      now,
      log,
      cfg: {
        data: home,
        repo,
        tz: 'Africa/Tunis',
        always: true,
        wait,
        lang,
        wishDate: seed.wishDate,
        preview: draft,
        onWish: found,
        onAnswer: (verdict) => {
          count(verdict);
          room.tell('verdict', { verdict });
        },
        siteUrl: `${gateUrl}/v/${token.slice(0, 6)}…`,
      },
    });
    room.db = db;
    rooms.set(token, room);
    // The son pushes from his own repository, through the public address, exactly like the real one.
    room.push = () => {
      if (room.busy) return false;
      room.busy = true;
      const plea = PLEAS[lang][Math.min(room.tries, 2)];
      room.tries += 1;
      if (ringing >= atOnce) {
        line.push(() => (room.listeners.size ? start(plea) : skip()));
        room.tell('queue', { before: line.length });
      } else start(plea);
      return true;
    };
    const skip = () => {
      room.busy = false;
      line.shift()?.();
    }; // she left before her turn
    function start(plea) {
      ringing += 1;
      room.tell('line', { text: `$ git push -o "${plea}" mum main` });
      const p = spawn('git', ['push', '-o', plea, `${gateUrl}/v/${token}/site.git`, 'main'], {
        cwd: seed.dir,
        env: {
          PATH: process.env.PATH,
          HOME: home,
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_TERMINAL_PROMPT: '0',
          GIT_CONFIG_COUNT: '1',
          GIT_CONFIG_KEY_0: 'http.extraHeader',
          GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`son:${key}`).toString('base64')}`,
        },
      });
      let rest = '';
      const read = (d) => {
        const l = (rest + d).split(/\r?\n|\r/);
        rest = l.pop();
        for (const t of l) if (t.trim()) room.tell('line', { text: t.replaceAll(token, 'you').trimEnd() });
      };
      p.stdout.on('data', read);
      p.stderr.on('data', read);
      p.on('close', (code) => {
        room.busy = false;
        room.seen = Date.now();
        room.tell('end', { code });
        ringing -= 1;
        line.shift()?.();
      });
    }
    return room;
  }

  // Same files, same answer: a version the cell has already passed is not sent again.
  const passed = new Map(),
    content = (tar) => hash(tar[156] === 103 ? tar.subarray(1024) : tar); // git writes the commit's name first: other words, same files
  const cached = {
    run(tar) {
      const k = content(tar);
      if (!passed.has(k))
        passed.set(
          k,
          cell.run(tar).then(
            (r) => {
              if (!r.ok) passed.delete(k);
              return r;
            },
            (e) => {
              passed.delete(k);
              throw e;
            },
          ),
        );
      return passed.get(k);
    },
  };

  async function answer(room, verdict) {
    room.seen = Date.now();
    const ask = room.db.where("status IN ('ringing', 'shown') AND message_id IS NOT NULL ORDER BY id DESC LIMIT 1")[0];
    if (!ask) return false;
    await room.flow.update({
      update_id: `b${room.events.length}-${Math.random()}`,
      callback_query: {
        id: '-',
        from: { id: 'visitor' },
        data: `${verdict}:${ask.id}`,
        message: { chat: { id: 'visitor', type: 'private' } },
      },
    });
    return true;
  }
  const settled = (room) => room.db.where("status IN ('published', 'refused', 'undone') ORDER BY id DESC LIMIT 1")[0];

  // What he was about to do. Shown afterwards, because she never sees code while she decides.
  const diff = () =>
    seed
      .git('diff', '--unified=0', '--no-color', seed.before, seed.after)
      .split('\n')
      .filter((l) => /^[+-](?![+-]{2} )/.test(l));

  function sweep() {
    for (const [t, r] of rooms)
      if (!r.busy && Date.now() - r.seen > 60 * MINUTE) {
        rooms.delete(t);
        rmSync(r.home, { recursive: true, force: true });
      }
  }
  setInterval(sweep, 5 * MINUTE).unref();
  const warm = () =>
    cached.run(execFileSync('git', ['-C', seed.dir, 'archive', '--format=tar', seed.after])).then(
      (r) => log(`rehearsal checked: ${r.ok}`),
      (e) => log('rehearsal:', e.message),
    );
  return { open, get: (t) => rooms.get(t), answer, diff, settled, warm, size: () => rooms.size };
}
