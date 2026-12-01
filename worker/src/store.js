import currentQuiz from './quiz.json';
import currentContent from './content.json';
import legacyQuiz from '../legacy/quiz-v2.0.json';
import legacyContent from '../legacy/content-v4.json';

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
    WHERE t.token_hash = ? AND t.last_seen > ?
  `).bind(hash, Date.now() - 30 * 86400000).first();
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
  return row && row.result ? hydrateLegacy(JSON.parse(row.result)) : null;
}

function hydrateLegacy(result) {
  if (!result.presentation) {
    result.presentation = {
      version: legacyContent.version,
      persona: legacyContent.PERSONAS[result.persona],
      burnout: legacyContent.BURNOUTS[result.burnout],
      copy: legacyContent.RESULTS[`${result.persona}-${result.burnout}`],
    };
  }
  return result;
}

function publicRun(row) {
  const snapshot = row.snapshot ? JSON.parse(row.snapshot) : { quiz: legacyQuiz, content: legacyContent };
  return { id: row.id, index: row.question_index, answers: JSON.parse(row.answers),
    revision: row.revision || 0, version: snapshot.quiz.version, questions: snapshot.quiz.questions,
    startedAt: row.started_at };
}

export async function buildMe(db, code) {
  const used = await completedCount(db, code.id);
  const active = await db.prepare(`
    SELECT * FROM runs
    WHERE code_id = ? AND status = 'active'
    ORDER BY started_at DESC LIMIT 1
  `).bind(code.id).first();
  const result = await latestResult(db, code.id);

  return {
    code: { hint: code.code_hint, status: code.status, maxRuns: code.max_runs },
    runsUsed: used,
    remainingRuns: Math.max(0, code.max_runs - used),
    activeRun: active ? publicRun(active) : null,
    result,
  };
}

export async function startRun(db, code) {
  const active = await db.prepare(`
    SELECT * FROM runs
    WHERE code_id = ? AND status = 'active'
    ORDER BY started_at DESC LIMIT 1
  `).bind(code.id).first();
  if (active) {
    return { run: publicRun(active) };
  }

  const used = await completedCount(db, code.id);
  if (used >= code.max_runs) {
    return { error: 'no_runs_left', result: await latestResult(db, code.id) };
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  try {
    await db.prepare(`
      INSERT INTO runs (id, code_id, status, question_index, answers, started_at, version, snapshot)
      VALUES (?, ?, 'active', 0, '[]', ?, ?, ?)
    `).bind(id, code.id, now, currentQuiz.version, JSON.stringify({ quiz: currentQuiz, content: currentContent })).run();
  } catch (err) {
    const again = await db.prepare(`
      SELECT * FROM runs
      WHERE code_id = ? AND status = 'active'
      ORDER BY started_at DESC LIMIT 1
    `).bind(code.id).first();
    if (again) {
      return { run: publicRun(again) };
    }
    throw err;
  }

  return { run: publicRun({ id, question_index: 0, answers: '[]', started_at: now,
    revision: 0, snapshot: JSON.stringify({ quiz: currentQuiz, content: currentContent }) }) };
}

export async function updateProgress(db, code, runId, index, answers, revision) {
  if (code.status !== 'active') return { error: 'disabled' };
  const current = await db.prepare("SELECT status, revision FROM runs WHERE id = ? AND code_id = ?")
    .bind(runId, code.id).first();
  if (!current || current.status !== 'active') return { error: 'not_found' };
  // Older clients omit revision; current clients use compare-and-swap to detect other devices.
  const expected = revision == null ? current.revision : revision;
  const res = await db.prepare(`
    UPDATE runs SET question_index = ?, answers = ?, revision = revision + 1
    WHERE id = ? AND code_id = ? AND status = 'active' AND revision = ?
  `).bind(index, JSON.stringify(answers), runId, code.id, expected).run();
  if (!res.meta.changes) return { error: 'progress_conflict' };
  return { revision: expected + 1 };
}

export async function completeRun(db, code, runId, answers, compute, revision) {
  const run = await db.prepare('SELECT * FROM runs WHERE id = ? AND code_id = ?')
    .bind(runId, code.id).first();
  if (!run) return { error: 'not_found' };
  if (run.status === 'completed') return { result: hydrateLegacy(JSON.parse(run.result)) };
  if (code.status !== 'active') return { error: 'disabled' };
  if (revision != null && revision !== run.revision) return { error: 'progress_conflict' };

  const snapshot = run.snapshot ? JSON.parse(run.snapshot) : { quiz: legacyQuiz, content: legacyContent };
  const result = compute(answers, snapshot.quiz);
  result.id = runId;
  result.presentation = {
    version: snapshot.content.version,
    persona: snapshot.content.PERSONAS[result.persona],
    burnout: snapshot.content.BURNOUTS[result.burnout],
    copy: snapshot.content.RESULTS[`${result.persona}-${result.burnout}`],
  };
  result.evidence = snapshot.quiz.questions.map((q, i) => ({ question: q.title,
    answer: q.options[answers[i]].text, type: q.options[answers[i]].type, group: q.group }));
  const now = Date.now();

  const res = await db.prepare(`
    UPDATE runs
    SET status = 'completed', question_index = 16, answers = ?, result = ?, version = ?, completed_at = ?
    WHERE id = ? AND status = 'active' AND revision = ?
      AND (SELECT COUNT(*) FROM runs WHERE code_id = ? AND status = 'completed') < ?
  `).bind(
    JSON.stringify(answers), JSON.stringify(result), result.version, now,
    runId, run.revision, code.id, code.max_runs,
  ).run();

  if (!res.meta.changes) {
    const fresh = await db.prepare('SELECT status, result, revision FROM runs WHERE id = ?').bind(runId).first();
    if (fresh && fresh.status === 'completed') return { result: hydrateLegacy(JSON.parse(fresh.result)) };
    if (fresh && fresh.revision !== run.revision) return { error: 'progress_conflict' };
    return { error: 'no_runs_left', result: await latestResult(db, code.id) };
  }

  return { result };
}

export async function createCode(db, { orderNo = null, maxRuns = 1, note = null } = {}, pepper) {
  let orderKey = null;
  let orderedCode = null;
  if (orderNo) {
    orderKey = await sha256Hex(`order:${orderNo}`);
    const key = await crypto.subtle.importKey('raw', encoder.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`delivery:v1:${orderNo}`)));
    const body = Array.from(bytes.slice(0, 16), (b) => ALPHABET[b % ALPHABET.length]).join('');
    orderedCode = 'PF-' + body.match(/.{4}/g).join('-');
  }
  const replay = async () => {
    const row = await db.prepare('SELECT * FROM codes WHERE order_no = ? ORDER BY created_at LIMIT 1').bind(orderNo).first();
    if (!row) return null;
    if (row.order_key !== orderKey || row.code_hash !== await hashCode(orderedCode, pepper) || row.max_runs !== maxRuns || row.status !== 'active') {
      const err = new Error('order_conflict'); err.code = 'order_conflict'; throw err;
    }
    return { id: row.id, code: orderedCode, codeHint: row.code_hint, maxRuns: row.max_runs, orderNo, replayed: true };
  };
  if (orderNo) { const existing = await replay(); if (existing) return existing; }
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = orderedCode || generateCode();
    const hash = await hashCode(code, pepper);
    const id = crypto.randomUUID();
    const hint = normalizeCode(code).slice(-4);
    try {
      await db.prepare(`
        INSERT INTO codes (id, code_hash, code_hint, order_no, status, max_runs, created_at, note, order_key)
        VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)
      `).bind(id, hash, hint, orderNo, maxRuns, Date.now(), note, orderKey).run();
      return { id, code, codeHint: hint, maxRuns, orderNo, replayed: false };
    } catch (err) {
      if (orderNo) { const existing = await replay(); if (existing) return existing; throw err; }
      const collision = await db.prepare('SELECT 1 AS x FROM codes WHERE code_hash = ?').bind(hash).first();
      if (!collision) throw err;
    }
  }
  throw new Error('could not allocate a unique code');
}

export async function eraseCode(db, id) {
  await db.batch([
    db.prepare('DELETE FROM tokens WHERE code_id = ?').bind(id),
    db.prepare('DELETE FROM runs WHERE code_id = ?').bind(id),
    db.prepare('DELETE FROM codes WHERE id = ?').bind(id),
  ]);
}

export async function cleanup(db) {
  const now = Date.now();
  await db.batch([
    db.prepare('DELETE FROM tokens WHERE last_seen <= ?').bind(now - 30 * 86400000),
    db.prepare('DELETE FROM rate_limits WHERE window_start <= ?').bind(now - 86400000),
  ]);
}

export async function disableCode(db, id) {
  const res = await db.prepare("UPDATE codes SET status = 'disabled' WHERE id = ?").bind(id).run();
  return res.meta.changes > 0;
}

export async function listCodes(db, limit = 50, orderNo = null) {
  const { results } = await db.prepare(`
    SELECT c.id, c.code_hint, c.order_no, c.status, c.max_runs, c.created_at, c.note,
      (SELECT COUNT(*) FROM runs r WHERE r.code_id = c.id AND r.status = 'completed') AS completed
    FROM codes c WHERE (? IS NULL OR c.order_no = ?) ORDER BY c.created_at DESC LIMIT ?
  `).bind(orderNo, orderNo, limit).all();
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
