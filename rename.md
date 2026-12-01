# 命名与迁移记录（rename.md）

本文件只记录项目名称、路径、键名和部署形态的变化。使用说明看 [README.md](README.md)，版本变化看 [CHANGELOG.md](CHANGELOG.md)。

## 当前命名

| 对象 | 当前名称 |
|---|---|
| 产品名 | 内耗档案室 |
| 测试标题 | 你的线上人设，是靠哪种内耗撑起来的？ |
| 实际仓库名 | `testing-ai` |
| 仓库地址 | https://github.com/1479187736-cai/testing-ai |
| Worker | `burnout-archive-api` |
| D1 数据库 | `burnout-archive` |
| 结果页 | 线上人设档案 / FILE NO. |
| 分享卡 | 线上人设档案 / 1080×1440 |

## 改名与迁移表

| 旧 | 新 | 说明 |
|---|---|---|
| `server/`（Node + SQLite） | `worker/`（Cloudflare Workers + D1） | 生产不再常驻 Node；本地用 `wrangler dev` |
| `data/` 本地 SQLite | `worker/.wrangler/state` 本地 D1 | 旧数据目录已删除 |
| 根目录 `shared/quiz.json` | `site/shared/quiz.json` | Pages 直接托管；Worker 用 `npm run sync` 生成打包副本 |
| `worker/src/quiz.json` | 由 `site/shared/quiz.json` 生成 | 生成文件，gitignore |
| `pf_access_v1` / `pf_result_v1` | `pf_token_v2` / `pf_result_v2` | 旧 localStorage 键不再读取 |
| `server/.env` | `worker/.dev.vars` | 本地密钥；生产用 `wrangler secret` |
| `ALLOWED_ORIGINS` 本地 5173 | Pages 正式域名 + 本地调试域名 | 换域名时同步 |
| 建议仓库名 `burnout-archive` | 实际仓库 `testing-ai` | 2026-11-30 首次上传；Worker/D1 的绑定名不变 |
| `内耗档案室_H5.zip` / `_v2` / `_v3.x` | `内耗档案室_H5_v4.1.zip` | 发布包；gitignore，建议放 GitHub Releases |
| `copy-candidate.js`（候选） | `data.js`（live） | v4 的 16 组已写入 `data.js`；candidate 保留为同版快照/回滚 |
| 验收页 `CANDIDATE v4` | 验收页 `LIVE v4` | 验收页直接读取 `data.js` |
| 三项验收（类型/截图/真人感） | 四门验收（A 类型 / B 场景 / C 语言 / D 互换） | 见 `skills/personality-quiz-editor/SKILL.md` §0.1 |
| `README` 的 Node 部署段 | Pages + Workers + D1 | 见 README「生产部署」 |
| 16 组占位文案 | v4 定稿 | 8 重写/减动作 + 4 线改 + 4 不动 |

## 当前目录约定

```
site/                 Cloudflare Pages 静态站（live 文案在 site/js/data.js）
worker/               Cloudflare Workers + D1
16篇文案/              v3/v4 文案过程与四门复核
skills/               验收标准（四门 + 八类型证据卡）
build/                PRD/题库/文案检查脚本
```

## 改名时不要动的东西

- 16 个结果键：`J-T` … `F-O`，1:1，不改。
- 评分与 E/D/G 数值、档位、方向：不改。
- `site/shared/quiz.json` 的题目顺序与 type/intensity：不改；改题面时同步 `build/quiz_data.py` 与 PRD。
- `CODE_PEPPER`：上线后不换，换了所有已发码失效。

## 备注

- 实际 GitHub 仓库是 `testing-ai`，不要因为仓库名去改 Worker/D1 的绑定名；仓库改名时只更新本文件这一行。
- 如果以后把产品名从「内耗档案室」改成别的，先改 README、`site/js/data.js` 的 `CONFIG.siteName`、页面 `<title>`、分享卡标题和本文件，再改仓库名。
