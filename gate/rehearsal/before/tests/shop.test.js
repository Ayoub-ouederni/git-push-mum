import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pay = readFileSync(new URL('../pay.html', import.meta.url), 'utf8');
test('there is a price', () => assert.match(pay, /€\d+\.\d\d/));
test('there is a button to pay', () => assert.match(pay, /<button[^>]*>Pay/));
