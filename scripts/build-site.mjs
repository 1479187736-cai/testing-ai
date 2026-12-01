import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'dist');
const source = path.join(root, 'site');
const config = vm.runInNewContext(fs.readFileSync(path.join(source, 'js/config.js'), 'utf8') + ';window.PF_CONFIG', { window: {}, location: { hostname: 'production' } });
if (config.salesEnabled && (!config.merchantName || !config.supportText || !/^https:\/\//.test(config.purchaseUrl))) throw new Error('开售前必须配置经营者、售后和商品地址');
// Only rebuild this repository's fixed dist directory; reject links before removing it.
if (path.dirname(output) !== root || path.basename(output) !== 'dist') throw new Error('Unsafe build directory');
if (fs.existsSync(output)) {
  if (fs.lstatSync(output).isSymbolicLink()) throw new Error('dist must not be a symbolic link');
  fs.rmSync(output, { recursive: true });
}
fs.mkdirSync(output, { recursive: true });
const files = ['index.html','info.html','_headers','css/style.css','js/app.js','js/data.js','js/config.js','js/info.js','shared/quiz.json','assets/david.jpg','assets/favicon.svg'];
for (const file of files) {
  const dest = path.join(output, file); fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(source, file), dest);
}
// The editable source keeps all stories; the public bundle only needs the sample.
// Completed runs receive their own immutable presentation from the authenticated API.
const content = vm.runInNewContext(fs.readFileSync(path.join(source, 'js/data.js'), 'utf8') +
  ';({COPY_VERSION, CONFIG, PERSONAS, BURNOUTS, RESULTS, BANDS, DIRECTIONS})');
content.RESULTS = { 'F-T': content.RESULTS['F-T'] };
fs.writeFileSync(path.join(output, 'js/data.js'), '// Public sample and display labels. Full results arrive with the completed run.\n' +
  Object.entries(content).map(([key, value]) => 'const ' + key + ' = ' + JSON.stringify(value) + ';').join('\n') + '\n');
console.log(`Published allowlist: ${files.length} files in dist/`);
