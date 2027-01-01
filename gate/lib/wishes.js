// She can ask for a change too. It is written, limited, checked in the cell, shown to her before and after,
// and it only goes live if she likes what she sees. The commit carries her name.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { apply, bigger, letters } from './coder.js';
import { SIZE, lettersOnly, things } from './facts.js';

export function createWishes({ db, tg, cell, coder, cfg, head, T, now, log, mum, quietly }) {
  const git = (args, opt) => execFileSync('git', ['-C', cfg.repo, ...args], { maxBuffer: 64 << 20, ...opt });
  const siteFiles = (sha) =>
    Object.fromEntries(
      git(['ls-tree', '-r', '--name-only', sha])
        .toString()
        .split('\n')
        .filter((f) => /^[\w./-]+\.(html|css)$/.test(f) && !/(^|\/)tests?\//.test(f))
        .map((f) => [f, git(['show', `${sha}:${f}`]).toString()]),
    );

  function commit(old, before, after, { words, channel, by }) {
    const index = `${cfg.data}/wish-${process.pid}-${Math.random().toString(36).slice(2)}`,
      env = { ...process.env, GIT_INDEX_FILE: index };
    const name = mum().standIn ? 'Mum (rehearsal)' : 'Mum',
      at = `${Math.floor((cfg.wishDate ?? now()) / 1000)} +0100`; // her clock, in Tunis
    try {
      git(['read-tree', old], { env });
      for (const f of Object.keys(after))
        if (after[f] !== before[f])
          git(
            [
              'update-index',
              '--cacheinfo',
              `100644,${git(['hash-object', '-w', '--stdin'], { input: after[f] }).toString().trim()},${f}`,
            ],
            { env },
          );
      const tree = git(['write-tree'], { env }).toString().trim();
      return git(
        [
          'commit-tree',
          tree,
          '-p',
          old,
          '-m',
          words,
          '-m',
          `Asked-by: ${name}, ${channel === 'voice' ? 'out loud' : 'in writing'}\nWritten-by: ${by}`,
        ],
        {
          env: {
            ...process.env,
            GIT_AUTHOR_NAME: name,
            GIT_AUTHOR_EMAIL: 'mum@git-push-mum.invalid',
            GIT_AUTHOR_DATE: at,
            GIT_COMMITTER_NAME: 'the gate',
            GIT_COMMITTER_EMAIL: 'gate@git-push-mum.invalid',
            GIT_COMMITTER_DATE: at,
          },
        },
      )
        .toString()
        .trim();
    } finally {
      rmSync(index, { force: true });
    }
  }

  // The same checks as for her son. Nobody skips them, not even her.
  async function attempt(writer, old, before, words, channel, kind) {
    const { edits, by } = await writer(words, before),
      after = apply(before, edits, words);
    if (Object.keys(after).every((f) => after[f] === before[f])) throw new Error('nothing changed');
    if (kind === 'bigger' && letters(after) <= letters(before)) throw new Error('the letters are not bigger');
    const sha = commit(old, before, after, { words, channel, by });
    const leaks = spawnSync(
      process.env.GITLEAKS || 'gitleaks',
      ['stdin', '--no-banner', '--redact', '--exit-code', '3', '--log-level', 'error'],
      { input: git(['show', sha]) },
    );
    if (leaks.status !== 0) throw new Error('the search for passwords did not pass');
    const tar = git(['archive', '--format=tar', sha]),
      r = await cell.run(tar);
    if (!r.ok) throw Object.assign(new Error(`the tests failed: ${r.why}`), { why: 'tests' });
    return { sha, tar, by, after };
  }

  async function ask(words, channel, kind) {
    const old = head();
    words = words.trim().slice(0, 140);
    if (/^0+$/.test(old)) {
      await tg.say(T().noSite);
      return false;
    }
    quietly(tg.say(T().working(words)));
    const before = siteFiles(old),
      writers = [...(coder?.ready ? [coder.write] : []), ...(kind === 'bigger' ? [bigger] : [])];
    let done = null,
      why;
    for (const w of writers) {
      try {
        done = await attempt(w, old, before, words, channel, kind);
        break;
      } catch (e) {
        why = e.why ?? why;
        log('wish:', e.message);
      }
    }
    if (!done) {
      await tg.say(T().cannot[why] ?? T().cannot.tonight);
      return false;
    }
    for (const o of db.where("status = 'shown'"))
      if (db.claim(o.id, ['shown'], 'replaced')) quietly(tg.close(o, T().otherWish));
    writeFileSync(`${cfg.data}/held/${done.sha}.tar`, done.tar);
    const files = git(['diff', '--numstat', '--no-renames', old, done.sha])
      .toString()
      .trim()
      .split('\n')
      .map((l) => {
        const [add, del, name] = l.split('\t');
        return { name, add: Number(add) || 0, del: Number(del) || 0 };
      });
    const size = lettersOnly(before, done.after),
      what = (lang) => (size ? SIZE[lang] : things(files, lang));
    const row = db.addAsk({
      sha: done.sha,
      old,
      tarHash: createHash('sha256').update(done.tar).digest('hex'),
      plea: '',
      facts: { files, by: done.by },
      now: now(),
    });
    db.update(row.id, {
      kind: 'wish',
      sentence: T().wished(words, what(T().lang)),
      sentence_en: `She asked: “${words}”\nWhat changed: ${what('en')}. Written by ${done.by}.`,
      stand_in: mum().standIn ? 1 : 0,
    });
    const url = await cfg.preview?.({
      id: row.id,
      before: git(['archive', '--format=tar', old]),
      after: done.tar,
      page: files.find((f) => f.name.endsWith('.html'))?.name ?? 'index.html',
    });
    const m = await tg.show(db.ask(row.id), url);
    db.update(row.id, { status: 'shown', message_id: m.message_id });
    return true;
  }
  return { ask };
}
