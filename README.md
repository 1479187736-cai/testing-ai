# 内耗档案室 · 移动端 H5

「你的线上人设，是靠哪种内耗撑起来的？」：16 题 → 服务端评分 → 结果档案 → 1080×1440 分享卡。

仓库：https://github.com/1479187736-cai/testing-ai  
命名与迁移记录见 [rename.md](rename.md)。

## 现在的架构

```
site/                 Worker testing-ai 静态资源（连 Git 自动构建）
  shared/quiz.json    题库唯一来源，前端与 Worker 共用
  js/config.js        生产 API 地址（已指向 testing-ai-api）
  js/copy-candidate.js v4 快照（只有 &candidate=1 加载；data.js 是 live）
  review.html         16 组文案的内部验收页
16篇文案/skill_v3.md  候选稿完整过程：登记表 / 正文 / 截图句 / 连接句 / 横向审查
16篇文案/skill_v4.md  v4：8 重写/减动作 + 4 线改 + 4 不动；盲测 16/16
16篇文案/claim_review_v3.md  三问复核：6 篇认领不通过 / 4 篇截图待换 / 6 篇通过
skills/personality-quiz-editor/SKILL.md  验收标准（四门 + 八类型证据卡）
worker/               Cloudflare Workers（testing-ai-api）
  src/index.js        路由 / CORS / 鉴权 / 限流
  src/store.js        D1 读写
  src/scoring.js      评分（纯函数）
  migrations/         D1 建表
  wrangler.toml       Worker 名 / D1 绑定 / 变量
```

生产：**`testing-ai` 托管静态站 + `testing-ai-api` 提供 API + D1 存兑换码/授权/答题记录**，都跑在 Cloudflare，没有 Node 常驻进程。

## 本地运行

需要 **Node 24+**（Wrangler 4 要求 ≥22.12；Node 22 需要额外 flag，建议直接用 24）。

```powershell
# 1) API
cd worker
copy .dev.vars.example .dev.vars
npm install
npx wrangler d1 migrations apply DB --local
npm run dev

# 2) 静态站（另开一个终端）
cd site
python -m http.server 5173
```

打开 `http://127.0.0.1:5173`。

`npm run dev` 会先执行 `predev`，把 `site/shared/quiz.json` 同步到 `worker/src/quiz.json` 再启动 Wrangler；也可以手动 `npm run sync`。

- 本地 `site/js/config.js` 会自动把 API 指到 `http://127.0.0.1:8787`
- Worker 的 `ALLOWED_ORIGINS` 已包含 `http://127.0.0.1:5173` 和 `http://localhost:5173`
- `worker/.dev.vars` 默认 `ADMIN_TOKEN=dev-admin`，仅本地
- 本地 D1 数据在 `worker/.wrangler/`，删掉即可重置
- `npm run dev` 会先执行 `npm run sync`，把 `site/shared/quiz.json` 同步到 `worker/src/quiz.json`

## 生产部署（两个 Worker + D1）

```powershell
cd worker
npx wrangler login

# 1) 建 D1（已完成：database_id 已写入 wrangler.toml）
#    换新库时才执行：npx wrangler d1 create testing-ai
# 2) 建表（已完成，0001_init.sql 已应用到远程库）
npx wrangler d1 migrations apply DB --remote

# 3) 两个密钥（已完成；CODE_PEPPER 上线后永不更换）
npx wrangler secret put CODE_PEPPER
npx wrangler secret put ADMIN_TOKEN

# 4) 把静态站域名写进 wrangler.toml 的 ALLOWED_ORIGINS，然后部署
npm run deploy
```

`npm run deploy` 会先执行 `predeploy` 同步题库，再 `wrangler deploy`。也可以手动 `npm run sync && npx wrangler deploy`。

### API 的 Git 自动部署（Workers Builds）

`testing-ai-api` 已接 Workers Builds：**push 到 `main` 就自动构建部署**，不用再手动 `wrangler deploy`。

| 设置 | 值 |
|---|---|
| 仓库 / 分支 | `1479187736-cai/testing-ai` / `main` |
| Root directory | `worker` |
| Build command | `npm ci` |
| Deploy command | `npm run deploy`（同步 quiz.json 后 `wrangler deploy`） |
| Previews | 关闭（预览分支不共用生产 D1） |

配置存在 Cloudflare 侧（不在仓库里），改设置看 Workers & Pages → `testing-ai-api` → Settings → Build。
构建日志同样在那一页；**构建失败不会影响线上版本**（继续跑上一个成功的版本）。

**构建令牌**：Cloudflare 侧名为 `testing-ai-api deploys`，底层是 user token `testing-ai`（「编辑 Cloudflare Workers」模板）。
**删掉它会立刻导致所有构建失败**（报 `build token deleted or rolled`），要换就先用 `POST /accounts/{id}/builds/tokens` 注册新令牌再 `PATCH` 配置。
临时用来配置 Builds 的 `Workers Builds Configuration` 令牌可以随时删除，不影响 CI。

部署 Worker 后会得到一个 `https://testing-ai-api.<subdomain>.workers.dev` 地址（当前：`https://testing-ai-api.acai147918.workers.dev`）。

1. 把地址填到 `site/js/config.js` 的 `apiBase`（生产分支，已填好）。
2. 静态站由 Worker `testing-ai` 托管（连 Git 自动构建，源目录 `site`），也可以手动：
   ```powershell
   npx wrangler deploy --assets site
   ```
3. 把静态站的正式域名加进 `wrangler.toml` 的 `ALLOWED_ORIGINS`（多个用逗号分隔），再 `npm run deploy` 一次。
4. 打开静态站域名，用下面的管理接口生成一个码，走一遍兑换。

### 生成兑换码

```powershell
$body = '{"count":1,"maxRuns":1,"orderNo":"XHS-20261130-001"}'
Invoke-RestMethod -Method Post `
  -Uri "https://<worker>/api/admin/codes" `
  -Headers @{ "X-Admin-Token" = "<ADMIN_TOKEN>" } `
  -ContentType "application/json" -Body $body
```

返回里的 `code` 是明文，只显示这一次；数据库只存 `sha256(pepper + code)`。丢失就停用重发。

### 重要配置

| 变量 | 说明 |
|---|---|
| `CODE_PEPPER` | 32+ 随机字符；**上线后不能换**，换了所有已发码失效 |
| `ADMIN_TOKEN` | 管理接口凭证，可轮换 |
| `ALLOWED_ORIGINS` | 静态站正式域名（+ 本地调试域名），逗号分隔；不配就会 CORS 失败 |
| `worker/wrangler.toml` `database_id` | `wrangler d1 create` 返回的 ID |

## 兑换码规则

| 场景 | 行为 |
|---|---|
| 一码一单 | 每笔订单独立码，`max_runs` 默认 1，可 1–10 |
| 验证 | `POST /api/redeem`，只存 hash；明文只在生成时显示 |
| 授权 | 256-bit token，只存 hash；`/api/me` 返回剩余次数、activeRun、结果 |
| 中断 | 进度存 D1，重新进入续答，不扣次数 |
| 完答 | 完成时才计 1 次；只开不答不扣 |
| 用尽 | 只能回看，重测需重新购买 |
| 清缓存/换设备 | 重新输入同一个码恢复结果（不绑设备，1.99 的取舍） |
| 停用 | 不能兑换/开始，已出结果仍可回看 |

“订单 → 码”的自动对接不在这个仓库里（小红书没有开放订单 API）：现在由管理端按订单生成，或由你们的发货系统调 `POST /api/admin/codes`。

## 16 组文案：v4 已写入 + 验收门

**`site/js/data.js` 已写入 v4 的 16 组；默认页面直接使用。**

用 `personality-quiz-editor` 重写的 16 组已写入 `site/js/data.js`；同一版快照在 `site/js/copy-candidate.js`；完整过程在 `16篇文案/skill_v4.md`（v3 过程仍保留在 `skill_v3.md`）。

内部验收页 `site/review.html`（`noindex`，不在产品里链接）默认读取 `data.js` 的 v4，顶部标 `LIVE v4 · FINAL GATE`；可以先“遮住类型”读正文，再填两维证据。

**验收顺序：先四门，后卫生检查。**

1. **A 类型成立**：两个维度各至少 1 条明确动作证据（最好 2 条）；其他类型不能合理解释；不能证明就候选，不硬凑 16 组。
2. **B 场景可信**：没有连续三个“刚好证明人格”的动作；无机械噪声；不硬拼第二场景；不每篇都手机/动态/评论/点赞。
3. **C 语言自然（含传播力）**：连接不每篇总结；机制不诊断；没有反复“你把…当成…/你不是…而是…/…才是…”；每篇至少一个记得住的瞬间，截图句独立成立。
4. **D 组合不可互换**：遮住类型能认出；换给相邻组合不通。

四门全过才进最终库。字数、逐字、禁用词只负责排错。

**v4 已执行**：8 篇重写/减动作（J×T、J×O、M×T、M×O、G×C、G×O、G×T、F×P）+ 4 篇线改（J×P、M×P、G×P、F×C）+ 4 篇不动（J×C、M×C、F×T、F×O）。v4 已写入 `data.js`；`copy-candidate.js` 是同一版快照。

盲测：**类型 16/16 完全猜对**（初版 12/16，补强 M×T、M×C、G×T、F×C 后 16/16）；**截图独立成立 15/16**（目标 10/16）；“会想发”6/16，未到 10，是下一轮的主要缺口。逐篇见 `16篇文案/skill_v4.md`。

流程：

1. 打开验收页，先点“遮住类型”，读正文，猜是哪两组。
2. 填人设证据、内耗证据（各至少 1 条明确动作，最好 2 条），勾“至少 1 条明确动作”；再勾 A/B/C/D 四门。
3. 四门全过才能点“通过”；否则“需改”并写备注。
4. 点“导出验收结果”，得到 `copy-review-*.json`。
5. **只把 `status: "pass"` 的组合替换进 `RESULTS`**；未通过的标“需改”；需要回滚时用 `copy-candidate.js` 的 v4 快照。不要整组覆盖。

单组预览：`data.js` 已生效，直接用 `?preview=result&p=J&b=T&e=70&d=60`（卡片同理 `preview=card`）；`&candidate=1` 只是同一版快照。

字段结构：

```js
{
  scene: '两段生活抓包，\\n\\n 分段',
  screenshot: '必须逐字出自 scene，≤25 字',
  connection: '点破线上/私下如何同时存在',
  explanation: '机制，不诊断',
  advice: '朋友口吻，一个今晚能做的动作'
}
```

## API

| Method | Path | 说明 |
|---|---|---|
| POST | `/api/redeem` | `{code}` → token + 授权状态 + 已出结果 |
| GET | `/api/me` | Bearer token → 剩余次数、activeRun、result |
| POST | `/api/runs` | 开始或继续；次数用完 409 + 已有结果 |
| PUT | `/api/runs/:id/progress` | `{index, answers}`，换设备续答 |
| POST | `/api/runs/:id/complete` | `{answers}`，服务端评分并锁定 |
| POST | `/api/admin/codes` | `X-Admin-Token`，生成码（明文只返回一次） |
| GET | `/api/admin/codes` | 列表（只显示后四位） |
| POST | `/api/admin/codes/:id/disable` | 停用 |

## 评分

- 类型分：每题选中项对应类型 +1，最高分为主类型
- 并列：2 分行为次数 → 最后一次题号 → J→M→G→F / T→P→C→O，最终只出一个
- E / D：题组强度总分 ÷ 16 × 100，四舍五入
- G = |E − D|；方向阈值 20；档位 0–19 / 20–39 / 40–59 / 60–79 / 80–100
- Worker 启动时校验题库：每组 8 题、每类型 2×0 / 4×1 / 2×2；不满足直接失败

## 测试

```powershell
# 先确保 worker 在 8787 跑着
node worker/test.mjs
```

覆盖 18 项：健康检查、管理鉴权、无效码、兑换、me、开始、续答、完答、次数用尽、同码恢复、幂等、并列单选、maxRuns=2、停用、参数校验、CORS、限流。

打线上时指定地址和管理 token；线上会跳过「伪造 CF-Connecting-IP 触发限流」那一项（Cloudflare 拒绝伪造该头），而且每轮会真实消耗兑换 10 次 / 5 分钟的限流配额，连跑两轮会撞 429：

```powershell
$env:API_URL = 'https://testing-ai-api.acai147918.workers.dev'
$env:ADMIN_TOKEN = '<ADMIN_TOKEN>'
node worker/test.mjs
```

浏览器端到端（静态站 5173 + Worker 8787 + Chrome 9222）：

```powershell
node site/tools/flow2.mjs
```

会走：生成码 → 兑换 → 16 题 → 结果 → 刷新 → 清缓存同码恢复 → 卡片 1080×1440。

## 安全

- 兑换码 hash + pepper；token hash；管理员 token constant-time 比较
- D1 限流：兑换 10 次 / 5 分钟 / IP；管理 60 次 / 分钟
- CORS 只允许配置的静态站域名
- 所有评分/次数/结果在 Worker 里算，前端改不了
- 安全响应头 `nosniff`、`Referrer-Policy`、`X-Frame-Options`
- 生产用 `wrangler secret`，不把密钥写进 `wrangler.toml`

## 已知边界

- 码会被转发：一码可在多设备回看，这是 1.99 客单价的取舍；要更强控制再加设备绑定/登录
- 文案：16 组 v4 已写入 `data.js`；盲测类型 16/16，截图独立 15/16，“会想发”6/16 仍是质量缺口
- 小红书订单自动对接需发货系统调管理接口
- PRD 与 `build/quiz_data.py` 还是旧题面；`site/shared/quiz.json` 现在是 H5 题库来源，重建 PRD 时同步一次
- 分享卡照片 CC BY 2.0（George M. Groutas），已在落地页与卡片署名；商用前可换自有/CC0 素材
