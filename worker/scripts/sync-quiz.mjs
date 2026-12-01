import fs from 'node:fs';

const src = new URL('../../site/shared/quiz.json', import.meta.url);
const dst = new URL('../src/quiz.json', import.meta.url);
fs.copyFileSync(src, dst);
console.log('quiz.json synced to worker/src');
