// The stranger is the mother. Everything shown here comes from a real git push running behind the page.
import { WORDS } from './words.js';
import { showChange } from './look.js';
import { show } from './panels.js';

const tie = (t) =>
  t
    .replace(/« /g, '«\u00a0')
    .replace(/ ([»:;?!])/g, '\u00a0$1')
    .replace(/(\d) €/g, '$1\u00a0€')
    .replace(/(\d) h (\d)/g, '$1\u00a0h\u00a0$2');
const $ = (id) => document.getElementById(id),
  body = document.body;
const lang = new URLSearchParams(location.search).get('lang') ?? (navigator.language?.startsWith('fr') ? 'fr' : 'en'),
  W = WORDS[lang] ?? WORDS.en;
let room = '',
  last = 0,
  stream = null,
  answered = null,
  rang = false;
let looked = 'pay.html',
  shown = 'pay.html'; // the page she was shown, and the page in the frame
const post = (path, data, type) =>
  fetch(`/v/${room}/${path}`, {
    method: 'POST',
    body: data,
    headers: type ? { 'content-type': type } : {},
  }).then((r) => r.json());

document.documentElement.lang = W === WORDS.fr ? 'fr' : 'en';
$('lang').textContent = W.other;
$('lang').lang = W === WORDS.fr ? 'en' : 'fr';
$('lang').onclick = () => {
  location.search = `?lang=${W === WORDS.fr ? 'en' : 'fr'}`;
};
// Her answers are the speech bubbles of the comic.
const bubble = (b, text) => {
  b.innerHTML =
    '<svg viewBox="0 0 180 84" preserveAspectRatio="none" aria-hidden="true"><path d="M20 8Q92 -2 160 9Q178 30 166 58Q120 70 62 66L36 82L40 64Q16 62 10 50Q4 26 20 8Z"/></svg><span></span>';
  b.lastChild.textContent = text;
  b.classList.toggle('long', text.length > 11);
};
for (const b of document.querySelectorAll('[data-say]')) {
  bubble(b, W[b.dataset.say]);
  b.onclick = () => say(b.dataset.say);
}
for (const id of ['small', 'like', 'leave']) bubble($(id), W[id]);
for (const [id, text] of [
  ['time', W.time],
  ['who', W.who],
  ['sonTitle', W.sonTitle],
  ['siteTitle', W.site],
  ['undo', W.undo],
  ['again', W.again],
  ['fresh', W.fresh],
  ['truth', W.truth],
  ['how', W.how],
])
  $(id).textContent = text;
for (const [id, text] of [
  ['turnTitle', W.turn],
  ['send', W.send],
  ['before', W.before],
  ['later', W.later],
  ['real', W.real],
  ['home', W.home],
  ['code', W.code],
])
  $(id).textContent = text;
$('real').href = `/registry?lang=${document.documentElement.lang}`;
$('wish').placeholder = W.type;
$('wish').ariaLabel = W.type;
$('old').title = W.before;
$('new').title = W.later;
for (const m of ['mic', 'mic2']) $(m).lastChild.textContent = W.mic;
// What the gate tells her, wherever she is on the page.
const note = (t) => {
  $('note').textContent = tie(t);
  $('reply').textContent = tie(t);
};
const fresh = (id) => new Promise((ok) => $(id).addEventListener('load', ok, { once: true }));
const lost = () => {
  note(W.lost);
  return { ok: false, lost: true };
};

// A browser stays silent until the first touch. After that, the phone really rings: a real one, in step with its shaking.
let sound = null,
  bell = 0,
  ring = null,
  ringingNow = null;
const wakeSound = () => {
  if (!sound) {
    sound = new (window.AudioContext ?? window.webkitAudioContext)();
    fetch('ring.mp3')
      .then((r) => r.arrayBuffer())
      .then((b) => sound.decodeAudioData(b))
      .then((b) => {
        ring = b;
        if (body.dataset.state === 'ringing' && bell) ringOnce();
      })
      .catch(() => {});
  }
  sound.resume();
};
addEventListener('pointerdown', wakeSound, { once: true });
function ringOnce() {
  navigator.vibrate?.([400, 200, 400]);
  if (sound?.state !== 'running' || !ring) return;
  hush();
  const o = sound.createBufferSource(),
    g = sound.createGain();
  g.gain.value = 0.5;
  o.buffer = ring;
  o.connect(g).connect(sound.destination);
  o.start();
  ringingNow = { o, g };
}
// She picks up: the bell is cut short, not left to finish.
function hush() {
  if (!ringingNow) return;
  const { o, g } = ringingNow;
  ringingNow = null;
  g.gain.setTargetAtTime(0, sound.currentTime, 0.03);
  o.stop(sound.currentTime + 0.2);
}
function ringing(on) {
  clearInterval(bell);
  bell = 0;
  if (!on) hush();
  else {
    ringOnce();
    bell = setInterval(ringOnce, 3000);
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const state = (s) => {
  body.dataset.state = s;
  ringing(s === 'ringing');
};
// What is drawn on her side, what is drawn on his, and the big letters between the two.
const SCENES = {
  yes: ['answer yes', 'desk happy'],
  no: ['answer no', 'desk blown'],
  eat: ['answer eat', 'desk eats'],
  sleep: ['answer sleep', 'desk blown', 'desk asleep'],
  slept: ['bedroom asleep', 'desk asleep'],
  hushed: ['bedroom asleep', 'desk typing'],
  undone: ['answer back', 'desk blown'],
  unmade: ['answer back', 'desk blown'],
  doubt: ['answer doubt', 'desk typing'],
  hers: ['answer proud', 'desk stunned'],
  behind: ['answer first', 'desk blown'],
  broken: ['bedroom asleep', 'desk typing'],
  ringing: ['bedroom ringing', 'desk typing'],
  opening: ['bedroom asleep', 'desk typing'],
};
let bedtime = 0;
function draw(what) {
  if (body.dataset.scene === what) return;
  clearTimeout(bedtime);
  body.dataset.scene = what;
  const [her, his, later] = SCENES[what],
    said = W.shout[what] ?? [];
  show($('her'), her);
  show($('desk'), his);
  if (later) bedtime = setTimeout(() => show($('desk'), later), 2600);
  [...$('shout').children].forEach((e, i) => {
    e.dataset.t = e.textContent = said[i] ?? '';
    e.style.setProperty('--n', Math.max(3, e.textContent.length));
    for (const a of e.getAnimations()) a.play(); // the letters jump out again
  });
}
show($('him'), 'inset');
const busy = (on) => {
  for (const b of document.querySelectorAll('#answers button')) b.disabled = on;
};

let hold = null; // her words stay in sight, whatever git adds below
function print(text) {
  const t = $('terminal'),
    beat = /ringing… \(\d+ s\)/.test(text),
    old = t.lastElementChild;
  const l = beat && old?.dataset.beat ? old : t.appendChild(document.createElement('div'));
  if (beat) l.dataset.beat = 1;
  l.className = text.startsWith('$')
    ? 'typed'
    : /She said|^Author: Mum/.test(text)
      ? 'said'
      : /rejected|error:|put aside|not go live/.test(text)
        ? 'bad'
        : /It is live/.test(text)
          ? 'good'
          : '';
  l.textContent = tie(text.replace(/^remote: /, ''));
  if (text.startsWith('$')) hold = null;
  else if (l.className === 'said') hold = l;
  t.scrollTop = hold ? hold.offsetTop - 8 : t.scrollHeight;
}

async function finish(code) {
  const said = $('terminal').textContent.split('$ git push').at(-1),
    how = code === 0 ? 'yes' : !rang ? 'hushed' : (answered ?? 'slept');
  if (how === 'hushed' && !/She said/.test(said))
    return tell(/fetch first|non-fast-forward/.test(said) ? 'behind' : 'broken');
  tell(how);
  const diff = await post('diff').catch(() => []);
  $('diff').replaceChildren(
    ...diff.map((l) => {
      const d = document.createElement('div');
      d.className = l[0] === '+' ? 'add' : 'del';
      d.textContent = l;
      return d;
    }),
  );
  $('diff').hidden = !diff.length || how === 'hushed' || how === 'slept';
}
function tell(how) {
  if (how === 'behind') shown = looked; // her change is still the one on line
  const [title, story] = W.ended[how];
  $('verdict').textContent = tie(title);
  $('story').textContent = tie(story);
  $('undo').hidden = !['yes', 'hers'].includes(how);
  $('diff').hidden = true;
  $('compare').hidden = true;
  $('reply').textContent = '';
  $('site').src = `/v/${room}/page/${shown}?${Date.now()}`;
  body.dataset.how = how;
  $('after').hidden = false;
  state('over');
  draw(how);
  asking(false);
  // Her answer, and what it does to him, hold on one screen: it starts from the top.
  scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
}

const on = {
  queue: (e) => {
    $('note').textContent = W.queue(e.before);
    state('queue');
  },
  line: (e) => {
    if (e.text.startsWith('$')) {
      answered = null;
      rang = false;
    }
    if (e.text.startsWith('$ git push')) shown = 'pay.html';
    print(e.text);
  },
  ring: (e) => {
    rang = true;
    draw('ringing');
    $('after').hidden = true;
    $('note').textContent = '';
    $('sentence').replaceChildren(
      ...e.sentence.split('\n').map((l) => {
        const p = document.createElement('p');
        p.textContent = tie(l);
        return p;
      }),
    );
    busy(false);
    state('ringing');
    scrollTo({ top: 0, behavior: 'smooth' });
  },
  hearing: () => note(W.hearing),
  shown: (e) => {
    looked = e.page;
    note(e.sentence);
    Promise.all([fresh('old'), fresh('new')]).then(() => showChange($('old'), $('new')));
    $('old').src = `/v/${room}/page/${e.page}?${Date.now()}`;
    $('new').src = `/v/${room}/draft/${e.page}?${Date.now()}`;
    $('compare').hidden = false;
    draw('doubt');
    asking(true);
    for (const b of ['like', 'leave']) $(b).disabled = false;
    $('reply').scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  hers: () => {
    shown = looked;
    const y = $('new').contentWindow?.scrollY ?? 0; // his shop opens where she was looking
    fresh('site').then(() => $('site').contentWindow.scrollTo(0, y));
    tell('hers');
  },
  verdict: (e) => {
    answered = e.verdict;
    draw(e.verdict);
  },
  answered: (e) => {
    note(e.text);
    if (body.dataset.state === 'over') {
      $('compare').hidden = true;
      asking(false);
      return;
    }
    busy(true);
    state('answered');
  },
  say: (e) => {
    note(e.text);
    if (body.dataset.state === 'over' && !/…|\bminute\b/.test(e.text)) asking(false);
    if (body.dataset.state === 'ringing') {
      busy(false);
      ringing(true);
    }
  },
  page: (e) => {
    if (e.version === 'before') tell(/hers|behind/.test(body.dataset.how) ? 'unmade' : 'undone');
  },
  end: (e) => finish(e.code),
};
function listen() {
  stream?.close();
  stream = new EventSource(`/v/${room}/events`);
  stream.onmessage = (m) => {
    const e = JSON.parse(m.data);
    if (e.id <= last) return;
    last = e.id;
    on[e.type]?.(e);
  };
  stream.addEventListener('bye', () => {
    stream.close();
    stream = null;
  });
  stream.onerror = () => {
    if (stream?.readyState === 2) {
      stream = null;
      $('note').textContent = W.gone;
      state('gone');
      $('after').hidden = false;
      for (const id of ['undo', 'again']) $(id).hidden = true;
    }
  };
}
const act = async (path) => {
  if (!stream) listen();
  return post(path).catch(lost);
};

async function say(verdict) {
  busy(true);
  answered = verdict;
  ringing(false);
  draw(verdict);
  if (!(await act(verdict)).ok) {
    answered = null;
    busy(false);
    draw('ringing');
  }
}
$('undo').onclick = async () => {
  $('undo').disabled = true;
  await act('undo');
  $('undo').disabled = false;
};
$('again').onclick = async () => {
  $('after').hidden = true;
  state('opening');
  draw('opening');
  $('sentence').replaceChildren();
  $('note').textContent = '';
  if ((await act('again')).lost) {
    $('after').hidden = false;
    state('over');
  }
};
$('fresh').onclick = () => open();

// Her turn: a wish becomes a change she can look at before anything moves.
function asking(on) {
  for (const id of ['small', 'mic2', 'wish', 'send', 'undo', 'again']) $(id).disabled = on;
}
async function want(words) {
  if (!words.trim()) return;
  asking(true);
  if (!(await post('wish', words, 'text/plain').catch(lost)).ok) asking(false);
}
$('small').onclick = () => {
  if (!stream) listen();
  want(W.small);
};
$('type').onsubmit = (e) => {
  e.preventDefault();
  if (!stream) listen();
  want($('wish').value);
  $('wish').value = '';
};
async function judge(verdict) {
  for (const b of ['like', 'leave']) $(b).disabled = true;
  const r = await act(verdict);
  if (r.lost) for (const b of ['like', 'leave']) $(b).disabled = false;
  else if (verdict === 'no') note(W.kept);
}
$('like').onclick = () => judge('yes');
$('leave').onclick = () => judge('no');

// One touch to speak, one touch to stop. Six seconds at most: mothers are brief at 3 in the morning.
let recorder = null;
for (const button of [$('mic'), $('mic2')])
  button.onclick = async () => {
    if (recorder) return recorder.stop();
    const calling = body.dataset.state === 'ringing';
    let mic;
    ringing(false);
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorder = new MediaRecorder(mic);
    } catch {
      mic?.getTracks().forEach((t) => t.stop());
      recorder = null;
      note(W.noMic);
      return ringing(calling);
    }
    const parts = [],
      label = button.lastChild,
      limit = setTimeout(() => recorder?.stop(), 6000);
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = async () => {
      clearTimeout(limit);
      mic.getTracks().forEach((t) => t.stop());
      const type = recorder.mimeType;
      recorder = null;
      label.textContent = W.mic;
      button.classList.remove('on');
      if (calling) busy(true);
      else asking(true);
      if (!stream) listen();
      const r = await post('voice', new Blob(parts, { type }), type || 'audio/webm').catch(lost);
      if (!r.ok) {
        if (!r.lost) note(W.noMic);
        busy(false);
      }
      if (!calling && $('compare').hidden) asking(false);
    };
    recorder.start();
    label.textContent = W.stop;
    button.classList.add('on');
  };

async function open() {
  stream?.close();
  stream = null;
  last = 0;
  $('terminal').replaceChildren();
  $('sentence').replaceChildren();
  $('note').textContent = '';
  $('after').hidden = true;
  $('again').hidden = false;
  busy(true);
  state('opening');
  draw('opening');
  scrollTo({ top: 0 });
  const r = await fetch(`/v?lang=${document.documentElement.lang}`, {
    method: 'POST',
  })
    .then((x) => x.json())
    .catch(() => ({ lost: true }));
  if (!r.room) {
    $('note').textContent = r.lost ? W.lost : W.full;
    state('gone');
    $('after').hidden = false;
    for (const id of ['undo', 'again']) $(id).hidden = true;
    $('verdict').textContent = '';
    return;
  }
  room = r.room;
  listen();
}
open();
