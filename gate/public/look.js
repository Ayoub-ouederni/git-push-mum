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
const visible = (e) => e && e.getClientRects().length > 0;

export function firstChange(before, after) {
  const a = [...before.body.querySelectorAll('*')],
    b = [...after.body.querySelectorAll('*')];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] && b[i] && (looks(a[i]) === looks(b[i]) || !(visible(a[i]) || visible(b[i])))) continue;
    return [a[i] ?? a.at(-1), b[i] ?? b.at(-1)];
  }
  return null;
}

const loaded = (f) =>
  f.contentDocument?.readyState === 'complete' && f.contentWindow.location.href !== 'about:blank'
    ? Promise.resolve()
    : new Promise((ok) => f.addEventListener('load', ok, { once: true }));

export async function showChange(old, young) {
  await Promise.all([loaded(old), loaded(young)]);
  const found = firstChange(old.contentDocument, young.contentDocument);
  if (!found) return;
  [old, young].forEach((f, i) => {
    const room = Math.min(40, f.clientHeight * 0.15);
    f.contentWindow.scrollTo(0, f.contentWindow.scrollY + found[i].getBoundingClientRect().top - room);
  });
}

const [old, young] = document.querySelectorAll('body.look iframe');
if (young) showChange(old, young);
