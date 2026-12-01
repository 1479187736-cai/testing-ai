// End-to-end with the real API: node tools/flow2.mjs
import fs from 'node:fs';

const SITE = process.env.SITE_URL || 'http://127.0.0.1:5173';
const API = process.env.API_URL || 'http://127.0.0.1:8787';
const ADMIN = process.env.ADMIN_TOKEN || 'dev-admin';

const created = await (await fetch(`${API}/api/admin/codes`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Admin-Token': ADMIN },
  body: JSON.stringify({ count: 1, maxRuns: 1, orderNo: 'E2E' }),
})).json();
const code = created.codes[0].code;
console.log('code:', code);

const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const target = list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const i = ++id;
  pending.set(i, resolve);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.result?.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails));
  return res.result?.result?.value;
};
const shot = async (name) => {
  const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(`screenshots/${name}.png`, Buffer.from(res.result.data, 'base64'));
};

await new Promise((r) => { ws.onopen = r; });
await send('Page.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844,
});
await send('Page.navigate', { url: `${SITE}/` });
await sleep(900);
await evaluate('localStorage.clear()');
await send('Page.reload');
await sleep(900);

await evaluate(`document.getElementById('startBtn').click()`);
await sleep(300);
await shot('v2-code');

await evaluate(`(() => {
  const i = document.getElementById('codeInput');
  i.value = ${JSON.stringify(code)};
  i.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('codeSubmit').click();
})()`);
await sleep(900);
console.log('screen after code:', await evaluate(`document.querySelector('.screen.active')?.id`));
console.log('count:', await evaluate(`document.getElementById('qcount').textContent`));

for (let i = 0; i < 16; i++) {
  await evaluate(`document.querySelector('.opt[data-i="1"]').click()`);
  await sleep(520);
  if (i === 7) { await sleep(2200); }
}
await sleep(1900);

const info = await evaluate(`(() => ({
  screen: document.querySelector('.screen.active')?.id,
  serial: document.getElementById('rSerial')?.textContent,
  text: document.querySelector('#resultBody')?.innerText.slice(0, 500),
  token: (localStorage.getItem('pf_token_v2') || '').slice(0, 12),
  again: !!document.getElementById('againBtn'),
  foot: document.querySelector('.resfoot')?.innerText,
  card: (() => { const img = document.getElementById('cardPreview'); return { src: (img?.src || '').slice(0, 22), w: img?.naturalWidth, h: img?.naturalHeight }; })()
}))()`);
console.log(JSON.stringify(info, null, 2));
await shot('v2-flow-result');

await send('Page.reload');
await sleep(1200);
console.log('after reload:', await evaluate(`document.querySelector('.screen.active')?.id`));

// 清缓存 + 同码恢复
await evaluate('localStorage.clear()');
await send('Page.reload');
await sleep(900);
await evaluate(`document.getElementById('startBtn').click()`);
await sleep(250);
await evaluate(`(() => {
  const i = document.getElementById('codeInput');
  i.value = ${JSON.stringify(code)};
  i.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('codeSubmit').click();
})()`);
await sleep(1200);
console.log('restore by code:', await evaluate(`(() => ({ screen: document.querySelector('.screen.active')?.id, serial: document.getElementById('rSerial')?.textContent }))()`));

await evaluate(`document.getElementById('saveBtn').click()`);
await sleep(900);
const modal = await evaluate(`(() => ({
  open: !document.getElementById('cardModal').hidden,
  w: document.getElementById('cardImg').naturalWidth,
  h: document.getElementById('cardImg').naturalHeight
}))()`);
console.log('card modal:', modal);
await shot('v2-cardmodal');

ws.close();
process.exit(0);

