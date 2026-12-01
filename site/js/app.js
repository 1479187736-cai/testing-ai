/* 内耗档案室 · H5
 * 授权、进度、评分、结果都以服务端为准；前端只负责展示。
 */

const API_BASE = ((window.PF_CONFIG && window.PF_CONFIG.apiBase) || '').replace(/\/$/, '');
const TOKEN_KEY = 'pf_token_v2';
const CACHE_KEY = 'pf_result_v2';
const LOCAL_PREVIEW = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

const state = {
  questions: [],
  version: '',
  token: '',
  me: null,
  result: null,
  run: null,
  answers: Array(16).fill(null),
  index: 0,
  seenPartTwo: false,
  locked: false,
  submitting: false,
  cardUrl: null,
  cardKey: '',
  cardPromise: null,
  pendingProgress: null,
  saving: null,
  progressConflict: null,
  draftSaved: false,
  authEpoch: 0,
  offline: false,
  preview: false,
  starting: false,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- storage ---------- */
function readToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
function saveToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* private mode */ }
}
function clearAuth() {
  state.authEpoch += 1;
  state.token = '';
  state.run = null;
  state.pendingProgress = null;
  state.progressConflict = null;
  state.cardUrl = null;
  state.cardKey = '';
  state.me = null;
  state.result = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(CACHE_KEY);
  } catch { /* noop */ }
}
function cacheResult(result) {
  if (!state.token) return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ token: state.token, result, at: Date.now() }));
  } catch { /* noop */ }
}
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

/* ---------- api ---------- */
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && state.token) headers.Authorization = `Bearer ${state.token}`;
  let res, data;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });
    data = await res.json();
  } catch {
    const err = new Error('network');
    err.code = 'network';
    throw err;
  } finally { clearTimeout(timeout); }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'http_error');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------- utils ---------- */
function pad(n) { return String(n).padStart(2, '0'); }
function formatDate(ts) {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function track(name, props = {}) {
  try {
    console.log('[track]', name, props);
    if (window.dataLayer) window.dataLayer.push({ event: name, ...props });
  } catch { /* noop */ }
}
function show(id) {
  $$('.screen').forEach((s) => s.classList.remove('active'));
  const el = document.getElementById(`screen-${id}`);
  if (el) el.classList.add('active');
}
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}
function normalizeAnswers(arr) {
  const out = Array(16).fill(null);
  if (Array.isArray(arr)) {
    arr.slice(0, 16).forEach((v, i) => {
      if (Number.isInteger(v) && v >= 0 && v <= 3) out[i] = v;
    });
  }
  return out;
}

/* ---------- boot ---------- */
async function loadQuiz() {
  let data;
  try {
    const response = await fetch('/shared/quiz.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('quiz unavailable');
    data = await response.json();
    try { localStorage.setItem('pf_quiz_v1', JSON.stringify(data)); } catch { /* optional cache */ }
  } catch (error) {
    try { data = JSON.parse(localStorage.getItem('pf_quiz_v1') || 'null'); } catch { /* no cache */ }
    if (!data) throw error;
  }
  state.questions = data.questions;
  state.version = data.version;
}

function draftKey(id) { return `pf_draft_v1:${id}`; }
function storeDraft() {
  if (!state.run || state.preview || state.progressConflict) return false;
  try {
    const draft = { run: state.run, questions: state.questions, version: state.version,
      answers: state.answers.slice(), index: state.index, at: Date.now() };
    localStorage.setItem(draftKey(state.run.id), JSON.stringify(draft));
    localStorage.setItem(`pf_active_v1:${state.token}`, state.run.id);
    return true;
  } catch { return false; }
}
function readDraft(id) {
  try { return JSON.parse(localStorage.getItem(draftKey(id)) || 'null'); } catch { return null; }
}
function removeDraft(id) {
  try {
    localStorage.removeItem(draftKey(id));
    localStorage.removeItem(`pf_active_v1:${state.token}`);
  } catch { /* storage disabled */ }
}
function syncStatus(message) {
  const el = $('#syncStatus');
  if (el) el.textContent = message;
  const conflict = $('#syncConflict');
  if (conflict) conflict.hidden = !state.progressConflict;
}
function applyRun(run) {
  state.run = { ...run, revision: run.revision || 0 };
  if (run.questions) state.questions = run.questions;
  if (run.version) state.version = run.version;
  state.answers = normalizeAnswers(run.answers);
  state.index = Math.max(0, Math.min(15, run.index || 0));
  state.progressConflict = null;
  const local = readDraft(run.id);
  if (local && local.version === state.version) {
    const same = JSON.stringify(normalizeAnswers(local.answers)) === JSON.stringify(state.answers);
    if (local.run.revision === state.run.revision || same) {
      state.answers = normalizeAnswers(local.answers);
      state.index = Math.max(0, Math.min(15, local.index || 0));
    } else {
      state.progressConflict = { server: run, local };
    }
  }
  state.seenPartTwo = state.index >= 8;
  syncStatus(state.progressConflict ? '另一处更新了进度，请选择要继续的答案。' : '进度已恢复');
}
function applyMe(me) {
  state.me = me;
  state.result = me.result || null;
  if (me.activeRun) applyRun(me.activeRun);
  else { state.run = null; state.progressConflict = null; }
}
function resolveProgress(useLocal) {
  const conflict = state.progressConflict;
  if (!conflict) return;
  state.progressConflict = null;
  state.run = { ...conflict.server };
  state.answers = normalizeAnswers(useLocal ? conflict.local.answers : conflict.server.answers);
  state.index = Math.max(0, Math.min(15, (useLocal ? conflict.local.index : conflict.server.index) || 0));
  state.seenPartTwo = state.index >= 8;
  saveProgress();
  renderQuestion();
}

function renderLanding() {
  const label = $('#startLabel');
  const codeLink = $('#codeLink');
  const note = $('#landingNote');
  if (!label) return;

  const remaining = state.me ? state.me.remainingRuns : null;
  if (state.me && state.me.result && remaining === 0) label.textContent = '查看我的档案';
  else if (state.run) label.textContent = `继续第 ${state.index + 1} 题`;
  else label.textContent = '开始建档';

  codeLink.textContent = state.token ? '换一个兑换码' : '已有兑换码？在这里输入';

  if (state.token && state.me) {
    note.hidden = false;
    note.textContent = remaining > 0
      ? `本码还可测 ${remaining} 次`
      : `本码已完成 ${state.me.runsUsed} 次测试`;
  } else {
    note.hidden = true;
    note.textContent = '';
  }
}

async function boot() {
  try { await loadQuiz(); }
  catch {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif">题库加载失败，请刷新页面。</div>';
    return;
  }

  bindStatic();
  renderCommerce();
  const params = new URLSearchParams(location.search);
  const preview = params.get('preview');
  if (LOCAL_PREVIEW && preview) { await runPreview(preview, params); return; }
  if (params.get('sample') === '1') { await runSample(); return; }

  state.token = readToken();

  const autoCode = params.get('c');
  if (autoCode) {
    params.delete('c');
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  }
  if (!state.token && autoCode) {
    try {
      const data = await api('/api/redeem', { method: 'POST', body: { code: autoCode }, auth: false });
      state.token = data.token;
      saveToken(state.token);
      applyMe(data);
      if (data.result && !data.activeRun) { renderResult(data.result); return; }
      await newRun();
      return;
    } catch { /* use the visible redemption form after a failed link */ }
  }

  if (state.token) {
    try {
      const me = await api('/api/me');
      applyMe(me);
      if (me.result && !me.activeRun) { renderResult(me.result); return; }
    } catch (err) {
      if (err.status === 401) {
        clearAuth();
      } else {
        let local = null;
        try { local = readDraft(localStorage.getItem(`pf_active_v1:${state.token}`)); } catch { /* noop */ }
        if (local) {
          state.questions = local.questions;
          state.version = local.version;
          applyRun({ ...local.run, answers: local.answers, index: local.index });
          state.draftSaved = true;
          show('quiz'); renderQuestion();
          syncStatus('暂时离线，已恢复本机答案；联网后可提交。');
          return;
        }
        const cached = readCache();
        if (cached && cached.token === state.token && cached.result?.presentation) {
          renderResult(cached.result, { offline: true });
          return;
        }
      }
    }
  }

  renderLanding();
  show('landing');
  track('landing_view');
}

/* ---------- start / new run ---------- */
async function start() {
  if (!state.token) { openCode(); return; }
  if (state.me && state.me.result && state.me.remainingRuns === 0) {
    renderResult(state.me.result);
    return;
  }
  if (state.run) {
    show('quiz');
    renderQuestion();
    return;
  }
  await newRun();
}

async function newRun() {
  if (state.starting && state.starting.epoch === state.authEpoch) return;
  const request = { epoch: state.authEpoch };
  state.starting = request;
  const label = $('#startLabel');
  const btn = $('#startBtn');
  if (label) label.textContent = '正在进入…';
  if (btn) btn.disabled = true;
  try {
    const data = await api('/api/runs', { method: 'POST' });
    if (request.epoch !== state.authEpoch) return;
    applyMe(data);
    if (!data.run && data.result) {
      renderResult(data.result);
      return;
    }
    if (state.run?.id !== data.run.id) applyRun(data.run);
    track('quiz_start');
    show('quiz');
    renderQuestion();
  } catch (err) {
    if (request.epoch !== state.authEpoch) return;
    if (err.status === 401) {
      clearAuth();
      renderLanding();
      openCode();
    } else if (err.status === 409 && err.data && err.data.result) {
      applyMe(err.data);
      renderResult(err.data.result);
    } else if (err.status === 403) {
      toast('此码已停用，请联系发码方');
      renderLanding();
    } else {
      toast('网络异常，请稍后再试');
      renderLanding();
    }
  } finally {
    if (state.starting === request) {
      state.starting = false;
      if (btn) btn.disabled = false;
      if (document.querySelector('#screen-landing.active')) renderLanding();
    }
  }
}

/* ---------- quiz ---------- */
function renderProgress() {
  const el = $('#progress');
  let html = '';
  for (let i = 0; i < 16; i++) {
    const done = state.answers[i] != null;
    html += `<span class="seg ${done ? 'done' : ''} ${i < 8 ? 'p1' : 'p2'} ${i === state.index ? 'cur' : ''}"></span>`;
  }
  el.innerHTML = html;
  el.setAttribute('aria-valuenow', String(state.index + 1));
}

function renderQuestion() {
  if (!state.run && !state.preview) { show('landing'); return; }
  if (state.index >= 16) { finish(); return; }
  const q = state.questions[state.index];
  $('#qcount').textContent = `${pad(state.index + 1)} / 16`;
  $('#qid').textContent = q.id;
  $('#qfoot').textContent = q.id;
  $('#partLabel').textContent = state.index < 8 ? 'PART 01 · 线上表达' : 'PART 02 · 私下行为';
  $('#qtitle').innerHTML = markQuotes(q.title);
  $('#backBtn').disabled = state.index === 0;
  renderProgress();

  const opts = $('#options');
  opts.innerHTML = q.options.map((o, i) => {
    const selected = state.answers[state.index] === i ? ' sel' : '';
    return `<button class="opt${selected}" type="button" data-i="${i}" aria-pressed="${selected ? 'true' : 'false'}">
      <span class="k">${'ABCD'[i]}</span>
      <span class="t">${escapeHtml(o.text)}</span>
      <span class="c" aria-hidden="true"></span>
    </button>`;
  }).join('');

  const quiz = $('.quiz');
  quiz.classList.remove('q-enter');
  void quiz.offsetWidth;
  quiz.classList.add('q-enter');
}

function choose(i) {
  if (state.locked || state.progressConflict) return;
  if (!state.questions[state.index]) return;
  const epoch = state.authEpoch;
  const runId = state.run?.id;
  state.locked = true;
  state.answers[state.index] = i;
  $$('.opt').forEach((btn, idx) => {
    const on = idx === i;
    btn.classList.toggle('sel', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  saveProgress();
  setTimeout(() => {
    if (epoch !== state.authEpoch || runId !== state.run?.id) return;
    state.locked = false;
    if (document.querySelector('#screen-quiz.active')) advance();
  }, 280);
}

function saveProgress() {
  if (!state.run || state.preview || state.progressConflict) return Promise.resolve();
  state.draftSaved = storeDraft();
  state.pendingProgress = { runId: state.run.id, epoch: state.authEpoch,
    index: state.index, answers: state.answers.slice() };
  if (state.saving) return state.saving;
  state.saving = (async () => {
    while (state.pendingProgress && !state.progressConflict) {
      const next = state.pendingProgress;
      state.pendingProgress = null;
      if (next.epoch !== state.authEpoch || next.runId !== state.run?.id) continue;
      syncStatus('正在保存…');
      try {
        const data = await api(`/api/runs/${next.runId}/progress`, {
          method: 'PUT', body: { index: next.index, answers: next.answers, revision: state.run.revision },
        });
        if (next.epoch !== state.authEpoch || next.runId !== state.run?.id) continue;
        state.run.revision = data.revision;
        storeDraft();
        syncStatus('进度已同步');
      } catch (err) {
        if (next.epoch !== state.authEpoch || next.runId !== state.run?.id) continue;
        state.pendingProgress = null;
        if (err.status === 409 && err.data?.activeRun) {
          state.progressConflict = { server: err.data.activeRun, local: readDraft(next.runId) || {
            run: state.run, answers: state.answers.slice(), index: state.index } };
          syncStatus('另一处更新了进度，请选择要继续的答案。');
        } else if (err.status === 401 || err.status === 403) {
          syncStatus('登录已过期或兑换码停用。本机答案保留，请重新兑换或联系发码方。');
        } else {
          syncStatus(state.draftSaved ? '尚未同步，答案已保存在本机；联网后自动重试。' : '尚未保存，请保持页面打开并重试。');
        }
        break;
      }
    }
  })().finally(() => { state.saving = null; });
  return state.saving;
}

function advance() {
  if (state.index === 7 && !state.seenPartTwo) {
    state.seenPartTwo = true;
    show('transition');
    setTimeout(() => {
      state.index = 8;
      saveProgress();
      show('quiz');
      renderQuestion();
    }, 2100);
    return;
  }
  if (state.index >= 15) { finish(); return; }
  state.index += 1;
  saveProgress();
  renderQuestion();
}

function goBack() {
  if (state.locked || state.index === 0 || state.progressConflict) return;
  state.index -= 1;
  saveProgress();
  renderQuestion();
}

/* ---------- submit ---------- */
function playAnalysis() {
  const an = $('.analyze');
  an.classList.remove('play');
  void an.offsetWidth;
  an.classList.add('play');
}

async function finish() {
  if (state.submitting) return;
  if (state.progressConflict) { toast('请先选择要保留的进度'); return; }
  if (!state.run) {
    if (state.preview) { toast('预览模式不提交'); }
    return;
  }
  if (state.answers.some((a) => a == null)) {
    toast('还有题没答完');
    return;
  }
  const completedRunId = state.run.id;
  const epoch = state.authEpoch;
  state.submitting = true;
  show('analysis');
  playAnalysis();
  try {
    if (state.saving) await state.saving;
    if (epoch !== state.authEpoch) return;
    if (state.progressConflict) { show('quiz'); return; }
    const [data] = await Promise.all([
      api(`/api/runs/${state.run.id}/complete`, {
        method: 'POST',
        body: { answers: state.answers, revision: state.run.revision },
      }),
      sleep(1200),
    ]);
    if (epoch !== state.authEpoch) return;
    removeDraft(completedRunId);
    state.result = data.result;
    applyMe(data);
    cacheResult(data.result);
    state.run = null;
    track('quiz_finish', { E: data.result.E, D: data.result.D, G: data.result.G, direction: data.result.direction });
    renderResult(data.result);
  } catch (err) {
    if (err.status === 409 && err.data?.error === 'progress_conflict' && err.data.activeRun) {
      state.progressConflict = { server: err.data.activeRun, local: readDraft(completedRunId) || {
        answers: state.answers.slice(), index: state.index } };
      syncStatus('另一处更新了进度，请先确认答案。');
      show('quiz'); renderQuestion();
    } else if (err.status === 409 && err.data && err.data.result) {
      applyMe(err.data);
      renderResult(err.data.result);
    } else if (err.status === 401) {
      clearAuth();
      show('landing');
      openCode();
    } else {
      $('#submitError').textContent = err.status === 403 ? '兑换码已停用，请联系发码方。请保持本页打开。' : state.draftSaved ? '答案保留在本机，联网后可以重新提交。' : '浏览器未能保存草稿，请保持本页打开，联网后重新提交。';
      show('error');
    }
  } finally {
    state.submitting = false;
  }
}

function markQuotes(text) {
  return escapeHtml(text).replace(/“([^”]{1,16})”/g, '<span class="nw">“$1”</span>');
}
function stripEndPeriod(text) {
  return String(text).replace(/。\s*$/, '');
}

function getCopy(r) { return r.presentation?.copy || RESULTS[`${r.persona}-${r.burnout}`]; }
function getPersona(r) { return r.presentation?.persona || PERSONAS[r.persona]; }
function getBurnout(r) { return r.presentation?.burnout || BURNOUTS[r.burnout]; }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function resultContext(r) {
  let text = r.D < 25 ? '本次选择中的消耗信号较少；下面是相对接近的应对方式，不代表你有明显内耗。'
    : r.D >= 75 ? '本次选择中，反复惦记或投入的情况较多。分数不是心理健康诊断。'
      : '下面只描述本次选择中相对接近的倾向，不是固定的人格标签。';
  if (r.personaCandidates?.length > 1 || r.burnoutCandidates?.length > 1) {
    const ps = (r.personaCandidates || [r.persona]).map((k) => PERSONAS[k].name).join('、');
    const bs = (r.burnoutCandidates || [r.burnout]).map((k) => BURNOUTS[k].name).join('、');
    text += ` 存在并列倾向：${ps} / ${bs}。当前展示按同一规则选出的一组，可结合其他并列项看。`;
  }
  return text;
}
function evidenceHtml(r) {
  if (!r.evidence) return '<p class="micro">这份旧版结果没有保存逐题解释；保留原版文案供回看。</p>';
  const selected = r.evidence.filter((x) => x.type === r.persona || x.type === r.burnout);
  return `<details class="evidence"><summary>为什么得到这组结果？</summary>
    <p>两组各 8 题，每次选择给对应方向一票。下列是你选择过的相关选项；少量选择不能证明固定人格。</p>
    <ul>${selected.map((x) => `<li>${escapeHtml(x.question)}<br><b>${escapeHtml(x.answer)}</b></li>`).join('')}</ul>
    <p>并列时依次参考高投入选项数、最后选中的题号。E / D 是所选情境的投入刻度，G 只是两数之差；不是准确率或健康分。</p>
    </details>`;
}

/* ---------- result ---------- */
function renderResult(result, opts = {}) {
  state.result = result;
  state.offline = !!opts.offline;
  if (!state.preview && state.token) cacheResult(result);
  const p = getPersona(result);
  const b = getBurnout(result);
  const copy = getCopy(result);
  const dir = DIRECTIONS[result.direction];
  const band = BANDS[result.bandIndex] || BANDS[0];
  if (!p || !b || !copy) {
    toast('结果数据缺失');
    return;
  }

  $('#rSerial').textContent = `FILE NO.${result.serial}`;

  const remaining = state.me ? state.me.remainingRuns : null;
  let retest = '';
  if (state.preview) retest = '<button id="sampleBack" class="link" type="button">返回首页</button>';
  else if (state.offline) retest = '<p class="micro">离线查看 · 上次同步的结果</p>';
  else if (remaining === null) retest = '';
  else if (remaining > 0) retest = `<button id="againBtn" class="link" type="button">再测一次（还剩 ${remaining} 次）</button>`;
  else retest = `<p class="micro">本码已完成 ${state.me.runsUsed} 次测试 · 再测需新的兑换码</p>`;

  $('#resultBody').innerHTML = `
    <p class="kicker mono">本次情境选择 · ${formatDate(result.createdAt)}</p>

    ${state.preview ? '<p class="notice">示例结果 · 不是你的测试结果</p>' : ''}
    <p class="notice">${escapeHtml(resultContext(result))}</p>
    <p class="micro">本测试仅供娱乐和自我观察，结果仅供参考，不构成心理或医学诊断。</p>
    <header class="rhead">
      <h1 class="pname">${p.name}</h1>
      <div class="pen">${p.en}</div>
      <p class="pline">${p.line}</p>
      <div class="combo">
        <span class="combo-tag">私下 · ${b.name}</span>
        <span class="combo-en">${b.en}</span>
      </div>
      <p class="bdesc">${b.desc}</p>
    </header>

    <section class="sec">
      <div class="seclabel">01 / 你可能熟悉的场面</div>
      <p class="micro">以下是虚构的示例故事，细节未必发生在你身上。</p>
      <div class="story">${copy.scene.split('\n\n').map((t) => `<p>${markQuotes(t)}</p>`).join('')}</div>
    </section>

    <section class="sec">
      <div class="seclabel">02 / 想分享的一句</div>
      <blockquote class="shotquote">${markQuotes(stripEndPeriod(copy.screenshot))}</blockquote>
    </section>

    <section class="sec">
      <div class="seclabel">03 / 一个细节</div>
      <p class="connect">${markQuotes(copy.connection)}</p>
    </section>

    <section class="sec">
      <div class="seclabel">04 / 一点观察</div>
      <p class="explain">${copy.explanation}</p>
      <p class="advice"><span>可以试试</span>${copy.advice}</p>
    </section>

    <section class="sec">
      <div class="seclabel">05 / 两组选择的差距</div>
      <div class="grow">
        <div>
          <div class="gnum" id="gnum">0</div>
          <div class="glab">两项差距 G</div>
          <div class="formula">|${result.E} − ${result.D}|</div>
        </div>
        <div class="dir">${dir.label}${dir.arrow ? `<span class="arrow">${dir.arrow}</span>` : ''}</div>
      </div>
      <div class="bars">
        <div>
          <div class="barline"><span>E 表达投入</span><span>${result.E}</span></div>
          <div class="track"><i class="e" data-w="${result.E}"></i></div>
        </div>
        <div>
          <div class="barline"><span>D 私下消耗</span><span>${result.D}</span></div>
          <div class="track"><i class="d" data-w="${result.D}"></i></div>
        </div>
      </div>
      <p class="band"><b>${band.name}</b> · ${band.text}</p>
      <p class="band" style="margin-top:6px;color:var(--muted);font-size:11.5px">${dir.sub}</p>
    </section>

    <section class="sec">
      <div class="seclabel">06 / 留一张结果卡</div>
      <figure class="cardshow"><img id="cardPreview" alt="你的线上人设档案卡"></figure>
      <button id="saveBtn" class="btn-primary" type="button"><span>保存档案卡</span><span aria-hidden="true">↓</span></button>
      <div style="text-align:center"><button id="copyBtn" class="link" type="button">复制分享文案</button></div>
    </section>

    ${evidenceHtml(result)}
    <footer class="resfoot">
      ${retest}
      <button id="resultCode" class="link" type="button">换一个兑换码</button>
      <a class="link" href="info.html">使用与隐私说明</a>
      <p class="micro">娱乐性自我观察，非心理测评</p>
    </footer>
  `;

  $('#sampleBack')?.addEventListener('click', () => { location.href = location.pathname; });
  $('#resultCode')?.addEventListener('click', openCode);
  const saveBtn = $('#saveBtn');
  if (saveBtn) saveBtn.addEventListener('click', openCard);
  const copyBtn = $('#copyBtn');
  if (copyBtn) copyBtn.addEventListener('click', copyShare);
  const againBtn = $('#againBtn');
  if (againBtn) againBtn.addEventListener('click', newRun);
  const previewImg = $('#cardPreview');
  if (previewImg) previewImg.addEventListener('click', openCard);

  show('result');
  window.scrollTo(0, 0);

  requestAnimationFrame(() => {
    $$('.track i').forEach((el) => { el.style.width = `${el.dataset.w}%`; });
  });
  animateNumber($('#gnum'), result.G, 700);
  const shownKey = cardKey(result);
  ensureCard().then((url) => {
    if (shownKey !== cardKey(state.result)) return;
    const img = $('#cardPreview');
    if (!img) return;
    img.onload = () => img.classList.add('ready');
    img.src = url;
  }).catch(() => { const el = $('#cardPreview'); if (el) el.alt = '卡片生成失败，请点击保存档案卡重试'; });
}

function animateNumber(el, target, ms) {
  if (!el) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = String(target);
    return;
  }
  const start = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ---------- share ---------- */
function shareText() {
  const r = state.result;
  const p = getPersona(r);
  const b = getBurnout(r);
  const copy = getCopy(r);
  const dir = DIRECTIONS[r.direction];
  return `我这次更接近「${p.name} / ${b.name}」。\n${copy.screenshot}\n两项差距 ${r.G}，${dir.label}。\n${state.preview ? "示例卡，非个人测试结果" : "仅供娱乐参考，非心理或医学诊断"}
${CONFIG.search}`;
}

async function copyShare() {
  const text = shareText();
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制分享文案');
    track('share_copy');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      if (!document.execCommand('copy')) throw new Error('copy failed');
      toast('已复制分享文案');
      track('share_copy');
    } catch {
      toast('复制失败，请长按结果卡保存');
    }
    ta.remove();
  }
}

function cardKey(r) { return JSON.stringify([r, state.preview]); }
async function ensureCard() {
  const result = state.result;
  const key = cardKey(result);
  if (state.cardUrl && state.cardKey === key) return state.cardUrl;
  if (state.cardPromise?.key === key) return state.cardPromise.promise;
  const promise = (async () => {
    if (!davidImg.complete || !davidImg.naturalWidth) {
      await new Promise((resolve) => {
        const done = () => { davidImg.removeEventListener('load', done); davidImg.removeEventListener('error', done); resolve(); };
        davidImg.addEventListener('load', done); davidImg.addEventListener('error', done); setTimeout(done, 2500);
      });
    }
    const url = drawCard(result);
    if (key === cardKey(state.result)) { state.cardKey = key; state.cardUrl = url; }
    return url;
  })();
  state.cardPromise = { key, promise };
  return promise;
}

async function openCard() {
  if (!state.result) return;
  const btn = $('#saveBtn');
  if (btn) { btn.disabled = true; btn.firstElementChild.textContent = '正在生成…'; }
  try {
    const key = cardKey(state.result);
    const url = await ensureCard();
    if (key !== cardKey(state.result)) return;
    $('#cardImg').src = url;
    $('#cardDownload').href = url;
    openOverlay('cardModal');
    track('card_open', { G: state.result.G });
  } catch {
    toast('生成失败，请重试');
  } finally {
    if (btn) { btn.disabled = false; btn.firstElementChild.textContent = '保存档案卡'; }
  }
}

/* ---------- 1080×1440 card ---------- */
const CARD_W = 1080;
const CARD_H = 1440;
const SANS = '"PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans SC","Microsoft YaHei",sans-serif';
const SERIF = '"Songti SC","Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC",STSong,serif';
const MONO = 'ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,monospace';

function wrapText(g, text, maxW, font) {
  g.font = font;
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    const test = line + ch;
    if (g.measureText(test).width > maxW && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawCard(r) {
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const g = c.getContext('2d');
  const paper = '#F6EFE0';
  const ink = '#191510';
  const muted = '#7B6F5F';
  const pink = '#F27E9F';
  const acid = '#C9E23A';

  const p = getPersona(r);
  const b = getBurnout(r);
  const copy = getCopy(r);
  const dir = DIRECTIONS[r.direction];
  const band = BANDS[r.bandIndex] || BANDS[0];

  g.fillStyle = paper;
  g.fillRect(0, 0, CARD_W, CARD_H);

  let seed = parseInt(r.serial, 10) || 7351;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  g.fillStyle = 'rgba(25,21,16,.05)';
  for (let i = 0; i < 11000; i++) {
    g.fillRect((rnd() * CARD_W) | 0, (rnd() * CARD_H) | 0, 1, 1);
  }

  g.strokeStyle = ink;
  g.lineWidth = 2;
  g.strokeRect(40, 40, CARD_W - 80, CARD_H - 80);

  g.textAlign = 'left';
  g.fillStyle = ink;
  g.font = `500 18px ${MONO}`;
  g.fillText('THE PERSONALITY FILE', 64, 94);
  g.textAlign = 'right';
  g.fillText(`NO.2026-${r.serial}`, 1016, 94);
  g.textAlign = 'left';
  g.fillRect(64, 112, 952, 1);

  g.font = `900 46px ${SANS}`;
  g.fillText(state.preview ? '示例结果 · 非个人档案' : '本次情境选择', 64, 180);
  g.fillStyle = muted;
  g.font = `500 15px ${MONO}`;
  g.fillText('PERSONALITY ARCHIVE / ISSUE 016', 64, 206);

  if (davidImg.complete && davidImg.naturalWidth) {
    g.drawImage(davidImg, 64, 238, 280, 350);
  } else {
    g.fillStyle = '#E7D9BF';
    g.fillRect(64, 238, 280, 350);
  }
  g.strokeStyle = ink;
  g.lineWidth = 1;
  g.strokeRect(64, 238, 280, 350);

  g.fillStyle = acid;
  g.fillRect(420, 246, 22, 6);
  g.fillStyle = muted;
  g.font = `500 16px ${MONO}`;
  g.fillText('线上人设', 452, 256);

  g.fillStyle = ink;
  g.font = `900 72px ${SANS}`;
  g.fillText(p.name, 420, 344);

  g.fillStyle = muted;
  g.font = `500 14px ${MONO}`;
  g.fillText(p.en, 420, 378);

  g.fillStyle = pink;
  g.fillRect(420, 408, 320, 48);
  g.fillStyle = ink;
  g.font = `700 20px ${SANS}`;
  g.fillText(`私下 · ${b.name}`, 440, 440);

  g.fillStyle = '#332B22';
  const pline = wrapText(g, p.line, 590, `400 22px ${SANS}`);
  pline.slice(0, 2).forEach((line, i) => {
    g.font = `400 22px ${SANS}`;
    g.fillText(line, 420, 500 + i * 31);
  });

  // 截图句
  g.fillStyle = muted;
  g.font = `500 15px ${MONO}`;
  g.fillText('想分享的一句 / QUOTE', 64, 646);
  const shotText = stripEndPeriod(copy.screenshot);
  let shot = wrapText(g, shotText, 952, `400 46px ${SERIF}`);
  if (shotText.includes('：') && shot.length === 1) {
    const idx = shotText.indexOf('：');
    shot = [shotText.slice(0, idx + 1), shotText.slice(idx + 1)];
  }
  shot.slice(0, 2).forEach((line, i) => {
    g.fillStyle = ink;
    g.font = `400 46px ${SERIF}`;
    g.fillText(line, 64, 706 + i * 60);
  });

  // 连接句（绿色块）
  g.fillStyle = '#EDF5C8';
  g.fillRect(64, 850, 952, 96);
  g.fillStyle = muted;
  g.font = `500 13px ${MONO}`;
  g.fillText('一个细节 / NOTE', 88, 880);
  const conn = wrapText(g, copy.connection, 880, `400 24px ${SANS}`);
  conn.slice(0, 2).forEach((line, i) => {
    g.fillStyle = '#2E271F';
    g.font = `500 24px ${SANS}`;
    g.fillText(line, 88, 916 + i * 32);
  });

  // 数值
  g.fillStyle = ink;
  g.font = `900 84px ${SANS}`;
  g.fillText(String(r.G), 64, 1045);
  g.fillStyle = muted;
  g.font = `500 17px ${MONO}`;
  g.fillText('两项差距 G', 66, 1077);
  g.font = `500 13px ${MONO}`;
  g.fillText(`|${r.E} − ${r.D}|`, 66, 1101);

  const bar = (x, y, w, ratio, color) => {
    g.fillStyle = 'rgba(25,21,16,.1)';
    g.fillRect(x, y, w, 6);
    g.fillStyle = color;
    g.fillRect(x, y, Math.max(2, w * Math.min(1, ratio)), 6);
  };

  g.fillStyle = ink;
  g.font = `900 54px ${SANS}`;
  g.fillText(String(r.E), 420, 1037);
  g.fillStyle = muted;
  g.font = `500 16px ${MONO}`;
  g.fillText('E 表达投入', 422, 1069);
  bar(422, 1085, 180, r.E / 100, acid);

  g.fillStyle = ink;
  g.font = `900 54px ${SANS}`;
  g.fillText(String(r.D), 720, 1037);
  g.fillStyle = muted;
  g.font = `500 16px ${MONO}`;
  g.fillText('D 私下消耗', 722, 1069);
  bar(722, 1085, 180, r.D / 100, pink);

  g.fillStyle = ink;
  g.font = `800 26px ${SANS}`;
  g.fillText(`${dir.label}${dir.arrow ? ` ${dir.arrow}` : ''}`, 64, 1150);
  g.fillStyle = muted;
  g.font = `400 18px ${SANS}`;
  g.fillText(`${band.name} · ${band.text}`, 64, 1186);

  g.fillStyle = ink;
  g.fillRect(64, 1298, 952, 1);

  g.fillStyle = ink;
  g.font = `700 22px ${SANS}`;
  g.fillText(state.preview ? '示例卡 · 非个人测试结果' : '内耗档案室 · 本次倾向', 64, 1338);
  g.fillStyle = muted;
  g.font = `400 15px ${SANS}`;
  g.fillText('虚构场景供参考 · 差距小不代表消耗低', 64, 1364);
  g.font = `400 12px ${MONO}`;
  g.fillText('Photo adapted: George M. Groutas / CC BY 2.0', 64, 1388);

  g.textAlign = 'right';
  g.font = `500 13px ${MONO}`;
  g.fillStyle = muted;
  g.fillText(`NO.2026-${r.serial}`, 1016, 1338);
  g.fillText('16 Q / 3 MIN', 1016, 1364);
  g.textAlign = 'left';

  return c.toDataURL('image/png');
}

/* ---------- overlays ---------- */
function openOverlay(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeOverlay(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = true;
  if (!$$('.overlay').some((o) => !o.hidden)) document.body.style.overflow = '';
}

function openCode() {
  $('#codeInput').value = '';
  $('#codeErr').hidden = true;
  openOverlay('codeModal');
  setTimeout(() => $('#codeInput').focus(), 120);
}

async function submitCode() {
  const input = $('#codeInput');
  const value = input.value.replace(/\s/g, '');
  if (!value) { $('#codeErr').textContent = '请先输入兑换码'; $('#codeErr').hidden = false; input.focus(); return; }
  if ($('#codeSubmit').disabled) return;
  const btn = $('#codeSubmit');
  btn.disabled = true;
  $('#codeErr').hidden = true;
  try {
    const data = await api('/api/redeem', { method: 'POST', body: { code: value }, auth: false });
    state.authEpoch += 1;
    state.locked = false;
    state.pendingProgress = null;
    state.cardUrl = null;
    state.cardKey = '';
    if (state.preview) history.replaceState(null, '', location.pathname);
    state.preview = false;
    state.token = data.token;
    saveToken(state.token);
    applyMe(data);
    closeOverlay('codeModal');
    track('code_submit', { success: true });
    if (data.result && !data.activeRun) {
      renderResult(data.result);
    } else {
      await newRun();
    }
  } catch (err) {
    track('code_submit', { success: false, status: err.status || 0 });
    const msg = [400, 404].includes(err.status) ? '兑换码无效，请核对完整兑换码'
      : err.status === 403 ? '此码已停用，请联系发码方'
        : err.status === 429 ? '试得太频繁了，过几分钟再试'
          : '网络异常，请稍后再试';
    $('#codeErr').textContent = msg;
    $('#codeErr').hidden = false;
  } finally {
    btn.disabled = false;
  }
}

/* ---------- bindings ---------- */
function bindStatic() {
  $('#sampleBtn').addEventListener('click', () => { location.href = '?sample=1'; });
  $('#useCloud').addEventListener('click', () => resolveProgress(false));
  $('#useLocal').addEventListener('click', () => resolveProgress(true));
  $('#retrySync').addEventListener('click', saveProgress);
  $('#quizHome').addEventListener('click', () => { storeDraft(); renderLanding(); show('landing'); });
  $('#errorCode').addEventListener('click', openCode);
  $('#errorBack').addEventListener('click', () => { show('quiz'); renderQuestion(); });
  $('#cardDownload').addEventListener('click', () => track('card_download_click'));
  window.addEventListener('online', () => { if (state.run) saveProgress(); });
  window.addEventListener('pagehide', storeDraft);
  $('#startBtn').addEventListener('click', start);
  $('#codeLink').addEventListener('click', () => {
    if (state.token) {
      $('#codeInput').value = '';
    }
    openCode();
  });
  $('#backBtn').addEventListener('click', goBack);
  $('#retrySubmit').addEventListener('click', finish);

  $('#options').addEventListener('click', (e) => {
    const btn = e.target.closest('.opt');
    if (!btn) return;
    choose(Number(btn.dataset.i));
  });

  $('#codeSubmit').addEventListener('click', submitCode);
  $('#codeInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitCode();
  });
  $('#codeInput').addEventListener('input', () => {
    const el = $('#codeInput');
    el.value = el.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
    $('#codeErr').hidden = true;
  });

  $$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeOverlay(btn.dataset.close));
  });
  $$('.overlay').forEach((ov) => {
    ov.addEventListener('click', (e) => { if (e.target === ov) closeOverlay(ov.id); });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $$('.overlay').forEach((o) => { if (!o.hidden) closeOverlay(o.id); });
    }
    if (document.querySelector('#screen-quiz.active') && !$$('.overlay').some((o) => !o.hidden) && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
      if (e.key === 'ArrowLeft') goBack();
      const idx = 'abcd'.indexOf(e.key.toLowerCase());
      if (idx >= 0) {
        const btn = $(`.opt[data-i="${idx}"]`);
        if (btn) choose(idx);
      }
    }
  });
}

function renderCommerce() {
  const config = window.PF_CONFIG || {};
  const link = $('#purchaseLink');
  const allowed = (url) => { try { return new URL(url).protocol === 'https:'; } catch { return false; } };
  const ready = config.salesEnabled === true && config.merchantName && config.supportText && allowed(config.purchaseUrl);
  if (ready) { link.href = config.purchaseUrl; link.hidden = false; $('#saleStatus').textContent = '商品内容、价格与售后以店铺商品页为准。'; }
  else { link.hidden = true; $('#saleStatus').textContent = '暂未开售 · 可先看示例；已有兑换码仍可使用。'; }
}
async function runSample() {
  state.preview = true;
  state.me = null;
  const result = { persona: 'F', burnout: 'T', E: 50, D: 50, G: 0, direction: 'balanced',
    bandIndex: 0, serial: 'DEMO', createdAt: Date.now(), version: state.version };
  renderResult(result);
}

/* ---------- previews ---------- */
async function runPreview(kind, params) {
  state.preview = true;
  const p = (params.get('p') || 'F').split('-')[0];
  const b = (params.get('b') || 'T').split('-')[0];
  const E = Math.max(0, Math.min(100, Number(params.get('e') ?? 88)));
  const D = Math.max(0, Math.min(100, Number(params.get('d') ?? 42)));
  const G = Math.abs(E - D);
  const demo = {
    persona: p,
    burnout: b,
    E,
    D,
    G,
    direction: E - D >= 20 ? 'external' : D - E >= 20 ? 'private' : 'balanced',
    bandIndex: Math.max(0, BANDS.findIndex((x) => G <= x.max)),
    serial: '7474',
    answers: [],
    createdAt: Date.now(),
    version: state.version,
  };

  if (kind === 'quiz') {
    state.index = Math.max(0, Math.min(15, Number(params.get('i')) || 0));
    state.answers = Array(16).fill(null).map((_, k) => (k < state.index ? 0 : null));
    state.run = { id: 'preview' };
    show('quiz');
    renderQuestion();
    const sel = params.get('sel');
    if (sel != null) {
      const btn = document.querySelector(`.opt[data-i="${sel}"]`);
      if (btn) { btn.classList.add('sel'); btn.setAttribute('aria-pressed', 'true'); }
    }
    return;
  }
  if (kind === 'transition') { show('transition'); return; }
  if (kind === 'analysis') { show('analysis'); playAnalysis(); return; }
  if (kind === 'code') {
    renderLanding();
    show('landing');
    openCode();
    return;
  }
  if (kind === 'landing') {
    renderLanding();
    show('landing');
    return;
  }
  if (kind === 'result' || kind === 'card' || kind === 'cardmodal') {
    state.me = { remainingRuns: 1, runsUsed: 0, result: null, activeRun: null };
    state.result = demo;
    if (kind === 'card') {
      document.body.classList.add('preview-card');
      ensureCard().then((url) => {
        const img = new Image();
        img.onload = () => {
          img.style.display = 'block';
          img.style.width = '1080px';
          img.style.height = '1440px';
          document.body.innerHTML = '';
          document.body.appendChild(img);
        };
        img.src = url;
      });
      return;
    }
    renderResult(demo);
    if (kind === 'cardmodal') setTimeout(() => openCard(), 900);
  }
}

/* ---------- go ---------- */
const davidImg = new Image();
davidImg.src = 'assets/david.jpg';

document.addEventListener('DOMContentLoaded', boot);
