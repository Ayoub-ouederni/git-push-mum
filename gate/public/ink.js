// The ink. Every picture on this site is drawn here, in your browser, by code: no photo, no generated image.
export const INK = '#2a1230',
  CREAM = '#fff3da',
  GOLD = '#ffce3d',
  RED = '#e23b3b';
const SKIN = '#eba784',
  SHADE = '#b0647c',
  HAIR = '#3a1d2c';

// Points, written the way SVG writes them: 'x,y x,y'.
const at = (s) => s.split(' ').map((p) => p.split(',').map(Number));

// The same hand every time: chance, but always the same chance.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A smooth line through every point.
function curve(pts, closed = false, step = 5) {
  const n = pts.length,
    out = [],
    near = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [near(i - 1), near(i), near(i + 1), near(i + 2)],
      k = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k,
        f = (q) =>
          0.5 *
          (2 * b[q] +
            (c[q] - a[q]) * t +
            (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
            (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
export const trace = (g, p) => {
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
};
export const disc = (g, x, y, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
export const oval = (x, y, a, b, n = 18) =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.283) * a, y + Math.sin((i / n) * 6.283) * b]);
export const poly = (g, p, color, w) => {
  trace(g, p);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (!w) return;
  g.lineWidth = w;
  g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.stroke();
};

// A nib: the line swells and thins. `take` redraws the same line with a slightly different hand, so a drawing breathes.
export function pen(g, seed, take = 0) {
  const R = rng(seed);
  const ink = (pts, w = 7, o = {}) => {
    const p = curve(pts, o.closed),
      a1 = R() * 9 + take * 2.1,
      a2 = R() * 9 + take * 1.7,
      left = [],
      right = [],
      [t0, t1] = o.taper ?? [0.25, 0.25];
    if (o.closed) p.push(p[0]);
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)],
        b = p[Math.min(p.length - 1, i + 1)],
        t = i / (p.length - 1),
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy) || 1;
      let k = 0.86 + 0.16 * Math.sin(i * 0.11 + a1) + 0.07 * Math.sin(i * 0.43 + a2);
      if (!o.closed) k *= Math.min(1, t0 ? 0.12 + t / t0 : 1) * Math.min(1, t1 ? 0.12 + (1 - t) / t1 : 1);
      const wob = 0.9 * Math.sin(i * 0.07 + a2),
        h = (w * k) / 2,
        nx = -dy / l,
        ny = dx / l;
      left.push([p[i][0] + nx * (h + wob), p[i][1] + ny * (h + wob)]);
      right.push([p[i][0] - nx * (h - wob), p[i][1] - ny * (h - wob)]);
    }
    g.fillStyle = o.color ?? INK;
    trace(g, left.concat(right.reverse()));
    g.fill();
  };
  const fill = (pts, color, alpha = 1) => {
    trace(g, curve(pts, true));
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fill();
    g.globalAlpha = 1;
  };
  const inside = (pts, draw) => {
    g.save();
    trace(g, curve(pts, true));
    g.clip();
    draw();
    g.restore();
  };
  // A closed shape: its colour, what is painted on it, then its line.
  const shape = (pts, color, w = 6, draw) => {
    fill(pts, color);
    if (draw) inside(pts, draw);
    ink(pts, w, { closed: true });
  };
  const hatch = (x, y, w, h, n, angle, len, lw, color) => {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28,
        r = Math.sqrt(R()),
        cx = x + Math.cos(a) * r * w,
        cy = y + Math.sin(a) * r * h,
        d = angle + (R() - 0.5) * 0.25,
        l = (len * (0.6 + R() * 0.7)) / 2;
      ink(
        [
          [cx - Math.cos(d) * l, cy - Math.sin(d) * l],
          [cx, cy + 1.5],
          [cx + Math.cos(d) * l, cy + Math.sin(d) * l],
        ],
        lw,
        { color, taper: [0.4, 0.4] },
      );
    }
  };
  return { ink, fill, inside, shape, hatch };
}

// His mother: curlers, flowered dressing gown. Moods: tired, asleep, peeking, shout, shouting, proud, doubt.
export function mum(g, mood, take = 0) {
  const { ink, fill, inside, shape, hatch } = pen(g, 7, take),
    loud = mood.startsWith('shout'),
    jaw = mood === 'shout' ? 26 : mood === 'shouting' ? 12 : 0,
    shut = mood === 'asleep' || mood === 'proud';
  const gown = at('-150,190 -120,112 -52,84 0,98 52,84 120,112 150,190'),
    body = [...gown, [158, 330], [-158, 330]];
  fill(body, '#2fa39a');
  inside(body, () => {
    for (const [x, y] of at(
      '-110,150 -60,128 -20,168 34,136 86,160 122,138 -130,196 60,200 -80,226 -28,232 18,258 110,222 -126,262 76,268',
    )) {
      for (let i = 0; i < 5; i++)
        disc(g, x + 7 * Math.cos(i * 1.257), y + 7 * Math.sin(i * 1.257), 5.6, i % 2 ? '#ffd0dc' : '#ff8fb0');
      disc(g, x, y, 4, GOLD);
    }
    fill(at('40,80 170,90 170,340 70,340'), '#15606d', 0.45);
  });
  ink(gown, 6);
  ink(at('-52,84 -22,128 0,150 22,128 52,84'), 5);
  fill(at('-30,60 -34,100 0,122 34,100 30,60'), SHADE);
  for (const s of [-1, 1])
    ink(
      [
        [s * 30, 64],
        [s * 34, 98],
      ],
      5,
    );

  shape(at('-88,20 -98,-40 -70,-92 0,-112 70,-92 98,-40 88,20 40,40 -40,40'), '#4a2230');
  const face = [
    [-74, -50],
    [-80, 0],
    [-66, 48 + jaw * 0.4],
    [-34, 82 + jaw],
    [0, 90 + jaw],
    [34, 82 + jaw],
    [66, 48 + jaw * 0.4],
    [80, 0],
    [74, -50],
    [40, -76],
    [0, -82],
    [-40, -76],
  ];
  shape(face, SKIN, 7, () => {
    fill(at('34,-90 46,-20 30,30 44,130 110,130 110,-90'), SHADE, 0.75);
    if (mood === 'proud') for (const s of [-1, 1]) disc(g, s * 48, 32, 15, '#e7727f88');
    else hatch(-50, 34, 12, 8, 6, 1.1, 14, 2, SHADE);
  });
  for (const s of [-1, 1]) {
    const closed = shut || (mood === 'peeking' && s < 0);
    if (closed && mood === 'proud')
      ink(
        [
          [s * 14, 2],
          [s * 36, -16],
          [s * 60, 0],
        ],
        7,
      );
    else if (closed)
      ink(
        [
          [s * 14, -6],
          [s * 36, 4],
          [s * 60, -8],
        ],
        6,
      );
    else {
      const lid = loud ? -30 : mood === 'doubt' && s > 0 ? -28 : -20;
      shape(
        [
          [s * 14, -8],
          [s * 30, lid],
          [s * 52, lid + 4],
          [s * 60, -6],
          [s * 44, 6],
          [s * 26, 5],
        ],
        '#fffaf0',
        4.5,
        () => {
          disc(g, s * 36 + (loud ? -4 : 3), -9, loud ? 7.5 : 8.5, INK);
          disc(g, s * 36 - 3, -12, 2.6, '#fff');
          if (!loud && !(mood === 'doubt' && s > 0))
            fill(
              [
                [s * 6, -40],
                [s * 70, -40],
                [s * 66, -9],
                [s * 10, -11],
              ],
              '#c98078',
            );
        },
      );
    }
    ink(
      [
        [s * 22, 14],
        [s * 40, 19],
        [s * 58, 12],
      ],
      3,
    );
    if (!loud && mood !== 'proud')
      ink(
        [
          [s * 24, 21],
          [s * 40, 26],
          [s * 56, 20],
        ],
        2.5,
      );
    const up = mood === 'doubt' && s > 0 ? -14 : mood === 'proud' ? -6 : 0;
    ink(
      loud
        ? [
            [s * 8, -26],
            [s * 34, -48],
            [s * 66, -46],
          ]
        : [
            [s * 10, -34 + up],
            [s * 36, -44 + up],
            [s * 64, -34 + up],
          ],
      9,
      { taper: [0.15, 0.6] },
    );
  }
  fill(at('-10,4 -17,22 0,30 17,22 10,4'), '#d98273');
  ink(at('-8,-2 -17,22 0,30 17,22'), 4.5);
  if (loud) {
    const low = 82 + jaw;
    shape(
      [
        [-36, 46],
        [0, 40],
        [36, 46],
        [42, 50 + jaw],
        [22, low - 4],
        [0, low],
        [-22, low - 4],
        [-42, 50 + jaw],
      ],
      '#3a0c22',
      6,
      () => {
        fill(at('-50,34 50,34 40,56 0,60 -40,56'), '#fff');
        fill(
          [
            [-24, low + 4],
            [-14, low - 20],
            [14, low - 20],
            [24, low + 4],
          ],
          '#e2566b',
        );
      },
    );
  } else if (mood === 'proud')
    shape(at('-36,42 0,50 36,42 26,64 0,72 -26,64'), '#3a0c22', 5.5, () =>
      fill(at('-44,34 44,34 34,56 0,62 -34,56'), '#fff'),
    );
  else if (mood === 'asleep') {
    shape(oval(4, 56, 11 + take, 8 + take, 10), '#3a0c22', 5);
  } else {
    const tilt = mood === 'doubt' ? 7 : 0;
    ink(
      [
        [-24, 56 + tilt],
        [0, 50],
        [24, 57 - tilt],
      ],
      7,
    );
    ink(at('-10,68 0,70 11,68'), 3.5);
  }
  for (const [x, y, turn, w] of [
    [-58, -78, -0.7, 40],
    [-22, -100, -0.2, 44],
    [22, -100, 0.2, 44],
    [58, -78, 0.7, 40],
    [-88, -42, -1.3, 40],
    [88, -42, 1.3, 40],
    [0, -66, 0, 46],
  ])
    curler(g, x, y, turn, w, take);
}
function curler(g, x, y, turn, w, take) {
  const { fill, shape } = pen(g, Math.round(x + 200), take);
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  shape(
    [
      [-w / 2, -15],
      [w / 2, -15],
      [w / 2 + 3, 0],
      [w / 2, 15],
      [-w / 2, 15],
      [-w / 2 - 3, 0],
    ],
    '#ff7fa8',
    5,
    () => {
      fill(at('-40,4 40,4 40,30 -40,30'), '#c7447c');
      for (let i = -2; i < 3; i++) for (const u of [-7, 2]) disc(g, i * 8, u, 1.9, '#7a1f55');
    },
  );
  g.restore();
}

// Her son: curls, glasses, three days of beard, the Christmas jumper. Moods: waits, happy, blown, asleep, eats.
export function son(g, mood, take = 0) {
  const { ink, fill, inside, shape } = pen(g, 3, take),
    blown = mood === 'blown';
  const jumper = at('-140,220 -118,120 -50,88 50,88 118,120 140,220'),
    body = [...jumper, [146, 330], [-146, 330]];
  fill(body, '#c62f3c');
  inside(body, () => {
    g.fillStyle = CREAM;
    for (let i = -7; i < 8; i++)
      for (const y of [128, 212, 260]) {
        g.fillRect(i * 20 - 4, y + (i % 2) * 6, 8, 8);
        g.fillRect(i * 20 + 4, y + 32 + (i % 2) * 6, 8, 8);
      }
    g.fillStyle = '#1d6b43';
    g.fillRect(-150, 190, 300, 12);
    g.fillRect(-150, 112, 300, 7);
    fill(at('50,80 170,100 170,340 80,340'), '#5b1450', 0.45);
  });
  ink(jumper, 6);
  fill(at('-28,60 -32,96 0,110 32,96 28,60'), SHADE);
  for (const s of [-1, 1])
    ink(
      [
        [s * 28, 66],
        [s * 32, 94],
      ],
      5,
    );

  const curls = blown
    ? [
        [30, -96, 26],
        [62, -92, 24],
        [92, -86, 20],
        [118, -84, 15],
        [76, -62, 24],
        [104, -56, 18],
        [132, -62, 11],
        [0, -94, 24],
        [-30, -84, 20],
        [90, -30, 18],
        [116, -30, 12],
      ]
    : [
        [-62, -62, 26],
        [-40, -90, 27],
        [-6, -102, 28],
        [30, -96, 27],
        [58, -70, 26],
        [-76, -32, 20],
        [74, -36, 20],
        [-20, -74, 26],
        [18, -74, 26],
      ];
  const flap = (i) => (blown ? Math.sin(i * 2 + take * 2.1) * 3 : 0);
  curls.forEach(([x, y, r], i) => ink(oval(x, y + flap(i), r, r, 12), 7, { closed: true }));
  curls.forEach(([x, y, r], i) => fill(oval(x, y + flap(i), r, r, 12), HAIR));
  for (const [x, y, r] of curls)
    ink(
      [
        [x - r * 0.5, y - r * 0.1],
        [x - r * 0.1, y - r * 0.55],
        [x + r * 0.4, y - r * 0.3],
      ],
      4,
      { color: '#8a4a55' },
    );

  const jaw = mood === 'happy' ? 12 : blown ? 8 : 0,
    cheeks = mood === 'eats' ? 12 : 0;
  shape(
    [
      [-66, -50],
      [-70, 0],
      [-58 - cheeks, 44],
      [-32 - cheeks / 2, 78 + jaw],
      [0, 88 + jaw],
      [32 + cheeks / 2, 78 + jaw],
      [58 + cheeks, 44],
      [70, 0],
      [66, -50],
      [30, -66],
      [-30, -66],
    ],
    SKIN,
    7,
    () => {
      fill(at('28,-80 42,-10 26,30 40,110 100,110 100,-80'), SHADE, 0.7);
      fill(at('-90,30 -40,38 0,34 40,38 92,26 80,120 -80,120'), '#6a3a48', 0.55);
      const q = rng(4);
      for (let i = 0; i < 90; i++) {
        const x = -56 + q() * 112,
          y = 36 + q() * 58;
        ink(
          [
            [x, y],
            [x + 1.5, y + 5],
          ],
          1.7,
          { taper: [0.3, 0.3] },
        );
      }
    },
  );
  for (const s of [-1, 1]) {
    const dx = blown ? 12 : 0,
      dy = blown ? -10 - s * 8 : 0,
      lens = [
        [s * 9 + dx, -28 + dy],
        [s * 52 + dx, -30 + dy],
        [s * 56 + dx, 2 + dy],
        [s * 32 + dx, 12 + dy],
        [s * 10 + dx, 4 + dy],
      ];
    if (mood === 'asleep' || mood === 'eats')
      ink(
        mood === 'eats'
          ? [
              [s * 16, -2],
              [s * 32, -16],
              [s * 48, -2],
            ]
          : [
              [s * 16, -10],
              [s * 32, -2],
              [s * 48, -12],
            ],
        5.5,
      );
    else {
      fill(oval(s * 32, -10, 17, 14), '#fff');
      disc(g, s * 32 + (blown ? 6 : 0), -9 + (mood === 'happy' ? -3 : 0), mood === 'waits' ? 7.5 : 6, INK);
    }
    if (mood !== 'happy' && mood !== 'eats')
      ink(
        [
          [s * 18, 13],
          [s * 34, 19],
          [s * 50, 12],
        ],
        3,
      );
    fill(lens, '#a5f0ff', mood === 'waits' ? 0.35 : 0.22);
    ink(lens, 6.5, { closed: true });
    ink(
      [
        [s * 16 + dx, -4 + dy],
        [s * 30 + dx, -22 + dy],
      ],
      3,
      { color: '#fff' },
    );
    const [a, b, c] = {
      happy: [-46, -58, -48],
      blown: [-52, -52, -38],
      eats: [-42, -52, -44],
    }[mood] ?? [-42, -48, -36];
    ink(
      [
        [s * 12, a],
        [s * 34, b],
        [s * 57, c],
      ],
      8,
      { taper: [0.2, 0.5] },
    );
  }
  ink(at('-10,-18 0,-22 10,-18'), 5);
  ink(at('-6,0 -13,22 2,28 12,22'), 4.5);
  if (mood === 'happy')
    shape(at('-34,40 0,48 34,40 26,68 0,78 -26,68'), '#3a0c22', 5.5, () =>
      fill(at('-40,34 40,34 32,54 0,60 -32,54'), '#fff'),
    );
  else if (blown) {
    shape(oval(6, 56, 24, 15 + take * 2, 10), '#3a0c22', 5.5);
    ink(at('-10,50 6,54 24,48'), 4, { color: '#fff' });
  } else if (mood === 'asleep') {
    shape(oval(4, 56, 12 + take, 8 + take, 10), '#3a0c22', 5);
    shape(at('14,60 20,62 21,84 16,90 11,84'), '#a5f0ff', 3.5);
  } else if (mood === 'eats')
    ink(
      [
        [-16, 54 + take],
        [0, 60 - take],
        [16, 53 + take],
      ],
      7,
    );
  else ink(at('-20,54 0,50 20,55'), 6);
}

// Her hand, one finger up. Turn it and it points.
export function hand(g, take = 0) {
  const { ink, fill, shape } = pen(g, 11, take);
  shape(at('-34,52 32,50 44,190 -50,190'), '#2fa39a', 6, () => {
    for (const [x, y] of at('-16,92 18,120 -20,150')) {
      for (let i = 0; i < 5; i++) disc(g, x + 7 * Math.cos(i * 1.257), y + 7 * Math.sin(i * 1.257), 5.6, '#ff8fb0');
      disc(g, x, y, 4, GOLD);
    }
    fill(at('14,40 60,40 60,200 20,200'), '#15606d', 0.45);
  });
  shape(at('-20,8 -22,-52 -16,-70 -4,-70 2,-52 3,8'), SKIN, 6);
  shape(at('-32,2 -6,-6 24,-4 34,14 30,46 0,58 -28,48 -36,24'), SKIN, 6, () =>
    fill(at('12,-14 50,-14 44,70 4,70'), SHADE, 0.6),
  );
  for (const x of [4, 18])
    ink(
      [
        [x, 2],
        [x + 2, 14],
        [x - 1, 26],
      ],
      4,
    );
  shape(at('-34,22 -14,20 10,28 10,40 -10,42 -32,42'), SKIN, 5);
}

// A plate of couscous, steaming. He will eat.
export function couscous(g, take = 0) {
  const { ink, fill, shape } = pen(g, 21, take);
  shape(at('-62,0 -46,-30 -16,-50 16,-50 46,-30 62,0 0,12'), '#f4c95d', 6, () => {
    const q = rng(8);
    for (let i = 0; i < 120; i++) disc(g, -64 + q() * 128, -50 + q() * 62, 1.8, i % 3 ? '#d99a2b' : '#fff1b8');
  });
  shape(at('-40,-18 -8,-40 -2,-30 -32,-8'), '#ef7d2d', 5);
  shape(at('6,-42 42,-22 36,-12 0,-32'), '#6fae3f', 5);
  for (const [x, y] of at('-6,-14 14,-10 -22,-2 28,-4')) shape(oval(x, y, 7, 6.5, 8), '#e9b872', 3.5);
  shape(at('-92,-4 0,8 92,-4 70,30 30,44 -30,44 -70,30'), '#fffaf0', 6, () => {
    for (let i = -5; i < 6; i++) disc(g, i * 15, 20 - Math.abs(i) * 1.2, 4.5, i % 2 ? '#2b6fd6' : RED);
    fill(at('30,-10 110,-10 110,60 20,60'), SHADE, 0.3);
  });
  for (const x of [-88, -66, 62, 84])
    ink(
      [
        [x, -24 - Math.abs(x) / 8],
        [x + (take - 1) * 5 + 8, -46],
        [x - (take - 1) * 5, -66],
        [x + 8, -86],
      ],
      5,
      { color: '#fff' },
    );
}

// The red telephone. `base` stays on the table, the other half jumps.
export function phone(g, part, take = 0) {
  const { ink, shape } = pen(g, part === 'base' ? 2 : 4, take);
  if (part === 'base') {
    shape(at('-44,30 -30,-8 30,-8 44,30 40,40 -40,40'), RED, 5.5);
    shape(oval(0, 15, 15, 14), CREAM, 4);
    for (let i = 0; i < 7; i++) disc(g, 9.5 * Math.cos(i * 0.8 + 1), 15 + 9 * Math.sin(i * 0.8 + 1), 1.9, INK);
    return;
  }
  shape(at('-54,-2 -50,-18 0,-26 50,-18 54,-2 46,10 30,6 26,-6 0,-9 -26,-6 -30,6 -46,10'), RED, 5.5);
  ink(at('-34,-14 0,-19 30,-15'), 3, { color: '#ffb0a0' });
}

// The back of his laptop, with one sticker too many.
export function laptop(g, take = 0) {
  const { ink, shape } = pen(g, 9, take);
  poly(g, at('-108,0 108,0 122,80 -122,80'), '#77709f', 5);
  disc(g, 0, 40, 10, '#c9f4ff');
  shape(oval(-70, 48, 15, 13, 10), GOLD, 3.5);
  shape(at('54,26 86,30 84,54 52,50'), '#8fe08a', 3.5);
  ink(at('-132,82 0,85 132,82'), 9, { taper: [0.02, 0.02] });
}
