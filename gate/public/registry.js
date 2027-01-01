// The registry, for everybody. It shows what the gate kept, and marks every rehearsal as one.
import { show } from './panels.js';
const $ = (id) => document.getElementById(id),
  asked = new URLSearchParams(location.search).get('lang');
const fr = (asked ?? (navigator.language?.startsWith('fr') ? 'fr' : 'en')) === 'fr',
  t = (en, french) => (fr ? french : en);
document.documentElement.lang = t('en', 'fr');
const STATUS = {
  published: ['go', 'It went live', 'En ligne'],
  undone: ['no', 'Put back', 'Remis comme avant'],
  refused: ['no', 'She refused', 'Elle a refusé'],
  held: ['wait', 'Waiting for her', 'En attente'],
  ringing: ['wait', 'Ringing', 'Ça sonne'],
  shown: ['wait', 'She is looking', 'Elle regarde'],
  blocked: ['no', 'Stopped before her', 'Arrêté avant elle'],
  replaced: ['wait', 'He changed his mind', "Il a changé d'avis"],
  failed: ['no', 'Did not go live', "N'est pas parti"],
};
// The same answers, when it was not her: the stamp itself says so.
const REHEARSED = {
  published: ['go', 'Live, in rehearsal', 'En ligne, en répétition'],
  undone: ['no', 'Put back, in rehearsal', 'Remis, en répétition'],
  refused: ['no', 'Refused in rehearsal', 'Refusé en répétition'],
};
const WHY = [
  [/does not answer/, 'La machine des contrôles ne répondait pas.'],
  [/password/, 'Il y avait un mot de passe ou une clé dans ce code.'],
  [/tests failed/, 'Les contrôles automatiques ont trouvé quelque chose de cassé.'],
  [/eat first/, "Elle avait dit de manger d'abord."],
  [/not on the line/, "Elle n'était pas encore au bout du fil."],
];
// How she looks when she says it.
const FACE = { yes: 'yes', no: 'no', eat: 'eat', sleep: 'sleep', undo: 'back' };
const MEANS = { yes: 'yes', no: 'no', eat: 'eat first', sleep: 'go to sleep' };
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const when = (ms) =>
  new Intl.DateTimeFormat(t('en-GB', 'fr-FR'), {
    timeZone: 'Africa/Tunis',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ms);

$('title').textContent = document.title = t('Every answer so far', "Toutes les réponses jusqu'ici");
$('intro').textContent = t(
  'My code only goes live if she says yes. She cannot code. The rule was made for the hours after midnight; this week she is asked at any hour. This is every time I tried, with every answer. No attempt is removed, not even what makes me look bad.',
  "Mon code ne part en ligne que si elle dit oui. Elle ne sait pas coder. La règle est faite pour les heures après minuit ; cette semaine, on lui demande à toute heure. Voici toutes mes tentatives, avec chaque réponse. Aucune tentative n'est effacée, même ce qui ne m'arrange pas.",
);
$('play').textContent = t('Be her for one night', 'Prends sa place pour une nuit');
$('raw').textContent = t('The same thing, for machines', 'La même chose, pour les machines');
$('other').textContent = t('Français', 'English');
$('other').href = `?lang=${t('fr', 'en')}`;
$('play').href = $('top').href = `/?lang=${t('en', 'fr')}`;

const get = (p) => fetch(p).then((r) => r.json());
const [asks, tricks] = await Promise.all([get('/registry.json'), get('/tricks.json')]);
const real = asks.filter((a) => !a.rehearsal && a.words),
  nights = real.filter((a) => a.meaning !== 'yes').length,
  n = (k, one, many) => `${k} ${k > 1 ? many : one}`;
const counts = [];
if (!real.length)
  counts.push(
    t(
      'She has not picked up for real yet. So far, her son rehearsed her part.',
      "Elle n'a pas encore décroché pour de vrai. Pour l'instant, son fils a répété son rôle.",
    ),
  );
if (real.length)
  counts.push(
    t(
      `${n(real.length, 'real answer', 'real answers')} from her, ${n(nights, 'refusal', 'refusals')}`,
      `${n(real.length, 'vraie réponse', 'vraies réponses')} d'elle, dont ${n(nights, 'refus', 'refus')}`,
    ),
  );
if (tricks.length)
  counts.push(
    t(
      `I tried to pass for her ${n(tricks.length, 'time', 'times')}. It did not work.`,
      `J'ai essayé de me faire passer pour elle ${tricks.length} fois. Ça n'a pas marché.`,
    ),
  );
if (asks.some((a) => a.words?.startsWith('[')))
  counts.push(
    t(
      'One private message, pasted here by mistake, is hidden. Nothing else is.',
      "Un message privé, collé ici par erreur, est caché. Rien d'autre ne l'est.",
    ),
  );
$('counts').replaceChildren(...counts.map((c) => make('li', '', c)));

$('list').replaceChildren(
  ...asks.map((a) => {
    const li = make('li'),
      [tone, en, french] = (a.rehearsal && REHEARSED[a.status]) || (STATUS[a.status] ?? ['wait', a.status, a.status]);
    const her = make('div', 'her'),
      face = her.appendChild(make('canvas'));
    her.ariaHidden = true;
    show(face, `face ${a.words ? (FACE[a.meaning] ?? 'doubt') : a.status === 'undone' ? 'back' : 'quiet'}`, true);
    li.append(her, make('time', 'caption', when(a.asked_at)), make('span', `stamp ${tone}`, t(en, french)));
    li.append(
      make(
        'p',
        'asked',
        (fr ? a.sentence : a.in_english || a.sentence) ||
          t(
            `She was not disturbed. ${a.reason}`,
            `Elle n'a pas été dérangée. ${WHY.find(([re]) => re.test(a.reason))?.[1] ?? a.reason}`,
          ),
      ),
    );
    if (a.words) {
      const s = make('p', 'said', `« ${a.words.replace(/\.$/, '')} »`);
      s.lastChild.textContent = s.lastChild.textContent.replace('« ', '«\u00a0').replace(' »', '\u00a0»');
      s.dir = 'auto';
      const gloss = [
        !fr && MEANS[a.meaning] && MEANS[a.meaning] !== a.words.toLowerCase().replace(/\.$/, '')
          ? `(${MEANS[a.meaning]})`
          : '',
        a.by_voice ? t('said out loud', 'dit à voix haute') : '',
      ]
        .filter(Boolean)
        .join(', ');
      if (gloss) s.append(make('small', '', gloss));
      li.append(s);
    }
    const foot = [`${t('version', 'version')} ${a.version}`];
    if (a.seal) foot.push(t(`identity ${a.seal}`, `identité ${a.seal}`));
    if (a.rehearsal) foot.unshift(t('Rehearsal: this was not her', "Répétition : ce n'était pas elle"));
    li.append(make('p', 'foot', foot.join(' · ')));
    return li;
  }),
);
$('none').hidden = asks.length > 0;
$('none').textContent = t('Nothing yet. He has been good.', "Rien pour l'instant. Il a été sage.");
