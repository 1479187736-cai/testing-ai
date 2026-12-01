import assert from 'node:assert/strict';
import fs from 'node:fs';

const API = process.env.API_URL || 'http://127.0.0.1:8787';
const ADMIN = process.env.ADMIN_TOKEN || 'dev-admin';
const quiz = JSON.parse(fs.readFileSync(new URL('../site/shared/quiz.json', import.meta.url), 'utf8'));
let passed = 0;

const check = (name, fn) => {
  try { fn(); passed += 1; console.log(`PASS  ${name}`); }
  catch (err) { console.error(`FAIL  ${name}\n`, err.message); throw err; }
};

async function req(path, { method = 'GET', body, token, admin, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  if (admin) h['X-Admin-Token'] = admin;
  const res = await fetch(`${API}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data, headers: res.headers };
}

async function adminCreate(maxRuns = 1) {
  const r = await req('/api/admin/codes', {
    method: 'POST',
    admin: ADMIN,
    body: { count: 1, maxRuns, orderNo: `WORKER-TEST-${crypto.randomUUID()}` },
  });
  assert.equal(r.status, 201);
  return r.data.codes[0];
}

const byType = (qid, type) => quiz.questions.find((q) => q.id === qid).options.findIndex((o) => o.type === type);

/* 健康检查 */
{
  const r = await req('/api/health');
  check('Worker + D1 健康检查', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.runtime, 'cloudflare-worker');
  });
}

/* 管理鉴权 */
{
  const r = await req('/api/admin/codes', { method: 'POST', body: { count: 1 } });
  check('管理接口未带 token 返回 401', () => assert.equal(r.status, 401));
}

/* 兑换全流程 */
const code = await adminCreate(1);

{
  const r = await req('/api/redeem', { method: 'POST', body: { code: 'PF-0000-0000' } });
  check('无效码返回 404', () => assert.equal(r.status, 404));
}

let token;
{
  const r = await req('/api/redeem', { method: 'POST', body: { code: code.code } });
  token = r.data.token;
  check('有效码兑换返回 token 与剩余次数', () => {
    assert.equal(r.status, 200);
    assert.ok(token.length >= 32);
    assert.equal(r.data.remainingRuns, 1);
    assert.equal(r.data.result, null);
  });
}

let runId;
{
  const r = await req('/api/runs', { method: 'POST', token });
  runId = r.data.run.id;
  check('开始测试返回 active run', () => {
    assert.equal(r.status, 200);
    assert.ok(runId);
  });
}

{
  const answers = Array(16).fill(null);
  answers[0] = 0; answers[1] = 0; answers[2] = 0;
  const r = await req(`/api/runs/${runId}/progress`, { method: 'PUT', token, body: { index: 3, answers } });
  check('D1 保存进度成功', () => assert.equal(r.status, 200));
}

{
  const r = await req('/api/me', { token });
  check('续答恢复到第 4 题', () => {
    assert.equal(r.data.activeRun.index, 3);
    assert.equal(r.data.activeRun.answers[0], 0);
  });
}

let firstResult;
{
  const r = await req(`/api/runs/${runId}/complete`, {
    method: 'POST', token, body: { answers: Array(16).fill(0) },
  });
  firstResult = r.data.result;
  check('完答返回单类型与正确 E/D/G', () => {
    assert.equal(r.status, 200);
    assert.equal(firstResult.persona, 'M');
    assert.equal(firstResult.burnout, 'T');
    assert.equal(firstResult.E, 50);
    assert.equal(firstResult.D, 44);
    assert.equal(firstResult.G, 6);
    assert.equal(r.data.remainingRuns, 0);
  });
}

{
  const r = await req('/api/runs', { method: 'POST', token });
  check('次数用尽返回 409 + 已有结果', () => {
    assert.equal(r.status, 409);
    assert.equal(r.data.error, 'no_runs_left');
    assert.equal(r.data.result.serial, firstResult.serial);
  });
}

{
  const r = await req('/api/redeem', { method: 'POST', body: { code: code.code.replace(/-/g, '').toLowerCase() } });
  check('清缓存后同码恢复结果', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.result.serial, firstResult.serial);
  });
}

{
  const r = await req(`/api/runs/${runId}/complete`, {
    method: 'POST', token, body: { answers: Array(16).fill(0) },
  });
  check('重复提交同一 run 幂等', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.result.serial, firstResult.serial);
  });
}

/* 并列只出一个类型 */
{
  const c = await adminCreate(1);
  const r1 = await req('/api/redeem', { method: 'POST', body: { code: c.code } });
  const t = r1.data.token;
  const s = await req('/api/runs', { method: 'POST', token: t });
  const tie = [...Array(8)].map((_, i) => (i < 4 ? byType(`Q${i + 1}`, 'J') : byType(`Q${i + 1}`, 'M')))
    .concat([...Array(8)].map((_, i) => byType(`Q${i + 9}`, 'P')));
  const done = await req(`/api/runs/${s.data.run.id}/complete`, { method: 'POST', token: t, body: { answers: tie } });
  check('4:4 并列按最后题号只选一个', () => {
    assert.equal(done.status, 200);
    assert.equal(typeof done.data.result.persona, 'string');
    assert.equal(done.data.result.persona, 'M');
  });
}

/* maxRuns=2 */
{
  const c = await adminCreate(2);
  const r1 = await req('/api/redeem', { method: 'POST', body: { code: c.code } });
  const t = r1.data.token;
  const s1 = await req('/api/runs', { method: 'POST', token: t });
  const c1 = await req(`/api/runs/${s1.data.run.id}/complete`, { method: 'POST', token: t, body: { answers: Array(16).fill(0) } });
  const s2 = await req('/api/runs', { method: 'POST', token: t });
  const c2 = await req(`/api/runs/${s2.data.run.id}/complete`, { method: 'POST', token: t, body: { answers: Array(16).fill(1) } });
  const s3 = await req('/api/runs', { method: 'POST', token: t });
  check('maxRuns=2 可测两次，第三次 409', () => {
    assert.equal(c1.status, 200);
    assert.equal(s2.status, 200);
    assert.equal(c2.status, 200);
    assert.equal(s3.status, 409);
  });
}

/* 停用 */
{
  const r = await req(`/api/admin/codes/${code.id}/disable`, { method: 'POST', admin: ADMIN });
  assert.equal(r.status, 200);
  const redeem = await req('/api/redeem', { method: 'POST', body: { code: code.code } });
  check('停用后的码不能兑换', () => assert.equal(redeem.status, 403));
}

/* 参数校验 */
{
  const r = await req(`/api/runs/${runId}/complete`, {
    method: 'POST', token, body: { answers: Array(15).fill(0) },
  });
  check('答案数量不足返回 400', () => assert.equal(r.status, 400));
}

/* CORS */
{
  const ok = await fetch(`${API}/api/redeem`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://127.0.0.1:5173', 'Access-Control-Request-Method': 'POST' },
  });
  check('Pages 本地源 CORS 预检通过', () => {
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');
  });
  const bad = await fetch(`${API}/api/redeem`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
  });
  check('未授权源不返回 CORS 头', () => assert.equal(bad.headers.get('access-control-allow-origin'), null));
}

/* 限流（用独立 IP，避免影响其他用例）
 * 只对本地 wrangler dev 有意义：线上 Cloudflare 会拒绝客户端伪造的
 * CF-Connecting-IP（403 error 1000），线上每跑一轮还会真实消耗配额。 */
if (/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) {
  let last = 0;
  for (let i = 0; i < 12; i++) {
    const r = await req('/api/redeem', {
      method: 'POST',
      body: { code: 'PF-0000-0000' },
      headers: { 'CF-Connecting-IP': '203.0.113.9' },
    });
    last = r.status;
  }
  check('同 IP 连续兑换触发 429', () => assert.equal(last, 429));
} else {
  console.log('SKIP  同 IP 连续兑换触发 429（线上无法伪造 CF-Connecting-IP；且会消耗真实限流配额）');
}

console.log(`\n${passed} checks passed`);
