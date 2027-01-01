async (page) => {
  const S = SHOTS,
    out = {},
    errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(AT + '/?lang=en');
  await page.waitForSelector('[data-state=ringing]', { timeout: 20000 });
  await page.click('[data-say=sleep]');
  await page.waitForSelector('[data-state=over]', { timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.click('#small');
  await page.waitForTimeout(500);
  out.working = await page.textContent('#reply');
  await page.waitForSelector('#compare:not([hidden])', { timeout: 20000 });
  await page.waitForTimeout(900);
  out.shown = await page.textContent('#reply');
  await page.screenshot({ path: S + 'w1.png' });
  await page.click('#like');
  await page.waitForSelector('[data-how=hers]', { timeout: 20000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: S + 'w2.png' });
  out.term = await page.textContent('#terminal');
  await page.click('#again');
  await page.waitForSelector('[data-how=behind]', { timeout: 20000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: S + 'w3.png' });
  await page.fill('#wish', 'change the sentence about hot');
  await page.click('#send');
  await page.waitForSelector('#compare:not([hidden])', { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: S + 'w4.png' });
  await page.click('#leave');
  await page.waitForTimeout(900);
  out.left = [await page.textContent('#reply'), await page.isEnabled('#small')];
  return { out, errs };
};
