// Free models, one slow, one busy, one talking nonsense: she still gets her change.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createCoder } from '../gate/lib/coder.js';

const files = { 'index.html': '<h1>Bread</h1>' },
  good = JSON.stringify({ edits: [{ file: 'index.html', find: 'Bread', replace: 'Good bread' }] });
async function asking(behave, options) {
  const asked = [],
    s = http.createServer(async (q, r) => {
      let b = '';
      for await (const c of q) b += c;
      const { model } = JSON.parse(b);
      asked.push(model);
      const [ms, code, text] = behave[model];
      setTimeout(() => {
        r.statusCode = code;
        r.end(JSON.stringify({ model, choices: [{ message: { content: text } }] }));
      }, ms);
    });
  await new Promise((d) => s.listen(0, d));
  try {
    return {
      asked,
      result: await createCoder({
        base: `http://127.0.0.1:${s.address().port}`,
        models: Object.keys(behave),
        ...options,
      })
        .write('better bread', files)
        .catch((e) => e),
    };
  } finally {
    s.closeAllConnections();
    s.close();
  }
}
test('a slow model does not make her wait: the next one is asked too', async () => {
  const t = Date.now(),
    { asked, result } = await asking(
      { 'slow:free': [3000, 200, good], 'quick:free': [20, 200, good] },
      { patience: 100 },
    );
  assert.equal(result.by, 'quick:free');
  assert.ok(Date.now() - t < 1500);
  assert.deepEqual(asked, ['slow:free', 'quick:free']);
});
test('busy, nonsense, a script: each time the next model gets its chance, and a paid one never does', async () => {
  const { asked, result } = await asking({
    'busy:free': [5, 429, ''],
    'paid/model': [5, 200, good],
    'lost:free': [5, 200, 'I would love to help!'],
    'sly:free': [
      5,
      200,
      JSON.stringify({ edits: [{ file: 'index.html', find: 'Bread', replace: '<script>x</script>' }] }),
    ],
    'good:free': [5, 200, good],
  });
  assert.equal(result.by, 'good:free');
  assert.deepEqual(asked, ['busy:free', 'lost:free', 'sly:free', 'good:free']);
});
test('when none can, it says so, once', async () => {
  const { result } = await asking({ 'a:free': [5, 429, ''], 'b:free': [60, 500, ''] }, { patience: 10 });
  assert.match(result.message, /no model could: .*a:free.*b:free/);
});
test('two clear noes are enough: a joke does not use up the free answers of the day', async () => {
  const no = [5, 200, '{"edits":[]}'],
    { asked, result } = await asking({ 'a:free': no, 'b:free': no, 'c:free': [5, 200, good] });
  assert.match(result.message, /not about the site/);
  assert.deepEqual(asked, ['a:free', 'b:free']);
});
