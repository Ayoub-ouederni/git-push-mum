async (page) => {
  // After she has answered: nothing may stick out on the side, on any phone, in any language.
  const out = [];
  for (const few of [
    [320, 360],
    [375, 390],
    [414, 1280],
  ])
    await Promise.all(
      ['en', 'fr'].flatMap((lang) =>
        few.map(async (w) => {
          // four at a time: a browser only keeps six lines open
          const p = await page.context().newPage();
          await p.setViewportSize({ width: w, height: 760 });
          await p.goto(`${AT}/?lang=${lang}`);
          await p.waitForSelector('[data-state=ringing]', { timeout: 40000 });
          const cut = () =>
            p.evaluate(() =>
              [...document.querySelectorAll('#answers button, #turn button, .next button, #wish, #turnTitle')]
                .filter(
                  (b) =>
                    b.offsetWidth &&
                    (b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth),
                )
                .map((b) => b.id || b.dataset.say),
            );
          await p.waitForTimeout(700); // the bubbles have landed
          const a = await cut();
          await p.screenshot({ path: `${SHOTS}ring-${lang}-${w}.png` });
          await p.click('[data-say=no]');
          await p.waitForSelector('[data-state=over]', { timeout: 40000 });
          await p.waitForTimeout(2200);
          await p.screenshot({ path: `${SHOTS}over-${lang}-${w}.png`, fullPage: true });
          const b = await cut(),
            wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          out.push(`${a.length || b.length || wide > 0 ? 'BAD' : 'ok '} ${lang} ${w} cut ${[...a, ...b]} wide ${wide}`);
          await p.close();
        }),
      ),
    );
  return out.sort();
};
