// The whole rule: checks first, then mum. She can refuse; nobody can skip a check.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { understand, wish } from './words.js';
import { clock, isNight, nextMorning, sentence } from './facts.js';
import { seal } from './identity.js';
import { createPapers } from './papers.js';
import { TEXTS } from './texts.js';
import { createWishes } from './wishes.js';

const HALF_HOUR = 30 * 60000;
const hhmm = (ms, tz) => {
  const { h, m } = clock(ms, tz);
  return `${h}:${String(m).padStart(2, '0')}`;
};

export function createFlow({ db, tg, cell, prod, id, ears, coder, cfg, now = Date.now, log = console.error }) {
  const T = TEXTS[cfg.lang ?? 'fr'];
  const waiting = new Map(); // ask id -> function that wakes the git push still on the line
  const mum = () => db.setting('mum');
  const papers = createPapers({ db, tg, id, now, log, decide: (...a) => decide(...a) });
  const git = (args, opt) =>
    execFileSync('git', ['-C', cfg.repo, ...args], { maxBuffer: 64 << 20, ...opt })
      .toString()
      .trim();
  const head = () => {
    try {
      return git(['rev-parse', '--verify', '-q', 'refs/heads/main']);
    } catch {
      return '0'.repeat(40);
    }
  };
  const quietly = (p) => Promise.resolve(p).catch((e) => log('telegram:', e.message));
  const wishes = createWishes({ db, tg, cell, coder, cfg, head, T, now, log, mum, quietly });

  // Sends to production exactly the files that were checked and that she said yes to.
  async function publish(ask) {
    const tar = readFileSync(`${cfg.data}/held/${ask.sha}.tar`);
    if (createHash('sha256').update(tar).digest('hex') !== ask.tar_hash)
      throw new Error('these are not the files she approved');
    if (head() !== ask.old) throw new Error('the site changed since she was asked');
    const checkpoint = await prod.checkpoint(`before-${ask.id}-${now()}`);
    await prod.release(tar, {
      sha: ask.sha,
      ask: ask.id,
      at: now(),
      by: ask.stand_in ? 'stand-in' : ask.channel === 'daylight' ? 'daylight' : 'mum',
    });
    db.update(ask.id, { checkpoint, published_at: now(), status: 'published' });
  }

  async function runChecks(push) {
    if (push.secrets === 'found') return 'There is a password or a key in this code.';
    if (push.secrets !== 'none') return 'The search for passwords did not run.';
    const r = await cell.run(readFileSync(`${cfg.data}/held/${push.sha}.tar`)).catch((e) => {
      log('cell:', e.message);
      return null;
    });
    if (!r) return 'The test cell does not answer. Try again in a minute.';
    return r.ok ? null : `The tests failed: ${r.why}`;
  }

  async function handlePush(push, say) {
    const t = now(),
      who = mum();
    const quiet = db.setting('quiet');
    const ask = db.addAsk({ ...push, now: t });
    const stop = (status, reason) => {
      db.update(ask.id, { status, reason, stand_in: who?.standIn ? 1 : 0 });
      say(reason);
      return 1;
    };

    say('checking your code before bothering her…');
    const broken = await runChecks(push);
    if (broken) {
      stop('blocked', broken);
      say('I am not waking her up for that.');
      return 1;
    }
    say('checks passed.');

    if (!cfg.always && !isNight(t, cfg.tz)) {
      db.update(ask.id, { status: 'approved', channel: 'daylight' });
      return (await finish(ask.id, say)) ? 0 : 1;
    }
    if (!who) return stop('blocked', 'Mum is not on the line yet. Nothing goes live without her.');
    const hushed = quiet && quiet.until > t ? quiet : null;
    if (hushed?.why === 'eat')
      return stop('refused', `She said to eat first. Try again after ${hhmm(hushed.until, cfg.tz)}.`);
    for (const o of db.where("status IN ('ringing', 'held')"))
      if (db.claim(o.id, ['ringing', 'held'], 'replaced')) {
        waiting.get(o.id)?.wake();
        quietly(tg.close(o, T.changedMind));
      }
    const since = t - 12 * 3600000;
    const tries = db.where("created_at > ? AND status != 'blocked' AND kind = 'push'", since).length;
    const undone =
      db.where("status IN ('published', 'undone') ORDER BY published_at DESC LIMIT 1")[0]?.status === 'undone';
    const told = (lang) =>
      sentence({ files: push.facts.files, tries, now: t, tz: cfg.tz, plea: push.plea, undone, lang });
    db.update(ask.id, {
      sentence: told(cfg.lang),
      sentence_en: told('en'),
      status: hushed ? 'held' : 'ringing',
      stand_in: who.standIn ? 1 : 0,
    });
    if (hushed) {
      say('She said to sleep. She will be asked in the morning. Your code is safe with her.');
      return 1;
    }

    say(who.standIn ? 'calling the person standing in for your mother…' : 'calling your mother…');
    try {
      db.update(ask.id, { message_id: (await tg.ring(db.ask(ask.id))).message_id });
    } catch (e) {
      log(e.message);
      db.claim(ask.id, ['ringing'], 'failed');
      say('Her phone cannot be reached. Nothing goes live.');
      return 1;
    }

    const line = { over: null, wake: null },
      answered = new Promise((r) => {
        line.wake = r;
      });
    let hangUp;
    line.over = new Promise((r) => {
      hangUp = r;
    });
    waiting.set(ask.id, line);
    let last = 0;
    const bell = setInterval(() => {
      const s = Math.floor((now() - t) / 1000);
      if (s - last >= 5) {
        last = s;
        say(`ringing… (${s} s)`);
      }
    }, 500);
    const gaveUp = await Promise.race([answered, new Promise((r) => setTimeout(r, cfg.wait, 'late').unref())]);
    clearInterval(bell);
    waiting.delete(ask.id);
    if (gaveUp === 'late' && db.claim(ask.id, ['ringing'], 'held')) {
      say('She is asleep. Your code stays with her until she answers.');
      return 1;
    }

    const a = db.ask(ask.id);
    if (a.status === 'replaced') {
      say('You pushed something else. This call is over.');
      return 1;
    }
    say(`She said: « ${a.words} »`);
    if (a.status !== 'approved') {
      say('Your code is put aside, not lost.');
      return 1;
    }
    const live = await finish(ask.id, say);
    hangUp();
    return live ? 0 : 1;
  }

  async function finish(id, say = () => {}) {
    try {
      await publish(db.ask(id));
      say(`It is live: ${cfg.siteUrl}`);
      if (db.ask(id).channel !== 'daylight') quietly(tg.say(T.live, id));
      return true;
    } catch (e) {
      log('publish:', e.message);
      db.update(id, { status: 'failed', reason: e.message });
      say(`She said yes, but it did not go live: ${e.message}.`);
      quietly(tg.say(T.failed));
      return false;
    }
  }

  // An answer from her phone. It counts once, for one exact version.
  async function decide(id, verdict, words, channel, proven = false) {
    const ask = db.ask(id);
    if (!ask) return 'unknown';
    if (!['ringing', 'held', 'shown'].includes(ask.status)) return 'too late';
    const hers = ask.kind === 'wish';
    if (verdict === 'yes' && !proven && !(await papers.prove({ id, words, channel }))) return 'who are you';
    const onTheLine = waiting.get(id),
      was = ask.status;
    if (!db.claim(id, ['ringing', 'held', 'shown'], verdict === 'yes' ? 'approved' : 'refused')) return 'too late';
    db.update(id, { words, channel, answered_at: now(), seal: verdict === 'yes' && mum().id ? seal(mum().id) : '' });
    if (!hers) cfg.onAnswer?.(verdict);
    if (!hers && verdict === 'eat') db.set('quiet', { until: now() + HALF_HOUR, why: 'eat' });
    if (!hers && verdict === 'sleep') db.set('quiet', { until: nextMorning(now(), cfg.tz), why: 'sleep' });
    quietly(tg.close(ask, T.answered(words)));
    if (onTheLine) {
      onTheLine.wake();
      if (verdict === 'yes') await onTheLine.over;
    } else if (verdict === 'yes') await publishLate(ask);
    return was;
  }

  // His laptop is closed by now: the gate takes the commit out of quarantine by itself.
  async function publishLate(ask) {
    const fresh = db.ask(ask.id);
    if (head() !== ask.old) {
      db.update(ask.id, { status: 'failed', reason: 'the site changed since she was asked' });
      return;
    }
    if (ask.kind !== 'wish')
      git(['index-pack', '--stdin'], { input: readFileSync(`${cfg.data}/held/${ask.sha}.pack`) });
    if (await finish(fresh.id)) {
      git(['update-ref', 'refs/heads/main', ask.sha, ask.old]);
      if (ask.kind === 'wish') cfg.onWish?.(ask);
    }
  }

  async function undo(words, id) {
    words ??= T.undoWords;
    const last = db.where("status = 'published' AND checkpoint != '' ORDER BY published_at DESC LIMIT 1")[0];
    if (!last || (id && last.id !== id)) {
      await tg.say(T.nothingToUndo);
      return false;
    }
    try {
      await prod.restore(last.checkpoint);
    } catch (e) {
      log('undo:', e.message);
      await tg.say(T.undoFailed);
      return false;
    }
    db.update(last.id, { status: 'undone', reason: words });
    // Git forgets it too. Otherwise his next small change would quietly bring back what she removed.
    try {
      git(
        /^0+$/.test(last.old)
          ? ['update-ref', '-d', 'refs/heads/main', last.sha]
          : ['update-ref', 'refs/heads/main', last.old, last.sha],
      );
    } catch (e) {
      log('undo, git:', e.message);
    }
    await tg.say(T.undone);
    return true;
  }

  // Everything that arrives from Telegram. Only the phone that was invited can answer.
  async function update(u) {
    const cb = u.callback_query,
      m = u.message;
    const from = cb?.from ?? m?.from,
      chat = cb ? cb.message?.chat : m?.chat;
    if (!from || chat?.type !== 'private') return;
    // Telegram repeats a message it thinks was lost. Rewinding twice would be a disaster.
    // After a quiet week its numbers may restart lower, so remember the numbers, not the highest one.
    const seen = db.setting('seen') ?? [];
    if (seen.includes(u.update_id)) return;
    db.set('seen', [...seen, u.update_id].slice(-200));
    const start = m?.text?.match(/^\/start (\S+)$/);
    if (start) return welcome(start[1], from, chat.id);
    if (mum()?.user !== from.id) {
      const guest = db.setting('guest');
      if (m && guest?.user === from.id && guest.until > now()) return quietly(papers.ask(T.signIn, guest));
      if (cb) return quietly(tg.answer(cb.id, 'Seule sa mère peut répondre.'));
      return;
    }
    if (cb) {
      const [verdict, id] = cb.data.split(':');
      if (verdict === 'undo') {
        quietly(tg.answer(cb.id, "D'accord…"));
        return undo(T.undoWords, Number(id));
      }
      if (!T.answers[verdict]) return;
      const r = await decide(Number(id), verdict, T.answers[verdict], 'button');
      return quietly(
        tg.answer(
          cb.id,
          {
            'too late': 'Trop tard, cette demande est finie.',
            unknown: 'Trop tard, cette demande est finie.',
            'who are you': "Montre-moi d'abord que c'est toi.",
          }[r] ?? "C'est noté.",
        ),
      );
    }
    if (m.text) return hear(m.text, 'text');
    if (m.voice) return hearVoice(m.voice);
  }

  async function hearVoice(voice) {
    if (!tg.listens || !ears.ready) return quietly(tg.say(T.noEars));
    if (voice.duration > 60) return quietly(tg.say(T.tooLong));
    return listen(() => tg.download(voice.file_id), voice.mime_type || 'audio/ogg');
  }

  async function listen(sound, type, languages) {
    let audio, said;
    try {
      audio = await sound();
      said = await ears.hear(audio, type, languages);
    } catch (e) {
      log('voice:', e.message);
      return quietly(tg.say(T.deaf));
    }
    const ask = open();
    if (ask && cfg.keepVoices) {
      mkdirSync(`${cfg.data}/voices`, { recursive: true });
      writeFileSync(`${cfg.data}/voices/${ask.id}-${now()}.oga`, audio);
    }
    return hear(said.text, 'voice', said.verdict);
  }

  // Only something she has actually been shown can be answered.
  const open = () =>
    db.where("status IN ('ringing', 'held', 'shown') AND message_id IS NOT NULL ORDER BY id DESC LIMIT 1")[0];

  async function hear(words, channel, verdict = understand(words)) {
    if (channel === 'text' && words.length > 200) return quietly(tg.say(T.unclear(''))); // a whole letter pasted here is not an answer, whatever words are in it
    if (verdict === 'undo') return undo(words);
    const ask = open(),
      wanted = verdict === 'unclear' && wish(words);
    if (wanted) return wishes.ask(words, channel, wanted);
    if (!ask) return quietly(tg.say(T.nothingAsked));
    if (verdict === 'unclear') return quietly(tg.say(T.unclear(channel === 'voice' ? words.slice(0, 200) : '')));
    return decide(ask.id, verdict, words.trim().slice(0, 200), channel);
  }

  async function welcome(code, from, chat) {
    const inv = db.setting('invite');
    if (!inv || inv.hash !== createHash('sha256').update(code).digest('hex') || inv.until < now()) return;
    db.set('invite', null);
    if (!inv.standIn) {
      // until she has signed in, anything she writes gets her a fresh link
      const guest = { user: from.id, chat, name: from.first_name };
      db.set('guest', { ...guest, until: now() + 86400000 });
      return quietly(papers.ask(T.signIn, guest));
    }
    if (mum()?.id) return quietly(tg.say('Sa vraie mère est là. Personne ne répond à sa place.', null, chat));
    db.set('quiet', null);
    db.set('mum', { user: from.id, chat, standIn: true, since: now() });
    return quietly(tg.say('Répétition : tu joues le rôle de la mère. Tes réponses seront marquées « répétition ».'));
  }

  // At 8:00 the gate asks again about what she slept through.
  async function morning() {
    // Once, the next morning. If she does not want to answer, she is left alone.
    for (const a of db.where("status = 'held' AND created_at > ?", now() - 86400000))
      await quietly(tg.ring(a, true).then((m) => db.update(a.id, { message_id: m.message_id })));
  }

  // Rehearsals only: the visitor closed the page while it was ringing. Same as nobody answering.
  const hangUp = () => {
    for (const line of waiting.values()) line.wake('late');
  };

  return { handlePush, hangUp, decide, update, hear, listen, morning, undo, wish: wishes.ask, signed: papers.signed };
}
