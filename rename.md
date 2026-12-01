# 命名记录

产品：内耗档案室。仓库：`1479187736-cai/testing-ai`。

| 项目 | 旧名称 | 当前名称 |
|---|---|---|
| 后端目录 | `server/` | `worker/`（Workers + D1） |
| API Worker | `burnout-archive-api` | `testing-ai-api` |
| D1 数据库 | `burnout-archive` | `testing-ai`（ID 不变） |
| 静态站 | Worker `testing-ai` | Pages `testing-ai`（`testing-ai-e7b.pages.dev`） |
| 题库 | `shared/quiz.json` | `site/shared/quiz.json` |

静态站 Worker 已下线。以后改仓库名，不联动修改 Worker 名或 D1 绑定。

部署与使用见 [README](README.md)，版本变化见 [CHANGELOG](CHANGELOG.md)。
