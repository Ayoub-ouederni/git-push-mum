// The panels of the comic. Each scene knows how to draw itself at any size, twelve drawings a second, like a cartoon.
import { CREAM, GOLD, INK, RED, couscous, disc, hand, laptop, mum, oval, pen, phone, poly, rng, son } from './ink.js';

const DRAW = {
  mum,
  son,
  hand,
  couscous,
  laptop,
  base: (g, _, t) => phone(g, 'base', t),
  handset: (g, _, t) => phone(g, 'handset', t),
};
const BOX = {
  mum: [-178, -142, 356, 490],
  son: [-166, -152, 332, 490],
  hand: [-62, -82, 124, 284],
  couscous: [-102, -122, 204, 176],
  laptop: [-144, -10, 288, 106],
  base: [-54, -18, 108, 68],
  handset: [-66, -36, 132, 54],
};
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const ease = (u) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;

// A character is inked once for each size and mood, then only moved around.
const kept = new Map();
function keep(key, w, h, draw) {
  if (kept.has(key)) return kept.get(key);
  if (kept.size > 140) kept.clear();
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  draw(c.getContext('2d'));
  kept.set(key, c);
  return c;
}
function put(s, name, mood, take, x, y, k, turn = 0) {
  const [bx, by, bw, bh] = BOX[name],
    d = k * s.dpr,
    c = keep(`${name} ${mood} ${take} ${d.toFixed(2)}`, bw * d, bh * d, (g) => {
      g.scale(d, d);
      g.translate(-bx, -by);
      if (name === 'mum' || name === 'son') DRAW[name](g, mood, take);
      else if (name === 'base' || name === 'handset') DRAW[name](g, mood, take);
      else DRAW[name](g, take);
    });
  s.g.save();
  s.g.translate(x, y);
  s.g.rotate(turn);
  s.g.drawImage(c, bx * k, by * k, bw * k, bh * k);
  s.g.restore();
}
function back(s, key, draw) {
  const c = keep(`${key} ${s.w}x${s.h} ${s.dpr}`, s.w * s.dpr, s.h * s.dpr, (g) => {
    g.scale(s.dpr, s.dpr);
    draw(g);
  });
  s.g.drawImage(c, 0, 0, s.w, s.h);
}
// Printed dots: the cheap paper of the comics.
function dots(g, w, h, color, size) {
  g.fillStyle = color;
  for (let y = 0, j = 0; y < h + 7; y += 7, j++)
    for (let x = (j % 2) * 3.5; x < w + 7; x += 7) {
      const r = size(x / w, y / h) * 3.4;
      if (r > 0.4) {
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
    }
}
export function letters(g, text, x, y, px, color, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.font = `900 ${px}px Londrina`;
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.24;
  g.strokeStyle = INK;
  g.strokeText(text, 0, 0);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}
function flash(x, y, r, n, seed) {
  const q = rng(seed);
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / n) * Math.PI,
      far = i % 2 ? r * 0.66 : r * (0.85 + q() * 0.35);
    return [x + Math.cos(a) * far * 1.25, y + Math.sin(a) * far];
  });
}
const zzz = (s, x, y, k) => {
  for (let i = 0; i < 3; i++) {
    const p = (s.n * 0.035 + i / 3) % 1;
    letters(s.g, 'Z', x + (p * 46 + Math.sin(p * 7) * 7) * k, y - p * 88 * k, (18 + p * 26) * k, '#fff', 0.16);
  }
};

// Her side, at night: the bed, the window, the phone.
function bedroom(s, ringing) {
  const { g, w, h, n, t } = s,
    k = Math.min(w / 350, h / 318),
    x = w * (ringing ? 0.43 : 0.45),
    foot = h - 52 * k;
  back(s, 'night', (b) => {
    b.fillStyle = '#2b1f5c';
    b.fillRect(0, 0, w, h);
    dots(b, w, h, '#4a3a8c', (_, v) => v * 0.9);
    const wx = Math.max(6, x - 196 * k),
      wy = h * 0.12 + 14;
    poly(
      b,
      [
        [wx, wy],
        [wx + 96 * k, wy - 5 * k],
        [wx + 98 * k, wy + 108 * k],
        [wx + 2 * k, wy + 112 * k],
      ],
      '#131040',
      5 * k,
    );
    disc(b, wx + 30 * k, wy + 62 * k, 19 * k, '#fff1b8');
    disc(b, wx + 38 * k, wy + 56 * k, 16 * k, '#131040');
    b.strokeStyle = INK;
    b.lineWidth = 5 * k;
    b.beginPath();
    b.moveTo(wx + 48 * k, wy - 2 * k);
    b.lineTo(wx + 50 * k, wy + 110 * k);
    b.stroke();
  });
  const px = Math.min(w - 62 * k, x + 146 * k),
    py = foot - 42 * k;
  if (ringing) poly(g, flash(px, py - 18 * k, (82 + 8 * (n % 2)) * k, 13, 4 + (n % 3)), GOLD, 5 * k);
  const breath = ringing ? 0 : Math.sin(n * 0.16) * 3 * k,
    blink = n % 34 < 2;
  put(
    s,
    'mum',
    ringing ? (n < 5 || blink ? 'asleep' : n < 12 ? 'peeking' : 'tired') : 'asleep',
    (n >> 2) % 3,
    x,
    h - 166 * k + breath,
    k,
  );
  back(s, 'blanket', (b) => {
    const { ink, inside, fill } = pen(b, 5),
      top = [
        [-10, foot + 22 * k],
        [w * 0.16, foot - 2 * k],
        [w * 0.4, foot + 11 * k],
        [w * 0.68, foot - 6 * k],
        [w + 12, foot + 18 * k],
      ],
      cover = [...top, [w + 12, h + 40], [-10, h + 40]];
    fill(cover, '#ef8a3b');
    inside(cover, () => {
      b.strokeStyle = '#ffd36b';
      b.lineWidth = 7 * k;
      for (let i = -2; i < w / (44 * k) + 1; i++) {
        b.beginPath();
        b.moveTo(i * 44 * k, foot - 20 * k);
        b.lineTo((i * 44 + 30) * k, h + 30 * k);
        b.stroke();
      }
    });
    ink(top, 6 * k, { taper: [0, 0] });
  });
  const shake = ringing ? 1 : 0;
  put(s, 'base', '', n % 3, px, py, k, shake * Math.sin(t * 40) * 0.1);
  put(
    s,
    'handset',
    '',
    n % 3,
    px,
    py - (18 + shake * Math.abs(Math.sin(t * 22)) * 11) * k,
    k,
    shake * Math.sin(t * 31) * 0.16,
  );
  if (!ringing) return zzz(s, x + 84 * k, h - 236 * k, k);
  if (n % 6 < 4)
    letters(g, 'DRIIING!', Math.min(w - 84 * k, px - 6 * k), h * 0.1 + (62 - (n % 2) * 4) * k, 50 * k, '#fff', -0.16);
}

// Her answer: a burst of colour, her face, and what her hand says.
const ANSWER = {
  yes: ['#2fa36b', '#ffe98a', 'asleep', 'asleep'],
  no: ['#d92b3a', GOLD, 'shout', 'shouting', 'wag'],
  sleep: ['#d92b3a', GOLD, 'shout', 'shouting', 'away'],
  eat: ['#e8702a', '#ffd88a', 'shout', 'shouting', 'plate'],
  back: ['#2b6fd6', '#a9c8ff', 'shout', 'shouting', 'here'],
  first: ['#6b2fa0', '#ffb3d1', 'shout', 'shouting', 'wag'],
  proud: ['#e2528a', GOLD, 'proud', 'proud', 'up'],
  doubt: ['#16899a', '#7fdccb', 'doubt', 'tired'],
  quiet: ['#2b1f5c', '#4a3a8c', 'asleep', 'asleep'],
};
function rays(s, dark, light, cx, cy) {
  const { g, w, h, n } = s,
    far = Math.hypot(w, h);
  g.fillStyle = dark;
  g.fillRect(0, 0, w, h);
  g.fillStyle = light;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.283 + ((n >> 1) % 2) * 0.05;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + far * Math.cos(a), cy + far * Math.sin(a));
    g.lineTo(cx + far * Math.cos(a + 0.17), cy + far * Math.sin(a + 0.17));
    g.fill();
  }
  back(s, `edge ${dark}`, (b) =>
    dots(b, w, h, `${INK}66`, (x, y) => Math.max(0, Math.hypot(x - 0.5, y - 0.5) * 2 - 0.72) * 1.1),
  );
}
function answer(s, name) {
  const { w, h, n, t } = s,
    [dark, light, a, b, gesture] = ANSWER[name],
    loud = a === 'shout',
    hit = 1 + (1 - ease(t / 0.28)) * 0.6,
    k = Math.min(w / 340, h / 285) * hit,
    x = w * (gesture && w / h < 1.9 ? 0.46 : 0.5),
    y = h * 0.47 + (loud ? (n % 2) * 2 : Math.sin(n * 0.16) * 3),
    take = (n >> 1) % 3;
  rays(s, dark, light, x, y);
  put(s, 'mum', n % 8 < 5 ? a : b, take, x, y, k);
  const hx = Math.min(w - 40 * k, x + 138 * k),
    hy = h - 66 * k,
    low = Math.min(h - 54 * k, y + 96 * k);
  if (gesture === 'wag') put(s, 'hand', '', take, hx, hy, k * 0.92, Math.sin(n * 0.9) * 0.26);
  if (gesture === 'up') put(s, 'hand', '', take, hx, hy, k * 0.86, 0.14 + Math.sin(n * 0.3) * 0.08);
  if (gesture === 'away') put(s, 'hand', '', take, hx - 26 * k + (n % 4 < 2 ? 10 : 0) * k, low, k * 0.95, 1.25);
  if (gesture === 'here') put(s, 'hand', '', take, x - 104 * k - (n % 4 < 2 ? 10 : 0) * k, low, k * 0.95, -1.25);
  if (gesture === 'plate') {
    const lift = (n % 6 < 3 ? 5 : 0) * k;
    put(s, 'hand', '', take, hx - 4 * k, y + 156 * k - lift, k * 0.7); // on one finger, like a waiter
    put(s, 'couscous', '', take, hx - 10 * k, y + 78 * k - lift, k * 0.74, Math.sin(n * 0.4) * 0.05);
  }
  if (name === 'yes') zzz(s, x + 84 * k, h * 0.4, k);
  if (name === 'proud') confetti(s);
}
function confetti(s) {
  const q = rng(12);
  for (let i = 0; i < 26; i++) {
    const x = q() * s.w,
      y = ((q() + s.t * (0.12 + q() * 0.16)) % 1.1) * s.h,
      r = 4 + q() * 5,
      a = s.n * (0.2 + q() * 0.3);
    poly(
      s.g,
      [0, 1, 2, 3].map((j) => [x + Math.cos(a + j * 1.57) * r, y + Math.sin(a + j * 1.57) * r * 0.7]),
      ['#fff', '#8fe08a', '#a9c8ff', RED][i % 4],
      2,
    );
  }
}

// His side: the son behind his laptop, and what her answer does to him.
function desk(s, name) {
  const { g, w, h, n, t } = s,
    k = Math.min(w / 300, h / 334),
    x = w * 0.5,
    y = h - 200 * k, // high enough to show the jumper
    lap = h - 42 * k,
    take = (n >> 1) % 3,
    plain = (key, color, spot, size) =>
      back(s, key, (b) => {
        b.fillStyle = color;
        b.fillRect(0, 0, w, h);
        dots(b, w, h, spot, size);
      });
  if (name === 'typing') {
    plain('typing', '#123a5c', '#1f6f94', (u, v) => 1.1 - Math.hypot(u - 0.5, v - 0.8) * 1.5);
    put(s, 'son', n % 40 < 2 ? 'asleep' : 'waits', take, x + (n % 3) - 1, y + (n % 4 < 2 ? 1.5 : 0), k);
    put(s, 'laptop', '', n % 3, x, lap, k);
    for (const [i, side, up] of [
      [0, -1, 92],
      [1, 1, 128],
      [2, -1, 176],
    ])
      if ((n + i * 4) % 12 < 7)
        letters(
          g,
          'TAP',
          x + side * Math.min(w * 0.38, 168 * k),
          h - up * k,
          24 * k,
          i === 1 ? GOLD : '#fff',
          side * 0.16,
        );
  } else if (name === 'happy') {
    plain('happy', '#1784a6', '#27b0cf', (_, v) => 1 - v);
    put(s, 'son', 'happy', take, x, y - Math.abs(Math.sin(n * 0.5)) * 10 * k, k);
    put(s, 'laptop', '', n % 3, x, lap, k);
    g.save();
    g.translate(x + Math.min(w * 0.36, 134 * k), h * 0.24);
    g.rotate(0.2 + 0.1 * Math.sin(t * 5));
    g.scale(k, k);
    poly(
      g,
      [
        [-52, -24],
        [40, -24],
        [62, 0],
        [40, 24],
        [-52, 24],
      ],
      CREAM,
      4.5,
    );
    disc(g, 44, 0, 4, INK);
    g.fillStyle = RED;
    g.font = '900 34px Londrina';
    g.textAlign = 'center';
    g.fillText('€1.20', -6, 12);
    g.restore();
  } else if (name === 'blown' || name === 'stunned') {
    const wind = name === 'blown';
    plain(name, wind ? '#5a2f8a' : '#b0346f', wind ? '#6f43a3' : '#e2628f', (_, v) => v);
    if (wind) {
      g.strokeStyle = '#ffffffcc';
      for (let i = 0; i < 26; i++) {
        const ly = (i * 53 + n * 31) % h,
          lx = ((i * 97 + n * 83) % (w + 120)) - 100;
        g.lineWidth = 1.5 + (i % 3);
        g.beginPath();
        g.moveTo(lx, ly);
        g.lineTo(lx + 70 + (i % 4) * 30, ly - 3);
        g.stroke();
      }
    } else if (n % 8 < 6) letters(g, '?!', x - Math.min(w * 0.34, 132 * k), h * 0.42, 74 * k, GOLD, -0.2);
    put(s, 'son', 'blown', take, x + (wind ? (n % 2) * 4 * k : 0), y, k, wind ? 0.05 : 0);
    put(s, 'laptop', '', n % 3, x, lap, k);
  } else if (name === 'asleep') {
    plain('bedtime', '#1a1440', '#3a2f78', (_, v) => 1 - v);
    put(s, 'son', 'asleep', (n >> 2) % 3, x - 6 * k, y + (44 + Math.sin(n * 0.16) * 3) * k, k, 0.24);
    put(s, 'laptop', '', 0, x, lap, k);
    zzz(s, x + 84 * k, h * 0.5, k);
  } else if (name === 'eats') {
    plain('eats', '#c9541c', '#f08a3c', (_, v) => v);
    put(s, 'son', 'eats', (n >> 1) % 3, x, y - (n % 4 < 2 ? 2 : 0) * k, k);
    put(s, 'couscous', '', (n >> 1) % 3, x, h - 30 * k, k * 0.8);
    if (n % 10 < 6)
      letters(
        g,
        document.documentElement.lang === 'fr' ? 'MIAM' : 'YUM',
        x - Math.min(w * 0.35, 138 * k),
        h * 0.4,
        34 * k,
        '#fff',
        -0.2,
      );
  }
}
function inset(s) {
  const { w, h, n } = s,
    k = Math.max(w / 210, h / 268);
  back(s, 'inset', (b) => {
    b.fillStyle = '#123a5c';
    b.fillRect(0, 0, w, h);
    dots(b, w, h, '#1f6f94', (u) => u);
  });
  put(s, 'son', n % 30 < 2 ? 'asleep' : 'waits', (n >> 2) % 3, w * 0.5, h * 0.47 + (n % 20 < 10 ? 1 : 0), k);
}
function face(s, name) {
  const [dark, light, mood] = ANSWER[name],
    k = Math.min(s.w, s.h) / 236,
    y = Math.max(s.h * 0.52, s.h - 200 * k); // in a tall strip she stands at the bottom, next to her words
  rays(s, dark, light, s.w / 2, y);
  put(s, 'mum', mood, 0, s.w / 2, y, k);
}
// Behind the certificate of the site she guards.
function cover(s) {
  const k = s.w / 300;
  rays(s, '#d92b3a', GOLD, s.w / 2, s.h * 0.33);
  put(s, 'mum', 'proud', 1, s.w / 2, s.h * 0.33, k);
}
function paint(s, scene) {
  const [kind, name] = scene.split(' ');
  s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  if (kind === 'bedroom') bedroom(s, name === 'ringing');
  else if (kind === 'answer') answer(s, name);
  else if (kind === 'desk') desk(s, name);
  else if (kind === 'face') face(s, name);
  else if (kind === 'cover') cover(s);
  else inset(s);
}

// Only what is on the screen is drawn, and a still picture is enough for whoever asked for less movement.
const all = new Map();
let going = false;
const sizes = new ResizeObserver((l) => {
  for (const e of l) {
    const p = all.get(e.target);
    if (p) fit(e.target, p);
  }
  if (!going) frame();
});
const views = new IntersectionObserver((l) => {
  for (const e of l) if (all.has(e.target)) all.get(e.target).seen = e.isIntersecting;
  if (!going) frame();
});
function fit(c, p) {
  p.w = Math.round(c.clientWidth);
  p.h = Math.round(c.clientHeight);
  p.dpr = Math.min(devicePixelRatio || 1, 3);
  c.width = p.w * p.dpr;
  c.height = p.h * p.dpr;
  p.last = -1;
}
function frame() {
  const now = performance.now();
  let more = false;
  for (const [c, p] of all) {
    if (!c.isConnected) {
      all.delete(c);
      continue;
    }
    if (!p.seen || !p.w || !p.h) continue;
    const calm = p.calm || still?.matches,
      t = calm ? 4 : (now - p.t0) / 1000,
      n = Math.floor(t * 12);
    more ||= !calm;
    if (n === p.last) continue;
    p.last = n;
    paint({ g: p.g, w: p.w, h: p.h, dpr: p.dpr, t, n }, p.scene);
  }
  going = more;
  if (more) requestAnimationFrame(frame);
}
export function show(canvas, scene, calm = false) {
  const known = all.get(canvas);
  if (known?.scene === scene) return;
  const p = known ?? { g: canvas.getContext('2d'), seen: false, calm };
  Object.assign(p, { scene, t0: performance.now(), last: -1 });
  if (!known) {
    all.set(canvas, p);
    fit(canvas, p);
    sizes.observe(canvas);
    views.observe(canvas);
  } else if (!going) frame();
}
// One finished drawing, for the pictures that cannot move: the share card, the site she guards.
export function picture(canvas, scene, w, h, dpr, t = 4) {
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  paint({ g: canvas.getContext('2d'), w, h, dpr, t, n: Math.floor(t * 12) }, scene);
}
document.fonts?.load('900 40px Londrina').then(() => {
  for (const p of all.values()) p.last = -1;
  if (!going) frame();
});
