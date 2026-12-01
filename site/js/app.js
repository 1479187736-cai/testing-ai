/* 内耗档案室 · H5
 * 授权、进度、评分、结果都以服务端为准；前端只负责展示。
 */

const API_BASE = ((window.PF_CONFIG && window.PF_CONFIG.apiBase) || '').replace(/\/$/, '');
const TOKEN_KEY = 'pf_token_v2';
const CACHE_KEY = 'pf_result_v2';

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
  offline: false,
  preview: false,
  starting: false,
  candidate: false,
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
  state.token = '';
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
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    const err = new Error('network');
    err.code = 'network';
    throw err;
  }
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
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

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

/* ---------- boot ---------- */
async function loadQuiz() {
  const res = await fetch('/shared/quiz.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('quiz load failed');
  const data = await res.json();
  state.questions = data.questions;
  state.version = data.version;
}

function applyMe(me) {
  state.me = me;
  state.result = me.result || null;
  if (me.activeRun) {
    state.run = { id: me.activeRun.id };
    state.answers = normalizeAnswers(me.activeRun.answers);
    state.index = Math.max(0, Math.min(15, me.activeRun.index || 0));
    state.seenPartTwo = state.index >= 8;
  } else {
    state.run = null;
  }
}

function renderLanding() {
  const label = $('#startLabel');
  const codeLink = $('#codeLink');
  const note = $('#landingNote');
  if (!label) return;

  const remaining = state.me ? state.me.remainingRuns : null;
  if (state.me && state.me.result && remaining === 0) label.textContent = '查看我的档案';
  else if (state.me && state.me.activeRun) label.textContent = `继续第 ${state.index + 1} 题`;
  else label.textContent = '开始建档';

  codeLink.textContent = state.token ? '换一个提货码' : '已购买？输入提货码';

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
  const params = new URLSearchParams(location.search);
  if (params.get('candidate') === '1') {
    try {
      await loadScript('js/copy-candidate.js');
      state.candidate = true;
    } catch { /* 回退到 data.js 占位 */ }
  }
  const preview = params.get('preview');
  if (preview) { await runPreview(preview, params); return; }

  state.token = readToken();

  const autoCode = params.get('c');
  if (!state.token && autoCode) {
    try {
      const data = await api('/api/redeem', { method: 'POST', body: { code: autoCode }, auth: false });
      state.token = data.token;
      saveToken(state.token);
      applyMe(data);
      history.replaceState(null, '', location.pathname);
      if (data.result) { renderResult(data.result); return; }
      await newRun();
      return;
    } catch {
      history.replaceState(null, '', location.pathname);
    }
  }

  if (state.token) {
    try {
      const me = await api('/api/me');
      applyMe(me);
      if (me.result) { renderResult(me.result); return; }
    } catch (err) {
      if (err.status === 401) {
        clearAuth();
      } else {
        const cached = readCache();
        if (cached && cached.token === state.token && cached.result) {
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
  if (state.starting) return;
  state.starting = true;
  const label = $('#startLabel');
  const btn = $('#startBtn');
  if (label) label.textContent = '正在进入…';
  if (btn) btn.disabled = true;
  try {
    const data = await api('/api/runs', { method: 'POST' });
    applyMe(data);
    if (data.result) {
      renderResult(data.result);
      return;
    }
    state.run = { id: data.run.id };
    state.answers = normalizeAnswers(data.run.answers);
    state.index = data.run.index || 0;
    state.seenPartTwo = state.index >= 8;
    track('quiz_start');
    show('quiz');
    renderQuestion();
  } catch (err) {
    if (err.status === 401) {
      clearAuth();
      renderLanding();
      openCode();
    } else if (err.status === 409 && err.data && err.data.result) {
      applyMe(err.data);
      renderResult(err.data.result);
    } else if (err.status === 403) {
      toast('此码已停用，请联系客服');
      renderLanding();
    } else {
      toast('网络异常，请稍后再试');
      renderLanding();
    }
  } finally {
    state.starting = false;
    if (btn) btn.disabled = false;
    if (document.querySelector('#screen-landing.active')) renderLanding();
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
      <span class="t">${o.text}</span>
      <span class="c" aria-hidden="true"></span>
    </button>`;
  }).join('');

  const quiz = $('.quiz');
  quiz.classList.remove('q-enter');
  void quiz.offsetWidth;
  quiz.classList.add('q-enter');
}

function choose(i) {
  if (state.locked) return;
  if (!state.questions[state.index]) return;
  state.locked = true;
  state.answers[state.index] = i;
  $$('.opt').forEach((btn, idx) => {
    const on = idx === i;
    btn.classList.toggle('sel', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  saveProgress();
  setTimeout(() => {
    state.locked = false;
    advance();
  }, 280);
}

function saveProgress() {
  if (!state.run) return;
  api(`/api/runs/${state.run.id}/progress`, {
    method: 'PUT',
    body: { index: state.index, answers: state.answers },
  }).catch(() => { /* 本地答案仍在内存，完答时会整组提交 */ });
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
  renderQuestion();
}

function goBack() {
  if (state.locked || state.index === 0) return;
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
  if (!state.run) {
    if (state.preview) { toast('预览模式不提交'); }
    return;
  }
  if (state.answers.some((a) => a == null)) {
    toast('还有题没答完');
    return;
  }
  state.submitting = true;
  show('analysis');
  playAnalysis();
  try {
    const [data] = await Promise.all([
      api(`/api/runs/${state.run.id}/complete`, {
        method: 'POST',
        body: { answers: state.answers },
      }),
      sleep(1200),
    ]);
    state.result = data.result;
    applyMe(data);
    cacheResult(data.result);
    state.run = null;
    track('quiz_finish', { E: data.result.E, D: data.result.D, G: data.result.G, direction: data.result.direction });
    renderResult(data.result);
  } catch (err) {
    if (err.status === 409 && err.data && err.data.result) {
      applyMe(err.data);
      renderResult(err.data.result);
    } else if (err.status === 401) {
      clearAuth();
      show('landing');
      openCode();
    } else {
      show('error');
    }
  } finally {
    state.submitting = false;
  }
}

function markQuotes(text) {
  return String(text).replace(/“([^”]{1,16})”/g, '<span class="nw">“$1”</span>');
}
function stripEndPeriod(text) {
  return String(text).replace(/。\s*$/, '');
}

function getCopy(r) {
  const table = state.candidate && window.PF_CANDIDATE_RESULTS ? window.PF_CANDIDATE_RESULTS : RESULTS;
  return table[`${r.persona}-${r.burnout}`] || RESULTS['J-P'];
}

/* ---------- result ---------- */
function renderResult(result, opts = {}) {
  state.result = result;
  state.offline = !!opts.offline;
  if (!state.preview && state.token) cacheResult(result);
  const p = PERSONAS[result.persona];
  const b = BURNOUTS[result.burnout];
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
  if (state.offline) retest = '<p class="micro">离线查看 · 上次同步的结果</p>';
  else if (remaining === null) retest = '';
  else if (remaining > 0) retest = `<button id="againBtn" class="link" type="button">再测一次（还剩 ${remaining} 次）</button>`;
  else retest = `<p class="micro">本码已完成 ${state.me.runsUsed} 次测试 · 重测需重新购买</p>`;

  $('#resultBody').innerHTML = `
    <p class="kicker mono">你的线上人设档案 · ${formatDate(result.createdAt)}</p>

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
      <div class="seclabel">01 / 现场</div>
      <div class="story">${copy.scene.split('\n\n').map((t) => `<p>${markQuotes(t)}</p>`).join('')}</div>
    </section>

    <section class="sec">
      <div class="seclabel">02 / 截图句</div>
      <blockquote class="shotquote">${markQuotes(stripEndPeriod(copy.screenshot))}</blockquote>
    </section>

    <section class="sec">
      <div class="seclabel">03 / 连接</div>
      <p class="connect">${markQuotes(copy.connection)}</p>
    </section>

    <section class="sec">
      <div class="seclabel">04 / 机制</div>
      <p class="explain">${copy.explanation}</p>
      <p class="advice"><span>可以试试</span>${copy.advice}</p>
    </section>

    <section class="sec">
      <div class="seclabel">05 / 反差指数</div>
      <div class="grow">
        <div>
          <div class="gnum" id="gnum">0</div>
          <div class="glab">反差指数 G</div>
          <div class="formula">|${result.E} − ${result.D}|</div>
        </div>
        <div class="dir">${dir.label}${dir.arrow ? `<span class="arrow">${dir.arrow}</span>` : ''}</div>
      </div>
      <div class="bars">
        <div>
          <div class="barline"><span>E 对外用力</span><span>${result.E}</span></div>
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
      <div class="seclabel">06 / 档案卡</div>
      <figure class="cardshow"><img id="cardPreview" alt="你的线上人设档案卡"></figure>
      <button id="saveBtn" class="btn-primary" type="button"><span>保存档案卡</span><span aria-hidden="true">↓</span></button>
      <div style="text-align:center"><button id="copyBtn" class="link" type="button">复制分享文案</button></div>
    </section>

    <footer class="resfoot">
      ${retest}
      <p class="micro">娱乐性自我观察，非心理测评</p>
    </footer>
  `;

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
  ensureCard().then((url) => {
    const img = $('#cardPreview');
    if (!img) return;
    img.onload = () => img.classList.add('ready');
    img.src = url;
  }).catch(() => { /* 卡片失败不影响结果 */ });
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
  const p = PERSONAS[r.persona];
  const b = BURNOUTS[r.burnout];
  const copy = getCopy(r);
  const dir = DIRECTIONS[r.direction];
  return `我的线上人设是「${p.name}」，私下是「${b.name}」。\n${copy.screenshot}\n反差指数 ${r.G}，${dir.label}。\n${CONFIG.search}`;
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
      document.execCommand('copy');
      toast('已复制分享文案');
      track('share_copy');
    } catch {
      toast('复制失败，请长按结果卡保存');
    }
    ta.remove();
  }
}

async function ensureCard() {
  if (state.cardUrl) return state.cardUrl;
  if (!davidImg.complete || !davidImg.naturalWidth) {
    await new Promise((resolve) => {
      const done = () => {
        davidImg.removeEventListener('load', done);
        davidImg.removeEventListener('error', done);
        resolve();
      };
      davidImg.addEventListener('load', done);
      davidImg.addEventListener('error', done);
      setTimeout(done, 2500);
    });
  }
  state.cardUrl = drawCard(state.result);
  return state.cardUrl;
}

async function openCard() {
  if (!state.result) return;
  const btn = $('#saveBtn');
  if (btn) { btn.disabled = true; btn.firstElementChild.textContent = '正在生成…'; }
  try {
    const url = await ensureCard();
    $('#cardImg').src = url;
    $('#cardDownload').href = url;
    openOverlay('cardModal');
    track('card_save', { G: state.result.G });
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

  const p = PERSONAS[r.persona];
  const b = BURNOUTS[r.burnout];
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
  g.fillText('线上人设档案', 64, 180);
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
  g.fillText('截图句 / SCREENSHOT', 64, 646);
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
  g.fillText('连接 / NOTE', 88, 880);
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
  g.fillText('反差指数 G', 66, 1077);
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
  g.fillText('E 对外用力', 422, 1069);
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
  g.fillText('小红书搜：线上人设测试', 64, 1338);
  g.fillStyle = muted;
  g.font = `400 15px ${SANS}`;
  g.fillText('娱乐性自我观察，非心理测评', 64, 1364);
  g.font = `400 12px ${MONO}`;
  g.fillText('Photo: George M. Groutas / CC BY 2.0', 64, 1388);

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
  if (!value) return;
  const btn = $('#codeSubmit');
  btn.disabled = true;
  $('#codeErr').hidden = true;
  try {
    const data = await api('/api/redeem', { method: 'POST', body: { code: value }, auth: false });
    state.token = data.token;
    saveToken(state.token);
    applyMe(data);
    closeOverlay('codeModal');
    track('code_submit', { success: true });
    if (data.result) {
      renderResult(data.result);
    } else {
      await newRun();
    }
  } catch (err) {
    track('code_submit', { success: false, status: err.status || 0 });
    const msg = err.status === 404 ? '口令无效，检查一下有没有输错'
      : err.status === 403 ? '此码已停用，请联系客服'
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
    el.value = el.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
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
    if (document.querySelector('#screen-quiz.active')) {
      if (e.key === 'ArrowLeft') goBack();
      const idx = 'abcd'.indexOf(e.key.toLowerCase());
      if (idx >= 0) {
        const btn = $(`.opt[data-i="${idx}"]`);
        if (btn) choose(idx);
      }
    }
  });
}

/* ---------- previews ---------- */
async function runPreview(kind, params) {
  state.preview = true;
  const p = (params.get('p') || 'J').split('-')[0];
  const b = (params.get('b') || 'P').split('-')[0];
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
