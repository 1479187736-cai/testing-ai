# 命名与迁移记录

只记改名和迁移；使用看 [README](README.md)，版本看 [CHANGELOG](CHANGELOG.md)。

## 当前

- 产品：内耗档案室
- 测试：你的线上人设，是靠哪种内耗撑起来的？
- 仓库：https://github.com/1479187736-cai/testing-ai
- Worker：`testing-ai-api`（API）；静态站是 Pages 项目 `testing-ai`（`testing-ai-e7b.pages.dev`）
- D1：`testing-ai`（id `cde79e1b-32b9-4394-94b0-d2f15dc8ef0e`，原名 `burnout-archive`）

## 主要改名

| 旧 | 新 |
|---|---|
| `server/`（Node + SQLite） | `worker/`（Cloudflare Workers + D1） |
| `burnout-archive-api`（Worker） | `testing-ai-api`（API） |
| `burnout-archive`（D1 名） | `testing-ai`（id 不变，数据不动） |
| 静态站 Worker `testing-ai` | 已下线，只保留 Pages 项目 `testing-ai`（`testing-ai-e7b.pages.dev`） |
| `shared/quiz.json` | `site/shared/quiz.json` |
| `pf_access_v1` / `pf_result_v1` | `pf_token_v2` / `pf_result_v2` |
| `copy-candidate.js`（候选） | `data.js`（live v4） |
| 三项验收 | 四门验收 A/B/C/D |
| `内耗档案室_H5_v3.x.zip` | `内耗档案室_H5_v4.1.zip` |

## 不要动

- 16 个结果键 `J-T` … `F-O`，1:1。
- 评分、E/D/G、档位、方向。
- 题库顺序、type/intensity；改题面时同步 `build/quiz_data.py` 和 PRD。
- `CODE_PEPPER` 上线后不换。

## 备注

- 仓库名是 `testing-ai`；以后改名只改仓库，不改 Worker/D1 绑定名。
