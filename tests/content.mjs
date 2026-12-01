import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const quiz = JSON.parse(read('site/shared/quiz.json'));
const old = JSON.parse(read('worker/legacy/quiz-v2.0.json'));
const c = vm.runInNewContext(read('site/js/data.js') + ';({COPY_VERSION,RESULTS,BANDS,PERSONAS,BURNOUTS,DIRECTIONS})');
assert.equal(quiz.questions.length, 16);
let n = 0;
for (const [i,q] of quiz.questions.entries()) {
  assert.equal(q.id, 'Q' + (i + 1));
  assert.equal(q.group, i < 8 ? 'persona' : 'burnout');
  assert.equal(q.options.length, 4);
  assert.equal(new Set(q.options.map(o => o.type)).size, 4);
  assert.notEqual(q.title, old.questions[i].title);
  for (const [j,o] of q.options.entries()) {
    assert.ok(o.text.length >= 10 && o.text.length < 60);
    assert.equal(o.type, old.questions[i].options[j].type);
    assert.equal(o.intensity, old.questions[i].options[j].intensity);
    n++;
  }
}
assert.equal(Object.keys(c.RESULTS).length, 16);
for (const p of Object.keys(c.PERSONAS)) for (const b of Object.keys(c.BURNOUTS)) {
  const r = c.RESULTS[p+'-'+b];
  for (const key of ['scene','screenshot','connection','explanation','advice']) assert.ok(r[key]);
  assert.ok(r.scene.includes(r.screenshot), p+'-'+b+' 截图句须逐字来自故事');
  assert.ok(r.screenshot.length <= 25);
  assert.ok(r.scene.length >= 80 && r.scene.length <= 250);
  assert.ok(!/你就是|你一定|准确率|诊断为/.test(r.explanation));
}
assert.match(c.BANDS[0].text, /都高.*都低/);
assert.match(c.DIRECTIONS.balanced.sub, /不等于/);
assert.equal(quiz.version, 'v2.1');
assert.equal(c.COPY_VERSION, 'v5.0');
assert.equal(old.version, 'v2.0');
assert.ok(!fs.existsSync(new URL('../dist/review.html', import.meta.url)));
assert.ok(!fs.existsSync(new URL('../dist/js/copy-candidate.js', import.meta.url)));
const published = vm.runInNewContext(read('dist/js/data.js') + ';RESULTS');
assert.deepEqual(Object.keys(published), ['F-T']);
console.log('PASS 64 option mappings, 16 result stories, score boundaries, legacy versions and release exclusions');
