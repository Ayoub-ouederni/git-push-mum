async (page) => {
  const S = SHOTS,
    errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  const at = Date.parse('2027-01-01T02:12:00Z'),
    row = (o) => ({
      id: 1,
      asked_by: 'son',
      version: '88fe67a',
      asked_at: at,
      answered_at: at,
      sentence: '',
      in_english: '',
      plea: '',
      status: 'refused',
      words: '',
      by_voice: false,
      meaning: null,
      reason: '',
      rehearsal: false,
      asked_mum: true,
      seal: null,
      ...o,
    });
  const data = [
    row({
      status: 'published',
      asked_by: 'mum',
      words: 'oui',
      meaning: 'yes',
      seal: 'a1b2c3d4',
      sentence:
        "Tu as demandé : « C'est écrit trop petit »\nJ'ai changé la page d'accueil. Regarde avant et après. Si ça te plaît, dis oui.",
      in_english: "She asked: “C'est écrit trop petit”\nWhat changed: the front page. Written by z-ai/glm-5.3:free.",
    }),
    row({
      words: 'ارقد يا وليدي',
      meaning: 'sleep',
      by_voice: true,
      sentence:
        "Ton fils veut changer la page où les gens paient. Il est 3 h 12.\nIl te dit : « deux minutes »\nLes contrôles automatiques n'ont rien trouvé de cassé.",
      in_english:
        'Your son wants to change the page where people pay. It is 3:12 in the morning.\nHe says: “deux minutes”\nThe automatic checks found nothing broken.',
    }),
    row({ status: 'blocked', reason: 'There is a password or a key in this code.' }),
    row({
      status: 'undone',
      rehearsal: true,
      words: 'Oui.',
      meaning: 'yes',
      sentence: "Ton fils veut changer la page d'accueil. Il est 5 h 08.",
    }),
  ];
  await page.route('**/registry.json', (r) => r.fulfill({ json: data }));
  await page.route('**/tricks.json', (r) => r.fulfill({ json: [{}, {}] }));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(AT + '/registry?lang=en');
  await page.waitForTimeout(700);
  await page.screenshot({ path: S + 'r1.png', fullPage: true });
  await page.goto(AT + '/registry?lang=fr');
  await page.waitForTimeout(500);
  await page.screenshot({ path: S + 'r2.png', fullPage: true });
  await page.unroute('**/registry.json');
  await page.unroute('**/tricks.json');
  return errs;
};
