// The son's own commands, run inside the gate. None of them can answer in his mother's place.
import { createHash, randomBytes } from 'node:crypto';
import { openDb } from './lib/db.js';
import { telegram } from './lib/telegram.js';
import { workos } from './lib/identity.js';
import { createPapers } from './lib/papers.js';

const db = openDb(`${process.env.GATE_DATA}/registry.db`);
const [cmd, arg] = process.argv.slice(2);
const secret = () => randomBytes(24).toString('base64url'),
  hash = (s) => createHash('sha256').update(s).digest('hex');
const tg = telegram({ base: process.env.TELEGRAM_BASE, chatOf: () => null });
if (cmd === 'son') {
  // prints the link where he says who he is, once and for all
  const id = workos({
    base: process.env.WORKOS_BASE,
    clientId: process.env.WORKOS_CLIENT_ID,
    redirect: `${process.env.GATE_URL}/signed`,
  });
  console.log(createPapers({ db, id, now: Date.now }).link({ role: 'son' }));
} else if (cmd === 'invite' && arg !== '--stand-in' && !db.setting('son')) {
  console.error('First say who you are: admin.js son. Otherwise nothing stops you from being your own mother.');
  process.exit(1);
} else if (cmd === 'invite') {
  // prints a link that works once, for one day: she may be asleep
  const code = secret(),
    me = await tg.call('getMe', {});
  db.set('invite', { hash: hash(code), until: Date.now() + 86400000, standIn: arg === '--stand-in' });
  console.log(`https://t.me/${me.username}?start=${code}`);
} else if (cmd === 'push-key') {
  // goes straight into the Mac keychain, never on screen
  const key = secret();
  db.set('pushHash', hash(key));
  process.stdout.write(key);
} else if (cmd === 'webhook') {
  const s = secret();
  db.set('webhookSecret', s);
  await tg.call('setWebhook', {
    url: `${arg}/telegram`,
    secret_token: s,
    allowed_updates: ['message', 'callback_query'],
    max_connections: 1,
  });
  console.log('Telegram will call the gate.');
} else if (cmd === 'speak') {
  // the language of a rehearsal; his mother always gets hers
  const mum = db.setting('mum');
  if (!mum?.standIn || !['en', 'fr'].includes(arg)) {
    console.error('Only for a rehearsal: speak en | speak fr');
    process.exit(1);
  }
  db.set('mum', { ...mum, lang: arg });
  console.log(`The rehearsal now speaks ${arg}.`);
} else console.log('son | invite [--stand-in] | speak en|fr | push-key | webhook <gate url>');
