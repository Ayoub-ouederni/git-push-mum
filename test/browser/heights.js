async (page) => {
  // On every common laptop height, her words must stay below the phone and her buttons on the screen.
  const out = [];
  for (const lang of ['en', 'fr'])
    for (const [w, h] of [
      [1280, 600],
      [1280, 665],
      [1366, 650],
      [1440, 780],
      [1512, 860],
      [1920, 950],
      [900, 620],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${AT}/?lang=${lang}`);
      await page.waitForSelector('[data-state=ringing]', { timeout: 20000 });
      await page.waitForTimeout(150);
      out.push(
        await page.evaluate((k) => {
          const r = (s) => document.querySelector(s).getBoundingClientRect(),
            gap = Math.round(r('#who').top - r('.phone').bottom),
            low = Math.round(innerHeight - r('#mic').bottom);
          return `${gap >= -12 && low >= 0 ? 'ok ' : 'BAD'} ${k} gap ${gap} below ${low}`;
        }, `${lang} ${w}x${h}`),
      );
      if (w === 1280 && lang === 'en') await page.screenshot({ path: `${SHOTS}h${h}.png` });
    }
  return out;
};
