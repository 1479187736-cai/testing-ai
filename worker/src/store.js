const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const encoder = new TextEncoder();

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(text)));
  return toHex(digest);
}

export function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function hashCode(raw, pepper) {
  return sha256Hex(`${pepper}:${normalizeCode(raw)}`);
}

export function newToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

function randomChars(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  let out = '';
  for (let i = 0; i < n; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function generateCode() {
  const body = randomChars(8);
  return `PF-${body.slice(0, 4)}-${body.slice(4, 8)}`;
}

export async function findCodeByPlaintext(db, raw, pepper) {
  const hash = await hashCode(raw, pepper);
  return db.prepare('SELECT * FROM codes WHERE code_hash = ?').bind(hash).first();
}

export async function issueToken(db, codeId) {
  const token = newToken();
  const hash = await sha256Hex(token);
  const now = Date.now();
  await db.prepare('INSERT INTO tokens (token_hash, code_id, created_at, last_seen) VALUES (?, ?, ?, ?)')
    .bind(hash, codeId, now, now).run();
  return token;
}

export async function findByToken(db, token) {
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await db.prepare(`
    SELECT c.*, t.token_hash AS token_hash
    FROM tokens t JOIN codes c ON c.id = t.code_id
    WHERE t.token_hash = ?
  `).bind(hash).first();
  if (row) {
    await db.prepare('UPDATE tokens SET last_seen = ? WHERE token_hash = ?').bind(Date.now(), hash).run();
    delete row.token_hash;
  }
  return row || null;
}

export async function completedCount(db, codeId) {
  const row = await db.prepare("SELECT COUNT(*) AS c FROM runs WHERE code_id = ? AND status = 'completed'")
    .bind(codeId).first();
  return row ? row.c : 0;
}

export async function latestResult(db, codeId) {
  const row = await db.prepare(`
    SELECT result FROM runs
    WHERE code_id = ? AND status = 'completed'
    ORDER BY completed_at DESC LIMIT 1
  `).bind(codeId).first();
  return row && row.result ? JSON.parse(row.result) : null;
}

export async function buildMe(db, code) {
  const used = await completedCount(db, code.id);
  const active = await db.prepare(`
    SELECT id, question_index, answers, started_at FROM runs
    WHERE code_id = ? AND status = 'active'
    ORDER BY started_at DESC LIMIT 1
  `).bind(code.id).first();
  const result = await latestResult(db, code.id);

  return {
    code: { hint: code.code_hint, status: code.status, maxRuns: code.max_runs },
    runsUsed: used,
    remainingRuns: Math.max(0, code.max_runs - used),
    activeRun: active ? {
      id: active.id,
      index: active.question_index,
      answers: JSON.parse(active.answers),
      startedAt: active.started_at,
    } : null,
    result,
  };
}

export async function startRun(db, code) {
  const active = await db.prepare(`
    SELECT id, question_index, answers FROM runs
    WHERE code_id = ? AND status = 'active'
    ORDER BY started_at DESC LIMIT 1
  `).bind(code.id).first();
  if (active) {
    return { run: { id: active.id, index: active.question_index, answers: JSON.parse(active.answers) } };
  }

  const used = await completedCount(db, code.id);
  if (used >= code.max_runs) {
    return { error: 'no_runs_left', result: await latestResult(db, code.id) };
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  try {
    await db.prepare(`
      INSERT INTO runs (id, code_id, status, question_index, answers, started_at)
      VALUES (?, ?, 'active', 0, '[]', ?)
    `).bind(id, code.id, now).run();
  } catch (err) {
    const again = await db.prepare(`
      SELECT id, question_index, answers FROM runs
      WHERE code_id = ? AND status = 'active'
      ORDER BY started_at DESC LIMIT 1
    `).bind(code.id).first();
    if (again) {
      return { run: { id: again.id, index: again.question_index, answers: JSON.parse(again.answers) } };
    }
    throw err;
  }

  return { run: { id, index: 0, answers: [] } };
}

export async function updateProgress(db, code, runId, index, answers) {
  const res = await db.prepare(`
    UPDATE runs SET question_index = ?, answers = ?
    WHERE id = ? AND code_id = ? AND status = 'active'
  `).bind(index, JSON.stringify(answers), runId, code.id).run();
  return res.meta.changes > 0;
}

export async function completeRun(db, code, runId, answers, compute) {
  const run = await db.prepare('SELECT id, status, result FROM runs WHERE id = ? AND code_id = ?')
    .bind(runId, code.id).first();
  if (!run) return { error: 'not_found' };
  if (run.status === 'completed') return { result: JSON.parse(run.result) };
  if (code.status !== 'active') return { error: 'disabled' };

  const result = compute(answers);
  const now = Date.now();

  const res = await db.prepare(`
    UPDATE runs
    SET status = 'completed', question_index = 16, answers = ?, result = ?, version = ?, completed_at = ?
    WHERE id = ? AND status = 'active'
      AND (SELECT COUNT(*) FROM runs WHERE code_id = ? AND status = 'completed') < ?
  `).bind(
    JSON.stringify(answers), JSON.stringify(result), result.version, now,
    runId, code.id, code.max_runs,
  ).run();

  if (!res.meta.changes) {
    const fresh = await db.prepare('SELECT status, result FROM runs WHERE id = ?').bind(runId).first();
    if (fresh && fresh.status === 'completed') return { result: JSON.parse(fresh.result) };
    return { error: 'no_runs_left', result: await latestResult(db, code.id) };
  }

  return { result };
}

export async function createCode(db, { orderNo = null, maxRuns = 1, note = null } = {}, pepper) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateCode();
    const hash = await hashCode(code, pepper);
    const exists = await db.prepare('SELECT 1 AS x FROM codes WHERE code_hash = ?').bind(hash).first();
    if (exists) continue;

    const id = crypto.randomUUID();
    const normalized = normalizeCode(code);
    try {
      await db.prepare(`
        INSERT INTO codes (id, code_hash, code_hint, order_no, status, max_runs, created_at, note)
        VALUES (?, ?, ?, ?, 'active', ?, ?, ?)
      `).bind(id, hash, normalized.slice(-4), orderNo, maxRuns, Date.now(), note).run();
      return { id, code, codeHint: normalized.slice(-4), maxRuns, orderNo };
    } catch {
      /* unique collision, retry */
    }
  }
  throw new Error('could not allocate a unique code');
}

export async function disableCode(db, id) {
  const res = await db.prepare("UPDATE codes SET status = 'disabled' WHERE id = ?").bind(id).run();
  return res.meta.changes > 0;
}

export async function listCodes(db, limit = 50) {
  const { results } = await db.prepare(`
    SELECT c.id, c.code_hint, c.order_no, c.status, c.max_runs, c.created_at, c.note,
      (SELECT COUNT(*) FROM runs r WHERE r.code_id = c.id AND r.status = 'completed') AS completed
    FROM codes c ORDER BY c.created_at DESC LIMIT ?
  `).bind(limit).all();
  return results;
}

/* 简单的 D1 限流：同 key 在窗口内自增，超过 max 拒绝 */
export async function rateLimit(db, key, max, windowMs) {
  const now = Date.now();
  const cutoff = now - windowMs;
  await db.prepare(`
    INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET
      count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END,
      window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END
  `).bind(key, now, cutoff, cutoff, now).run();

  const row = await db.prepare('SELECT count FROM rate_limits WHERE key = ?').bind(key).first();
  return !row || row.count <= max;
}
