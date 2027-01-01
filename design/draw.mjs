// Draws the two pictures that cannot draw themselves: the share card and the cover of the site she guards.
// node design/draw.mjs   (needs: npm i --no-save playwright-core)
import { createReadStream, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const { default: pw } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');

const root = new URL('..', import.meta.url).pathname,
  TYPES = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.woff2': 'font/woff2',
  };
const server = createServer((q, r) => {
  const f = normalize(join(root, q.url));
  r.writeHead(200, {
    'content-type': TYPES[extname(f)] ?? 'application/octet-stream',
  });
  createReadStream(f)
    .on('error', () => r.end())
    .pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const at = `http://127.0.0.1:${server.address().port}`,
  browser = await pw.chromium.launch(),
  page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${at}/design/card.html`);
await page.waitForSelector('[data-ready]');
await page.screenshot({
  path: `${root}gate/public/img/card.jpg`,
  type: 'jpeg',
  quality: 86,
});
const cover = await page.evaluate(async () => {
  const { picture } = await import('/gate/public/panels.js'),
    c = document.createElement('canvas');
  picture(c, 'cover', 500, 640, 2);
  return c.toDataURL('image/webp', 0.86);
});
writeFileSync(`${root}site/img/mum.webp`, Buffer.from(cover.split(',')[1], 'base64'));
await browser.close();
server.close();
