import { computeResult } from './scoring.js';
import {
  buildMe, cleanup, eraseCode, completeRun, createCode, disableCode, findByToken, findCodeByPlaintext,
  issueToken, listCodes, normalizeCode, rateLimit, startRun, updateProgress,
} from './store.js';

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...cors,
    },
  });
}

function fail(status, error, cors, extra = {}) {
  return json({ error, ...extra }, status, cors);
}

function bearer(request) {
  const header = request.headers.get('Authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function clientIp(request) {
  return request.headers.get('CF-Connecting-IP')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'unknown';
}

function safeEqual(a, b) {
  const left = String(a);
  const right = String(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function validAnswers(answers) {
  return Array.isArray(answers) && answers.length === 16
    && answers.every((a) => a === null || (Number.isInteger(a) && a >= 0 && a <= 3));
}

async function readJson(request) {
  const text = await request.text();
  if (!text) return {};
  if (text.length > 64 * 1024) {
    const err = new Error('payload too large');
    err.code = 'payload_too_large';
    throw err;
  }
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid object');
    return value;
  } catch {
    const err = new Error('invalid json');
    err.code = 'invalid_json';
    throw err;
  }
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(cleanup(env.DB)); },
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (!url.pathname.startsWith('/api/')) {
      return fail(404, 'not_found', cors);
    }

    try {
      if (url.pathname === '/api/health' && request.method === 'GET') {
        await env.DB.prepare('SELECT 1 AS ok FROM codes LIMIT 1').first();
        return json({ ok: true, database: true, runtime: 'cloudflare-worker', time: Date.now() }, 200, cors);
      }

      /* ---------- 兑换 ---------- */
      if (url.pathname === '/api/redeem' && request.method === 'POST') {
        const ip = clientIp(request);
        if (!await rateLimit(env.DB, `redeem:${ip}`, 10, 5 * 60 * 1000)) {
          return fail(429, 'rate_limited', cors);
        }
        const body = await readJson(request);
        const normalized = normalizeCode(body.code);
        if (normalized.length < 6) return fail(400, 'invalid_code_format', cors);

        const code = await findCodeByPlaintext(env.DB, normalized, env.CODE_PEPPER);
        if (!code) return fail(404, 'invalid_code', cors);
        if (code.status !== 'active') return fail(403, 'code_disabled', cors);

        const token = await issueToken(env.DB, code.id);
        return json({ token, ...await buildMe(env.DB, code) }, 200, cors);
      }

      /* ---------- 授权状态 ---------- */
      if (url.pathname === '/api/me' && request.method === 'GET') {
        const code = await findByToken(env.DB, bearer(request));
        if (!code) return fail(401, 'unauthorized', cors);
        return json(await buildMe(env.DB, code), 200, cors);
      }

      /* ---------- 开始 / 继续 ---------- */
      if (url.pathname === '/api/runs' && request.method === 'POST') {
        const code = await findByToken(env.DB, bearer(request));
        if (!code) return fail(401, 'unauthorized', cors);
        if (code.status !== 'active') return fail(403, 'code_disabled', cors);

        const out = await startRun(env.DB, code);
        const me = await buildMe(env.DB, code);
        if (out.error) return json({ error: out.error, result: out.result, ...me }, 409, cors);
        return json({ run: out.run, ...me }, 200, cors);
      }

      const progress = url.pathname.match(/^\/api\/runs\/([^/]+)\/progress$/);
      if (progress && request.method === 'PUT') {
        const code = await findByToken(env.DB, bearer(request));
        if (!code) return fail(401, 'unauthorized', cors);
        const body = await readJson(request);
        const index = body.index;
        if (!Number.isInteger(index) || index < 0 || index > 15) return fail(400, 'invalid_index', cors);
        if (!validAnswers(body.answers)) return fail(400, 'invalid_answers', cors);

        if (body.revision != null && (!Number.isInteger(body.revision) || body.revision < 0)) return fail(400, 'invalid_revision', cors);
        const out = await updateProgress(env.DB, code, progress[1], index, body.answers, body.revision);
        if (out.error === 'disabled') return fail(403, 'code_disabled', cors);
        if (out.error === 'progress_conflict') return fail(409, out.error, cors, await buildMe(env.DB, code));
        if (out.error === 'not_found') return fail(404, 'run_not_found', cors);
        if (out.error) return fail(409, out.error, cors, { ...await buildMe(env.DB, code) });
        return json({ ok: true, revision: out.revision }, 200, cors);
      }

      const complete = url.pathname.match(/^\/api\/runs\/([^/]+)\/complete$/);
      if (complete && request.method === 'POST') {
        const code = await findByToken(env.DB, bearer(request));
        if (!code) return fail(401, 'unauthorized', cors);
        const body = await readJson(request);
        if (!validAnswers(body.answers) || body.answers.some((a) => a === null)) {
          return fail(400, 'invalid_answers', cors);
        }

        let out;
        try {
          if (body.revision != null && (!Number.isInteger(body.revision) || body.revision < 0)) return fail(400, 'invalid_revision', cors);
          out = await completeRun(env.DB, code, complete[1], body.answers, computeResult, body.revision);
        } catch (err) {
          if (err.code === 'invalid_answers') return fail(400, 'invalid_answers', cors);
          throw err;
        }

        const me = await buildMe(env.DB, code);
        if (out.error === 'progress_conflict') return fail(409, out.error, cors, me);
        if (out.error === 'not_found') return fail(404, 'run_not_found', cors);
        if (out.error === 'disabled') return fail(403, 'code_disabled', cors);
        if (out.error === 'no_runs_left') {
          return json({ error: out.error, result: out.result, ...me }, 409, cors);
        }
        return json({ ...me, result: out.result }, 200, cors);
      }

      /* ---------- 管理 ---------- */
      if (url.pathname.startsWith('/api/admin/')) {
        if (!env.ADMIN_TOKEN) return fail(404, 'not_found', cors);
        if (!safeEqual(request.headers.get('X-Admin-Token') || '', env.ADMIN_TOKEN)) {
          return fail(401, 'unauthorized', cors);
        }
        if (!await rateLimit(env.DB, `admin:${clientIp(request)}`, 60, 60 * 1000)) {
          return fail(429, 'rate_limited', cors);
        }

        if (url.pathname === '/api/admin/codes' && request.method === 'POST') {
          const body = await readJson(request);
          const count = body.count === undefined ? 1 : body.count;
          const maxRuns = body.maxRuns === undefined ? 1 : body.maxRuns;
          if (!Number.isInteger(count) || count < 1 || count > 50 || !Number.isInteger(maxRuns) || maxRuns < 1 || maxRuns > 10) return fail(400, 'invalid_quantity', cors);
          if (body.orderNo != null && (typeof body.orderNo !== 'string' || !body.orderNo.trim() || body.orderNo.length > 80)) return fail(400, 'invalid_order', cors);
          if (body.orderNo && count !== 1) return fail(400, 'one_code_per_order', cors);
          const codes = [];
          for (let i = 0; i < count; i++) {
            codes.push(await createCode(env.DB, {
              orderNo: body.orderNo ? body.orderNo.trim() : null,
              maxRuns,
              note: body.note ? String(body.note).slice(0, 200) : null,
            }, env.CODE_PEPPER));
          }
          return json({ codes }, 201, cors);
        }

        if (url.pathname === '/api/admin/codes' && request.method === 'GET') {
          const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit')) || 50));
          return json({ codes: await listCodes(env.DB, limit, url.searchParams.get('orderNo') || null) }, 200, cors);
        }

        const erase = url.pathname.match(/^\/api\/admin\/codes\/([^/]+)\/erase$/);
        if (erase && request.method === 'POST') {
          const body = await readJson(request);
          if (body.confirmId !== erase[1]) return fail(400, 'confirmation_required', cors);
          await eraseCode(env.DB, erase[1]);
          return json({ ok: true }, 200, cors);
        }
        if (url.pathname === '/api/admin/stats' && request.method === 'GET') {
          const counts = await env.DB.prepare(`SELECT COUNT(*) AS started,
            COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completed FROM runs`).first();
          return json({ ...counts, note: '累计开测和完答；不代表曝光、购买或分享人数' }, 200, cors);
        }
        const disable = url.pathname.match(/^\/api\/admin\/codes\/([^/]+)\/disable$/);
        if (disable && request.method === 'POST') {
          const ok = await disableCode(env.DB, disable[1]);
          if (!ok) return fail(404, 'not_found', cors);
          return json({ ok: true }, 200, cors);
        }

        return fail(404, 'not_found', cors);
      }

      return fail(404, 'not_found', cors);
    } catch (err) {
      if (err.code === 'order_conflict') return fail(409, 'order_conflict', cors);
      if (err.code === 'invalid_json' || err.code === 'payload_too_large') {
        return fail(400, err.code, cors);
      }
      console.error('[worker]', request.method, url.pathname, err);
      return fail(500, 'server_error', cors);
    }
  },
};
