// « Is it really you? » A no never needs papers. A yes always does, and her son can never have hers.
import { createHash } from 'node:crypto';
import { samePerson } from './identity.js';

const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const HALF_HOUR = 30 * 60000;

export function createPapers({ db, tg, id, decide, now, log }) {
  // One link, for one person, that works once.
  function link(door) {
    const { state, verifier, url } = id.begin();
    const open = Object.entries(db.setting('doors') ?? {}).filter(([, d]) => d.until > now());
    db.set('doors', { ...Object.fromEntries(open), [sha(state)]: { ...door, verifier, until: now() + HALF_HOUR } });
    return url;
  }
  const ask = (text, door) => tg.link(text, "🙋‍♀️ C'est moi", link({ role: 'mum', ...door }), door.chat);

  // Asks WorkOS, at the very moment she says yes, whether her session still stands.
  async function prove(answer) {
    const m = db.setting('mum');
    if (m.standIn) return true;
    try {
      const p = await id.renew(m.refresh);
      db.set('mum', { ...m, refresh: p.refresh });
      if (p.id === m.id) return true;
    } catch (e) {
      log('papers:', e.message);
      if (!e.over) {
        await tg.say("Je n'arrive pas à vérifier que c'est toi. Rien n'a bougé. Réessaie dans une minute.");
        return false;
      }
    }
    await ask("Avant d'accepter ton oui, je dois être sûr que c'est toi.", { user: m.user, chat: m.chat, answer });
    return false;
  }

  // She comes back from the WorkOS page. Returns what that page should say.
  async function signed(state, code) {
    const { [sha(state)]: door, ...others } = db.setting('doors') ?? {};
    if (!door || door.until < now())
      return "Ce lien ne marche plus. Retourne dans Telegram et écris-moi un mot, je t'en donne un autre.";
    db.set('doors', others);
    const p = await id.finish(code, door.verifier),
      son = db.setting('son'),
      mum = db.setting('mum');
    if (!p.verified) return "Cette adresse e-mail n'est pas vérifiée. Rien n'a changé.";
    const me = { id: p.id, mailbox: p.mailbox };
    if (door.role === 'son') {
      if (son) return 'Her son is already known. There is only one.';
      if (mum?.id && samePerson(me, mum)) return 'You are his mother. You cannot be both.';
      db.set('son', me);
      return 'You are the son. From now on, you can never answer as your mother.';
    }
    if (!son || samePerson(me, son)) {
      db.set(
        'tricks',
        [...(db.setting('tricks') ?? []), { at: now(), what: 'her son tried to sign in as his mother' }].slice(-50),
      );
      await tg
        .say('Bien essayé. Tu es son fils, pas sa mère.', null, door.chat)
        .catch((e) => log('telegram:', e.message));
      return 'Bien essayé. Tu es son fils, pas sa mère.';
    }
    if (mum?.id && mum.id !== me.id) return "Il a déjà une mère, et ce n'est pas toi.";
    if (!mum?.id) {
      // what was asked during rehearsals is not hers to answer
      db.set('quiet', null);
      db.set('guest', null);
      for (const a of db.where("status IN ('ringing', 'held', 'shown')"))
        db.claim(a.id, ['ringing', 'held', 'shown'], 'replaced');
    }
    db.set('mum', {
      user: door.user,
      chat: door.chat,
      standIn: false,
      since: mum?.id ? mum.since : now(),
      ...me,
      refresh: p.refresh,
    });
    if (door.answer) {
      const r = await decide(door.answer.id, 'yes', door.answer.words, door.answer.channel, true);
      return r === 'too late'
        ? "C'est bien toi, mais il a envoyé autre chose entre-temps. Retourne voir Telegram."
        : "C'est bien toi. Ton oui est parti.";
    }
    await tg
      .say(
        "Bonjour ! Quand ton fils voudra changer son site la nuit, je te demanderai ici. Tu réponds oui ou non, c'est tout.",
      )
      .catch((e) => log('telegram:', e.message));
    return `C'est bien toi. Tes réponses viendront du compte Telegram « ${door.name || 'sans nom'} ».`;
  }
  return { link, ask, prove, signed, ready: id.ready };
}
