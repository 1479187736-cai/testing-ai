# 内耗档案室

个人维护的娱乐性情境测试：16 题 → 固定规则评分 → 一组表达/应对倾向 → 示例故事和 1080 × 1440 结果卡。

**当前暂未开售。** 没有店铺、商品链接或公开客服，购买入口默认关闭。代码修复不代表小红书已批准个人主体经营、外链 H5 交付或笔记挂商品。不得将结果宣传为心理诊断或经过验证的准确率。

## 当前实现

- 题库 v2.1、文案 v5.0。两组各 8 题，按选项对应方向计票；并列情况会提示。
- E 是表达投入刻度，D 是私下消耗刻度，G = |E − D|。不是百分位或健康分；G 小可能两项都高，也可能都低。
- 默认一次码，管理端可发 1–10 次码。中断不扣次数，完成才扣；同码恢复已同步进度和结果。
- 未同步草稿保存在当前浏览器；跨设备冲突由用户选择。本机存储受隐私模式、清理缓存等影响。
- 每次开测保存题目和文案快照。升级前记录使用 v2.0/v4，不切换成新故事。
- 生产静态包只提供一份公开示例。完整结果随已授权的完成接口返回。内部审阅页和历史截图不发布。
- 这是公开源码的娱乐产品，不具备防复制能力，不是实时 AI 推理。

## 目录

| 路径 | 用途 |
|---|---|
| site/shared/quiz.json | 题库唯一编辑入口 |
| site/js/data.js | 完整文案编辑入口；构建仅发布 F-T 示例 |
| site/js/app.js | 兑换、答题、恢复、结果与卡片 |
| site/info.html | 使用、售后与隐私说明 |
| worker/src/ | Workers API、计分与 D1 读写 |
| worker/legacy/ | 历史题库和文案，不能删除 |
| worker/migrations/ | D1 结构迁移 |
| scripts/build-site.mjs | 生成 11 个文件的发布包 dist/ |
| tests/、worker/test*.mjs | 内容、浏览器、接口和版本回归 |
| tools/review/ | 内部文案审阅页，不发布 |
| build/、16篇文案/、docs/history/ | 历史材料，不是当前产品承诺 |

命名见 [rename.md](rename.md)。内容复检见 [docs/content-review-v5.md](docs/content-review-v5.md)，发码与上线见 [docs/operations.md](docs/operations.md)。

## 本地运行

使用 Node.js 24。终端一：

~~~powershell
cd worker
npm ci
Copy-Item .dev.vars.example .dev.vars
npm run db:local
npm run dev
~~~

已有自己的 .dev.vars 时不要覆盖。dev 会先同步题库和文案，再启动本地 D1/API。

终端二，从仓库根目录：

~~~powershell
npm ci
npm run build
npm run preview
~~~

打开 http://127.0.0.1:5173，API 为 http://127.0.0.1:8787。示例密钥只用于本地；不会自动配发兑换码，发码示例见运维文档。

## 检查

保持两个服务运行，在根目录执行：

~~~powershell
npm run test:content
npm run test:api
npm run test:regressions
npm run test:snapshots
npm run test:e2e
~~~

浏览器测试默认用本机 Microsoft Edge，也可设置 BROWSER_CHANNEL=chrome。回归、快照与浏览器测试会创建并清理测试码，仅允许本地地址。截图默认存 test-results/，可用 QA_OUTPUT 改目录。

本轮验证的是 **API 断连、页面资源仍可加载** 时的草稿恢复。没有 Service Worker；若完全断网导致网页本身无法加载，不承诺离线刷新也能打开。

## 部署顺序

1. 本地检查和审阅。
2. 备份生产 D1，先执行 0002 迁移，再部署 Worker。
3. Pages 构建命令设为 npm run build，输出目录设为 dist，不能继续直接发布 site/。
4. ALLOWED_ORIGINS、site/js/config.js、site/_headers 中的域名保持一致。
5. 用专用测试码做生产冒烟验收。

main 推送会触发生产自动部署。2026-12-01 已将 Pages 构建命令设为 npm run build、输出目录设为 dist，并在发布前完成 0002 迁移。生成 dist 或推送成功不等于线上部署成功；以 Cloudflare 的构建记录和生产验收结果为准。

CODE_PEPPER 用于码哈希和订单码重取，已发码后不可直接更换。ADMIN_TOKEN 保密并可轮换；所有密钥禁止放进前端或 Git。为兼容旧客户端，API 仍接受不带 revision 的请求；新客户端用 revision 检测进度冲突。

## 开售前待办

- 在商家后台核验个人主体、实际类目、测试服务、H5 交付和笔记商品卡准入，保留可核验答复，不能先作可售结论。
- 补齐获准商品、真实经营者、交付时效和售后联系渠道，再更新说明和开售配置。
- 确定数据保存/删除期限。当前测试版不会自动删除答题和订单记录，隐私页已明确。
- 找 5–10 位目标用户真实试用，记录题意误解、无法选择、故事不贴合等问题。脚本通过不替代真人验证。
- 1.99 元/次需核算平台费用、适用税费、退款、获客、售后和基础设施成本，尚无数据能保证利润。

历史“盲测 16/16”缺少足够可核验的原始记录，不用于对外宣传；旧文档仅为追溯保留。
