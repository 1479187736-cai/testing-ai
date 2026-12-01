// Dev screenshot helper: node tools/shot.mjs <url> <out.png> [w=390] [h=844] [dsf=2] [full=0]
import fs from 'node:fs';

const [, , url, out, w = '390', h = '844', dsf = '2', full = '0'] = process.argv;
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const target = list.find((t) => t.type === 'page');
if (!target) throw new Error('no page target');

const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const i = ++id;
  pending.set(i, resolve);
  ws.send(JSON.stringify({ id: i, method, params }));
});

await new Promise((r) => { ws.onopen = r; });
await send('Page.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', {
  width: +w, height: +h, deviceScaleFactor: +dsf, mobile: true,
  screenWidth: +w, screenHeight: +h,
});
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 2600));

if (full === '1') {
  const m = await send('Page.getLayoutMetrics');
  const height = Math.ceil(m.result.cssContentSize.height);
  await send('Emulation.setDeviceMetricsOverride', {
    width: +w, height, deviceScaleFactor: +dsf, mobile: true,
    screenWidth: +w, screenHeight: height,
  });
  await new Promise((r) => setTimeout(r, 400));
}

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
ws.close();
console.log('saved', out);
process.exit(0);

