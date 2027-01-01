// Plays a script in a real browser and keeps the pictures. ops/local.sh must be running.
// SHOTS=/tmp/shots node test/browser/run.mjs test/browser/tour.js [chromium|webkit|firefox]   (needs: npm i --no-save playwright-core)
import { mkdirSync, readFileSync } from 'node:fs';
const { default: pw } = await import(process.env.PLAYWRIGHT ?? 'playwright-core'),
  [file, kind = 'chromium'] = process.argv.slice(2);
globalThis.SHOTS = `${process.env.SHOTS ?? '/tmp/shots'}/`;
mkdirSync(SHOTS, { recursive: true });
globalThis.AT = process.env.AT ?? 'http://127.0.0.1:9501';
const browser = await pw[kind].launch({
  args: kind === 'chromium' ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : [],
});
const page = await (
  await browser.newContext({ hasTouch: true, deviceScaleFactor: Number(process.env.DPR ?? 1) })
).newPage();
try {
  console.log(JSON.stringify(await (0, eval)(readFileSync(file, 'utf8'))(page), null, 1));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
await browser.close();
