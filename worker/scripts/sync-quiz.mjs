import fs from 'node:fs';
import vm from 'node:vm';
fs.copyFileSync(new URL('../../site/shared/quiz.json', import.meta.url), new URL('../src/quiz.json', import.meta.url));
const source = fs.readFileSync(new URL('../../site/js/data.js', import.meta.url), 'utf8');
const content = vm.runInNewContext(source + ';JSON.stringify({version: COPY_VERSION, PERSONAS, BURNOUTS, RESULTS})');
fs.writeFileSync(new URL('../src/content.json', import.meta.url), content + '\n');
console.log('Quiz and result copy synced to worker/src');
