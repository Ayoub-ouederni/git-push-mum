// House tests. They live in the cell, not in the pushed code, so nobody can delete them at 3 a.m.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, normalize } from 'node:path';

const SITE = process.env.SITE;
const files = readdirSync(SITE, { recursive: true }).map(String);
const pages = files.filter((f) => f.endsWith('.html'));
const read = (f) => readFileSync(join(SITE, f), 'utf8');

test('the home page is there', () => { assert.ok(existsSync(join(SITE, 'index.html'))); assert.ok(read('index.html').length > 200); });
test('every page has a title and works on a phone', () => {
  for (const p of pages) { assert.match(read(p), /<title>[^<]+<\/title>/i, p); assert.match(read(p), /name="viewport"/i, p); }
});
test('no broken link or missing picture', () => {
  for (const p of pages) for (const [, link] of read(p).matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:|#|\/live\/)/.test(link)) continue;
    const target = normalize(join(SITE, link.startsWith('/') ? '.' : join(p, '..'), link.split(/[?#]/)[0]));
    assert.ok(target.startsWith(normalize(SITE)) && existsSync(target), `${p} -> ${link}`);
  }
});
test('every tag that opens also closes', () => {
  for (const p of pages) for (const tag of ['main', 'section', 'div', 'p', 'h1', 'h2', 'a', 'button', 'style', 'script']) {
    const n = (re) => (read(p).match(re) ?? []).length;
    assert.equal(n(new RegExp(`<${tag}[\\s>]`, 'gi')), n(new RegExp(`</${tag}>`, 'gi')), `<${tag}> in ${p}`);
  }
});
test('nothing heavy, nothing hidden', () => {
  for (const f of files) { const s = lstatSync(join(SITE, f)); assert.ok(!s.isSymbolicLink(), f); assert.ok(s.size < 3e6, f); }
});
