import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the page still says who is in charge', () => {
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /my mother/i);
});
