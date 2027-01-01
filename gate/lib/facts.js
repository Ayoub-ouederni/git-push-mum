// The sentence mum reads. Every fact in it is computed from git and the clock, never by a model.
export const clock = (ms, tz) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(ms)
      .map((x) => [x.type, x.value]),
  );
  return { h: Number(p.hour) % 24, m: Number(p.minute) };
};
const frTime = ({ h, m }) => `${h} h ${String(m).padStart(2, '0')}`;

export const isNight = (ms, tz) => clock(ms, tz).h < 7;

// The next time the clock shows 7:00 in mum's time zone.
export function nextMorning(ms, tz) {
  const { h, m } = clock(ms, tz);
  const minutes = ((7 - h + 24) % 24) * 60 - m;
  return ms - (ms % 60000) + (minutes <= 0 ? minutes + 1440 : minutes) * 60000;
}

// The first match wins, so a change to his own tests can never pass for something else.
const NAMES = [
  [/(^|\/)tests?\//, 'ses propres contrôles', 'his own checks'],
  [/^index\.html$/, "la page d'accueil", 'the front page'],
  [/pay|price|prix/i, 'la page où les gens paient', 'the page where people pay'],
  [/\.css$/, 'les couleurs et la taille des lettres', 'the colours and the size of the letters'],
  [/\.(png|jpe?g|svg|webp|gif)$/i, 'une image', 'a picture'],
  [/\.html$/, 'une page du site', 'a page of the site'],
  [/\.m?js$/, 'la mécanique du site', 'the machinery of the site'],
  [/\.md$/i, 'ses notes', 'his notes'],
  [/./, 'un fichier du site', 'a file of the site'],
];
const list = (a, and) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`);
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

// When only the letters grew, say so: no colour has changed.
const noSize = (css) => css.replace(/(font(-size)?|line-height)\s*:[^;}]*/g, '');
export const lettersOnly = (before, after) =>
  Object.keys(after).every((f) => after[f] === before[f] || (before[f] && noSize(after[f]) === noSize(before[f])));
export const SIZE = { fr: 'la taille des lettres', en: 'the size of the letters' };

export const things = (files, lang = 'fr') =>
  list(
    [...new Set(files.map((f) => NAMES.find(([re]) => re.test(f.name))[lang === 'fr' ? 1 : 2]))].slice(0, 3),
    lang === 'fr' ? 'et' : 'and',
  );

export function sentence({ files, tries, now, tz, plea, undone, lang = 'fr' }) {
  const fr = lang === 'fr',
    time = clock(now, tz),
    night = isNight(now, tz);
  const what = things(files, lang);
  const removed = files.reduce((n, f) => n + f.del, 0),
    added = files.reduce((n, f) => n + f.add, 0);
  const lines = [
    fr
      ? `Ton fils veut changer ${what || 'le site'}. Il est ${frTime(time)}.`
      : `Your son wants to change ${what || 'the site'}. It is ${time.h}:${String(time.m).padStart(2, '0')}${night ? ' in the morning' : ''}.`,
  ];
  if (tries > 1)
    lines.push(
      fr
        ? `C'est son ${tries}e essai ${night ? 'de la nuit' : "d'aujourd'hui"}.`
        : `This is his ${nth(tries)} try ${night ? 'tonight' : 'today'}.`,
    );
  if (removed > 20 && removed > added * 2)
    lines.push(
      fr
        ? `Attention : il enlève beaucoup de choses (${removed} lignes).`
        : `Careful: he is removing a lot (${removed} lines).`,
    );
  if (undone)
    lines.push(
      fr ? 'La dernière fois, tu avais remis le site comme avant.' : 'Last time, you put the site back the way it was.',
    );
  if (plea) lines.push(fr ? `Il te dit : « ${plea} »` : `He says: “${plea}”`);
  lines.push(
    fr ? "Les contrôles automatiques n'ont rien trouvé de cassé." : 'The automatic checks found nothing broken.',
  );
  return lines.join('\n');
}
