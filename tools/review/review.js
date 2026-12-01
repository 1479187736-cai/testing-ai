const REVIEW_KEY = 'pf_copy_review_live_v5';
const Source = RESULTS;
const BANNED = ['至少', '其实', '真正', '只有你', '只不过', '反而', '你会发现', '这说明你', '允许自己', '学会接纳'];
const BANNED_RE = /把[^，。！？]{0,8}变成/;

const STATUS = {
  unreviewed: { label: '未看', cls: '' },
  pass: { label: '通过', cls: 'pass' },
  revise: { label: '需改', cls: 'revise' },
};

let store = load();
let filter = 'all';

function load() {
  try {
    const raw = localStorage.getItem(REVIEW_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persist() {
  try { localStorage.setItem(REVIEW_KEY, JSON.stringify(store)); } catch { /* noop */ }
}

function item(key) {
  if (!store[key]) store[key] = {};
  const it = store[key];
  it.status = it.status || 'unreviewed';
  it.notes = it.notes || '';
  it.device = it.device || '';
  if (!it.claim) it.claim = {};
  it.claim.personaEvidence = it.claim.personaEvidence || '';
  it.claim.burnoutEvidence = it.claim.burnoutEvidence || '';
  it.claim.personaEnough = !!it.claim.personaEnough;
  it.claim.burnoutEnough = !!it.claim.burnoutEnough;
  it.claim.typeOk = !!it.claim.typeOk;
  it.claim.sceneOk = !!it.claim.sceneOk;
  it.claim.languageOk = !!it.claim.languageOk;
  it.claim.swapOk = !!it.claim.swapOk;
  return it;
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function len(value) {
  return [...String(value || '')].length;
}

function autoChecks(v) {
  const all = `${v.scene}${v.screenshot}${v.connection}${v.explanation}${v.advice}`;
  const banned = BANNED.filter((w) => all.includes(w));
  if (BANNED_RE.test(all)) banned.push('把…变成…');
  const shotLen = len(v.screenshot);
  const sceneLen = len(v.scene.replace(/\s/g, ''));
  const connLen = len(v.connection);
  const adviceLen = len(v.advice);

  return [
    { label: '截图句逐字出自正文', ok: v.scene.includes(v.screenshot) },
    { label: `截图句 ${shotLen} 字（≤25）`, ok: shotLen <= 25 },
    { label: `正文 ${sceneLen} 字（建议 80–200）`, ok: sceneLen >= 80 && sceneLen <= 200, soft: true },
    { label: `连接句 ${connLen} 字（建议 20–55）`, ok: connLen >= 20 && connLen <= 55, soft: true },
    { label: `建议 ${adviceLen} 字（≤35）`, ok: adviceLen <= 35, soft: true },
    { label: banned.length ? `出现禁用词：${banned.join('、')}` : '无禁用词', ok: banned.length === 0 },
  ];
}

function claimOk(it) {
  const c = it.claim;
  return c.personaEnough && c.burnoutEnough && c.typeOk && c.sceneOk && c.languageOk && c.swapOk;
}

function highlight(paragraph, shot) {
  const i = paragraph.indexOf(shot);
  if (i < 0) return esc(paragraph);
  return `${esc(paragraph.slice(0, i))}<mark>${esc(shot)}</mark>${esc(paragraph.slice(i + shot.length))}`;
}

function counts() {
  const out = { pass: 0, revise: 0, unreviewed: 0 };
  Object.keys(Source).forEach((k) => {
    const s = item(k).status;
    out[s] = (out[s] || 0) + 1;
  });
  return out;
}

function card(key) {
  const [pc, bc] = key.split('-');
  const p = PERSONAS[pc];
  const b = BURNOUTS[bc];
  const v = Source[key];
  const it = item(key);
  const st = STATUS[it.status] || STATUS.unreviewed;
  const c = it.claim;
  const checks = autoChecks(v);
  const scene = v.scene.split('\n\n').map((t) => `<p>${highlight(t, v.screenshot)}</p>`).join('');
  const ok = claimOk(it);

  return `
    <article class="item" data-key="${key}">
      <div class="item-head">
        <span class="combo-code">${key.replace('-', ' × ')}</span>
        <span class="names">${p.name} × ${b.name}</span>
        <span class="status ${st.cls}">${st.label}</span>
      </div>
      ${v.meta ? `<div class="meta mono">机关 ${v.meta.device} · 开头 ${v.meta.opening} · 收尾 ${v.meta.ending}</div>` : ''}

      <div class="scene">${scene}</div>

      <div class="fields">
        <div><div class="flabel">截图句</div><p class="shot">${esc(v.screenshot)}</p></div>
        <div><div class="flabel">连接句</div><p>${esc(v.connection)}</p></div>
        <div><div class="flabel">机制</div><p>${esc(v.explanation)}</p></div>
        <div><div class="flabel">建议</div><p>${esc(v.advice)}</p></div>
      </div>

      <ul class="checks">
        ${checks.map((x) => `<li class="${x.ok ? 'ok' : x.soft ? 'soft' : 'warn'}">${esc(x.label)}</li>`).join('')}
      </ul>

      <div class="claim">
        <div class="claim-title mono"><span>四门验收</span><span>A 证据 + B/C/D</span></div>
        <label class="inputline">人设证据（动作 1 / 2）
          <textarea data-claim="personaEvidence" rows="2" placeholder="例：裁掉空酒瓶；把自己挪回画面边上">${esc(c.personaEvidence)}</textarea>
        </label>
        <label class="tick"><input type="checkbox" data-claim="personaEnough" ${c.personaEnough ? 'checked' : ''}> 至少 1 条明确动作（最好 2 条）</label>

        <label class="inputline">内耗证据（动作 1 / 2）
          <textarea data-claim="burnoutEvidence" rows="2" placeholder="例：收杯子；拎垃圾；说“没事我顺手”">${esc(c.burnoutEvidence)}</textarea>
        </label>
        <label class="tick"><input type="checkbox" data-claim="burnoutEnough" ${c.burnoutEnough ? 'checked' : ''}> 至少 1 条明确动作（最好 2 条）</label>
        <label class="tick"><input type="checkbox" data-claim="typeOk" ${c.typeOk ? 'checked' : ''}> A 类型成立：其他类型不能合理解释</label>
        <label class="tick"><input type="checkbox" data-claim="sceneOk" ${c.sceneOk ? 'checked' : ''}> B 场景可信：没有连续三个证明动作，没有硬拼</label>
        <label class="tick"><input type="checkbox" data-claim="languageOk" ${c.languageOk ? 'checked' : ''}> C 语言自然：连接不总结、机制不诊断、有记得住的瞬间</label>
        <label class="tick"><input type="checkbox" data-claim="swapOk" ${c.swapOk ? 'checked' : ''}> D 组合不可互换：遮住类型能认出，换组不通</label>
      </div>

      <label class="inputline">机关
        <input data-field="device" value="${esc(it.device)}" placeholder="过度认真 / 否认 / 统计癖 / 突然关机…">
      </label>
      <label class="inputline">备注
        <textarea data-field="notes" rows="2" placeholder="要改哪里，改完是什么">${esc(it.notes)}</textarea>
      </label>

      <div class="verdict">
        <button class="pass" data-verdict="pass" ${ok ? '' : 'title="A 两维证据 + B/C/D 四门全过才能通过"'}>通过</button>
        <button class="revise" data-verdict="revise">需改</button>
        <button class="clear" data-verdict="clear">清空</button>
      </div>
    </article>
  `;
}

function render() {
  const c = counts();
  $('#summary').textContent = `通过 ${c.pass} · 需改 ${c.revise} · 未看 ${c.unreviewed}`;
  $$('#filters button').forEach((b) => b.classList.toggle('active', b.dataset.filter === filter));

  const keys = Object.keys(Source).filter((k) => filter === 'all' || item(k).status === filter);
  $('#list').innerHTML = keys.length
    ? keys.map(card).join('')
    : '<p class="mono" style="grid-column:1/-1;color:var(--muted)">这个筛选下没有内容。</p>';
}

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return Array.from(document.querySelectorAll(sel)); }

function exportReview() {
  const keys = Object.keys(Source);
  const c = counts();
  const payload = {
    exportedAt: new Date().toISOString(),
    source: 'site/js/data.js',
    total: keys.length,
    summary: c,
    items: keys.map((key) => {
      const [pc, bc] = key.split('-');
      const it = item(key);
      return {
        key,
        persona: PERSONAS[pc].name,
        burnout: BURNOUTS[bc].name,
        status: it.status,
        gates: {
          type: !!(it.claim.typeOk && it.claim.personaEnough && it.claim.burnoutEnough),
          scene: !!it.claim.sceneOk,
          language: !!it.claim.languageOk,
          swap: !!it.claim.swapOk,
        },
        claim: { ...it.claim },
        device: it.device,
        notes: it.notes,
        meta: Source[key].meta || null,
        auto: autoChecks(Source[key]),
      };
    }),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  a.href = URL.createObjectURL(blob);
  a.download = `copy-review-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$$('#filters button').forEach((btn) => {
  btn.addEventListener('click', () => {
    filter = btn.dataset.filter;
    render();
  });
});

$('#list').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-verdict]');
  if (!btn) return;
  const cardEl = btn.closest('.item');
  if (!cardEl) return;
  const it = item(cardEl.dataset.key);
  const verdict = btn.dataset.verdict;

  if (verdict === 'pass') {
    if (!claimOk(it)) {
      alert('A 两个维度的证据 + B/C/D 四门全过才能通过。');
      return;
    }
    it.status = 'pass';
  } else if (verdict === 'revise') {
    it.status = 'revise';
  } else {
    it.status = 'unreviewed';
  }
  persist();
  render();
});

$('#list').addEventListener('input', (e) => {
  const cardEl = e.target.closest('.item');
  if (!cardEl) return;
  const it = item(cardEl.dataset.key);

  if (e.target.matches('[data-field]')) {
    it[e.target.dataset.field] = e.target.value;
    persist();
  }

  if (e.target.matches('[data-claim]')) {
    const k = e.target.dataset.claim;
    if (e.target.type === 'checkbox') it.claim[k] = e.target.checked;
    else if (e.target.tagName === 'SELECT') it.claim[k] = Number(e.target.value);
    else it.claim[k] = e.target.value;
    persist();
    const btn = cardEl.querySelector('[data-verdict="pass"]');
    if (btn) btn.title = claimOk(it) ? '' : 'A 两维证据 + B/C/D 四门全过才能通过';
  }
});

$('#export').addEventListener('click', exportReview);

$('#blind').addEventListener('click', () => {
  const blind = document.body.classList.toggle('blind');
  $('#blind').textContent = blind ? '显示类型' : '遮住类型';
});

$('#reset').addEventListener('click', () => {
  if (!confirm('清空全部验收记录？这个操作不可撤销。')) return;
  store = {};
  localStorage.removeItem(REVIEW_KEY);
  render();
});

render();
