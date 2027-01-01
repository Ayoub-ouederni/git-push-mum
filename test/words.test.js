// What counts as a yes, in the languages she really speaks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { understand, wish } from '../gate/lib/words.js';
import { settle } from '../gate/lib/voice.js';

const all = (verdict, list) => list.forEach((s) => assert.equal(understand(s), verdict, s));
test('a yes is only a yes when it is the whole message', () => {
  all('yes', ['Oui.', 'OUI !', "D'accord", 'باهي', 'إيه', 'أي', 'نعم.', 'باهي وليدي', 'Behi']);
  all('unclear', [
    'oui mais non',
    'oui mais demain',
    "c'est quoi ça ?",
    'باهي أما غدوة',
    '',
    '...',
    'allo',
    'شنوة هذا',
  ]);
});
test('refusals are understood inside a sentence', () => {
  all('sleep', ['Dors.', 'Dors mon fils, il est tard', 'ارقد يا وليدي', 'برّا ارقد']);
  all('eat', ["Mange d'abord", 'كول قبل', 'برا تعشّى']);
  all('no', ['Non.', 'non non non', 'لا', 'لا لا', 'يزّي', 'pas question']);
  all('undo', ['Remets comme avant', 'رجّعها كيف ما كانت', 'Put it back']);
});
const ear = (text, sure = 0.95) => ({ text, sure });
test('two ears: one no is enough, a doubtful yes is not a yes', () => {
  assert.equal(settle([ear('باهي'), ear('Oui')]).verdict, 'yes');
  assert.equal(settle([ear('ارقد', 0.4), ear('Oui', 0.99)]).verdict, 'sleep');
  assert.equal(settle([ear(''), ear('Oui', 0.5)]).verdict, 'unclear');
  assert.equal(
    settle([ear('باهي أما موش توا نستنى غدوة'), ear('Oui', 0.9)]).verdict,
    'unclear',
    'she said a whole sentence, not just yes',
  );
  assert.equal(settle([ear('بهي', 0.3), ear('Vas-y')]).verdict, 'yes');
  assert.equal(settle([ear(''), ear('')]).verdict, 'unclear');
});
test('a wish is not an answer, and an answer is not a wish', () => {
  for (const t of [
    "C'est écrit trop petit",
    'écris plus gros',
    'It is written too small',
    'الكتيبة صغيرة برشا',
    'make it bigger',
  ])
    assert.equal(wish(t), 'bigger', t);
  for (const t of ['change la couleur du titre', 'je voudrais du rose', 'make the title pink', 'نحب اللون الاخضر'])
    assert.equal(wish(t), 'other', t);
  for (const t of ['oui mais demain', 'il est trop tard', 'peut-être', 'maybe tomorrow my son', 'je ne sais pas'])
    assert.equal(wish(t), null, t);
});
