// Before and after, side by side: both pictures go to the first thing that really changed, so she never compares two identical tops.
const words = (e) =>
  [...e.childNodes]
    .filter((n) => n.nodeType === 3)
    .map((n) => n.data.trim())
    .join(' ')
    .trim();
// Letters count only where there are words: an empty box inherits a size that nobody can see.
const looks = (e) => {
  const s = e.ownerDocument.defaultView.getComputedStyle(e),
    w = words(e);
  return [w, w && s.fontSize, w && s.color, s.backgroundColor, e.tagName === 'IMG' ? e.src.split('/').pop() : ''].join(
    '|',
  );
};
const size = (e) => parseFloat(e.ownerDocument.defaultView.getComputedStyle(e).fontSize),
  unsized = (e) => looks(e).replace(`|${size(e)}px|`, '|');
const visible = (e) => e && e.getClientRects().length > 0;

// The first thing that changed and, when only sizes moved, the first sentence in ordinary letters that did.
export function firstChange(before, after) {
  const a = [...before.body.querySelectorAll('*')],
    b = [...after.body.querySelectorAll('*')];
  let first = null;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] && b[i] && (looks(a[i]) === looks(b[i]) || !(visible(a[i]) || visible(b[i])))) continue;
    const pair = [a[i] ?? a.at(-1), b[i] ?? b.at(-1)];
    if (!a[i] || !b[i] || unsized(a[i]) !== unsized(b[i])) return [first ?? pair];
    if (size(a[i]) <= size(before.body)) return [first ?? pair, pair];
    first ??= pair;
  }
  return [first];
}

const loaded = (f) =>
  f.contentDocument?.readyState === 'complete' && f.contentWindow.location.href !== 'about:blank'
    ? Promise.resolve()
    : new Promise((ok) => f.addEventListener('load', ok, { once: true }));

export async function showChange(old, young) {
  await Promise.all([loaded(old), loaded(young)]);
  const [first, text] = firstChange(old.contentDocument, young.contentDocument);
  if (!first) return;
  const frames = [old, young],
    box = (pair, i) => pair[i].getBoundingClientRect();
  // A big title can fill a small frame alone, and then says little about the letters she found too small.
  const both = !text || frames.every((f, i) => box(text, i).bottom - box(first, i).top < f.clientHeight * 0.85);
  frames.forEach((f, i) => {
    const room = Math.min(40, f.clientHeight * 0.15);
    f.contentWindow.scrollTo(0, f.contentWindow.scrollY + box(both ? first : text, i).top - room);
  });
}

const [old, young] = document.querySelectorAll('body.look iframe');
if (young) showChange(old, young);
