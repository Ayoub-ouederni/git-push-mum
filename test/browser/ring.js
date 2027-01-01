async (page) => {
  // The bell starts with the first touch, follows the shaking, and is cut when she answers.
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(() => {
    window.log = [];
    const S = AudioBufferSourceNode.prototype,
      a = S.start,
      z = S.stop;
    S.start = function (...x) {
      log.push(['start', Math.round(performance.now()), +this.buffer.duration.toFixed(2)]);
      return a.apply(this, x);
    };
    S.stop = function (...x) {
      log.push(['stop', Math.round(performance.now())]);
      return z.apply(this, x);
    };
  });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${AT}/?lang=en`);
  await page.waitForSelector('[data-state=ringing]');
  await page.waitForTimeout(500);
  await page.click('#who');
  await page.waitForTimeout(6800);
  await page.click('[data-say=sleep]');
  await page.waitForSelector('[data-state=over]');
  await page.waitForTimeout(3500);
  return { log: await page.evaluate(() => log), errs };
};
