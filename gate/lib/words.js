// What mum means. A yes must be the whole message; anything unclear is never a yes.
const flat = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}|ـ/gu, '')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const YES = [
  'oui',
  'oui oui',
  'ok',
  'okay',
  'd accord',
  'yes',
  'vas y',
  'c est bon',
  'oui mon fils',
  'oui vas y',
  'oui c est bon',
  'oui d accord',
  'ok vas y',
  'behi',
  'behi behi',
  'ey',
  'eyh',
  'باهي',
  'باهي باهي',
  'اي',
  'ايه',
  'اي نعم',
  'نعم',
  'باهي وليدي',
  'اي وليدي',
  'اي باهي',
  'موافقه',
  'اوكي',
  'امورك باهيه',
].map(flat);
const SLEEP = [
  'dors',
  'dormir',
  'va te coucher',
  'au lit',
  'sleep',
  'go to bed',
  'orqod',
  'or9od',
  'erqed',
  'ارقد',
  'ترقد',
  'النوم',
];
const EAT = ['mange', 'manger', 'diner', 'eat', 'koul', 'kol', 'كول', 'كل', 'تاكل', 'تعشي', 'افطر'];
const NO = ['pas question', 'jamais', 'arrete', 'stop', 'لالا', 'يزي', 'موش توه'];
const has = (t, words) => words.some((w) => ` ${t} `.includes(` ${w} `));

export function understand(text) {
  const t = flat(text).replaceAll('ة', 'ه');
  if (!t) return 'unclear';
  if (YES.includes(t)) return 'yes';
  if (/(remets?|remettre|reviens|retourne).*(avant|arriere)|^comme avant$|put it back|\bundo\b|(^| )رجع/.test(t))
    return 'undo';
  if (has(t, SLEEP)) return 'sleep';
  if (has(t, EAT)) return 'eat';
  if (/^(non|no)\b/.test(t) || t === 'la' || /^لا( |$)/.test(t) || has(t, NO)) return 'no';
  return 'unclear';
}

// Something she would like on the site. Only read when it was not an answer.
const BIGGER =
  /trop petit|plus (gros|grand|grosse|grande)s?\b|agrandi|grossi|(arrive|peux|peut) pas (a )?lire|too (small|tiny)|bigger|larger|(can t|cannot|can not) read|صغير|كبر|ما نقراش/;
const WISH =
  /^(s il te plait |please )?(change|mets?|enleve|ajoute|ecris|fais|je veux|je voudrais|il faut|c est trop|make|put|remove|add|write|i want|i would like|it is too|it s too|بدل|حط|نحي|نحب|زيد|اكتب)( |$)/;
export function wish(text) {
  const t = flat(text).replaceAll('ة', 'ه');
  return BIGGER.test(t) ? 'bigger' : t.includes(' ') && WISH.test(t) && !/trop tard|too late/.test(t) ? 'other' : null;
}
