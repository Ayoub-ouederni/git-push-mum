// The words under the picture must match what really happened, and a lost connection must say so.
async (page) => {
  const out = {},
    errs = [],
    over = (how) => page.waitForSelector(`[data-state=over][data-how=${how}]`, { timeout: 20000 });
  page.on('pageerror', (e) => errs.push(String(e)));
  const read = async () => ({
    verdict: await page.textContent('#verdict'),
    story: await page.textContent('#story'),
    frame: new URL(await page.getAttribute('#site', 'src'), AT).pathname.split('/').pop(),
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(AT + '/?lang=en');
  await page.waitForSelector('[data-state=ringing]', { timeout: 20000 });

  await page.context().setOffline(true);
  await page.click('[data-say=no]');
  await page.waitForTimeout(400);
  out.offline = [await page.textContent('#note'), await page.isEnabled('[data-say=no]')];
  await page.context().setOffline(false);
  await page.waitForTimeout(3500);
  await page.click('[data-say=sleep]');
  await over('sleep');
  out.sleep = await read();

  await page.fill('#wish', 'change the sentence about hot');
  await page.click('#send');
  await page.waitForSelector('#compare:not([hidden])', { timeout: 20000 });
  await page.click('#like');
  await over('hers');
  await page.waitForTimeout(1500);
  out.hers = await read();
  out.hersSeen = /My mum is responsible/.test(await page.frameLocator('#site').locator('body').textContent());
  await page.locator('#site').scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + 's1.png' });
  await page.click('#again');
  await over('behind');
  out.behind = await read();
  await page.click('#fresh');
  await page.waitForSelector('[data-state=ringing]', { timeout: 20000 });

  await page.click('[data-say=yes]');
  await over('yes');
  out.yes = await read();
  await page.click('#undo');
  await over('undone');
  out.undone = await read();
  await page.click('#small');
  await page.waitForSelector('#compare:not([hidden])', { timeout: 20000 });
  out.small = await page.textContent('#reply');
  await page.click('#like');
  await over('hers');
  await page.click('#undo');
  await over('unmade');
  out.unmade = await read();
  await page.locator('#truth').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + 's2.png' });
  return { out, errs };
};
