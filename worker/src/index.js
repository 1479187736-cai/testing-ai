import { computeResult } from './scoring.js';
import {
  buildMe, completeRun, createCode, disableCode, findByToken, findCodeByPlaintext,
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
    return JSON.parse(text);
  } catch {
    const err = new Error('invalid json');
    err.code = 'invalid_json';
    throw err;
  }
}

export default {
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
        return json({ ok: true, runtime: 'cloudflare-worker', time: Date.now() }, 200, cors);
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
        const index = Number(body.index);
        if (!Number.isInteger(index) || index < 0 || index > 15) return fail(400, 'invalid_index', cors);
        if (!validAnswers(body.answers)) return fail(400, 'invalid_answers', cors);

        const ok = await updateProgress(env.DB, code, progress[1], index, body.answers);
        if (!ok) return fail(404, 'run_not_found', cors);
        return json({ ok: true }, 200, cors);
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
          out = await completeRun(env.DB, code, complete[1], body.answers, computeResult);
        } catch (err) {
          if (err.code === 'invalid_answers') return fail(400, 'invalid_answers', cors);
          throw err;
        }

        const me = await buildMe(env.DB, code);
        if (out.error === 'not_found') return fail(404, 'run_not_found', cors);
        if (out.error === 'disabled') return fail(403, 'code_disabled', cors);
        if (out.error === 'no_runs_left') {
          return json({ error: out.error, result: out.result, ...me }, 409, cors);
        }
        return json({ result: out.result, ...me }, 200, cors);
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
          const count = Math.max(1, Math.min(50, Number(body.count) || 1));
          const maxRuns = Math.max(1, Math.min(10, Number(body.maxRuns) || 1));
          const codes = [];
          for (let i = 0; i < count; i++) {
            codes.push(await createCode(env.DB, {
              orderNo: body.orderNo ? String(body.orderNo).slice(0, 80) : null,
              maxRuns,
              note: body.note ? String(body.note).slice(0, 200) : null,
            }, env.CODE_PEPPER));
          }
          return json({ codes }, 201, cors);
        }

        if (url.pathname === '/api/admin/codes' && request.method === 'GET') {
          const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit')) || 50));
          return json({ codes: await listCodes(env.DB, limit) }, 200, cors);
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
      if (err.code === 'invalid_json' || err.code === 'payload_too_large') {
        return fail(400, err.code, cors);
      }
      console.error('[worker]', request.method, url.pathname, err);
      return fail(500, 'server_error', cors);
    }
  },
};
