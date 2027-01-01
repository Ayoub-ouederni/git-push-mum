async (page) => {
  const S = SHOTS,
    out = {},
    errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  const one = async (tag, w, h, lang, say) => {
    const p = await page.context().newPage();
    await p.setViewportSize({ width: w, height: h });
    p.on('pageerror', (e) => errs.push(tag + ' ' + e));
    p.on('response', (r) => r.status() >= 400 && errs.push(tag + ' ' + r.status() + ' ' + r.url()));
    await p.goto(AT + '/?lang=' + lang);
    await p.waitForSelector('[data-state=ringing]', { timeout: 20000 });
    await p.waitForTimeout(700);
    await p.screenshot({ path: S + tag + '-1.png' });
    out[tag] = await p.evaluate(() => ({
      fits: [...document.querySelectorAll('#answers button')].every(
        (b) => b.getBoundingClientRect().bottom <= innerHeight,
      ),
      side: document.documentElement.scrollWidth > innerWidth,
      top: Math.round(document.getElementById('who').getBoundingClientRect().top),
    }));
    await p.click(`[data-say=${say}]`);
    await p.waitForSelector('[data-state=over]', { timeout: 20000 });
    await p.waitForTimeout(500);
    await p.screenshot({ path: S + tag + '-2.png' });
    await p.waitForTimeout(2200);
    await p.screenshot({ path: S + tag + '-3.png' });
    if (tag === 'c') await p.screenshot({ path: S + tag + '-4.png', fullPage: true });
    await p.close();
  };
  await Promise.all([
    one('a', 390, 664, 'en', 'sleep'),
    one('b', 390, 844, 'fr', 'yes'),
    one('c', 1280, 800, 'en', 'eat'),
    one('d', 360, 560, 'fr', 'sleep'),
    one('e', 320, 568, 'en', 'yes'),
  ]);
  return { out, errs };
};
