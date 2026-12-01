# 运维与开售准备

更新：2026-12-01。当前为个人项目，暂未开售；生产版本以 Cloudflare 部署记录为准。

## 发码

本地 PowerShell 示例。生产用环境变量提供管理密钥，禁止放在网址、前端或截图中。

~~~powershell
$api = 'http://127.0.0.1:8787'
$adminHeaders = @{ 'X-Admin-Token' = 'dev-admin' }
$payload = @{ orderNo = 'LOCAL-ORDER-001'; count = 1; maxRuns = 1; note = '本地验收' } | ConvertTo-Json
$issued = Invoke-RestMethod "$api/api/admin/codes" -Method Post -Headers $adminHeaders -ContentType 'application/json' -Body $payload
$issued.codes
~~~

- count 为整数 1–50，maxRuns 为整数 1–10，一个订单只能发一张码。
- 同订单号、同额度重试返回同码，replayed=true，不增发权益。
- 额度不同、码停用或历史订单无法按新规则恢复：409 order_conflict。先查订单，不用新订单号绕过。
- 订单号保留大小写、去除首尾空格；正式交付使用平台稳定订单 ID。
- 无 orderNo 的随机码仅返回一次明文；不要用它做需要按订单补发的交付。
- 订单码可用同一 CODE_PEPPER 重取明文。数据库仅存码哈希和末四位。

查订单：

~~~powershell
Invoke-RestMethod "$api/api/admin/codes?orderNo=LOCAL-ORDER-001" -Headers $adminHeaders
~~~

交付须说明完整码、正式页面、次数、续答、交付时效和联系渠道。推荐手动输入兑换码，不把完整码放进公开笔记、评论或链接。同码共享额度、进度和结果，不是实名账号。

## 售后

| 反馈 | 排查 |
|---|---|
| 无效码 | 私下核对订单和完整码；末四位不是唯一身份凭证 |
| 没收到 | 核验订单后，用同订单号、同额度重取 |
| 中断 | 同码恢复同步记录；原浏览器可能有未同步草稿 |
| 次数没了 | 查询 completed；完成才扣次数，同码可能被他人使用 |
| 提交失败 | 保持页面，联网重试；失败本身不需再次购买 |
| 两处答案不同 | 用户选云端或本机，不在后台擅自覆盖 |
| 退款 | 以获准商品页与平台流程处理；没有自定义自动退款功能 |

停用不可通过当前 API 恢复：

~~~powershell
$codeId = $issued.codes[0].id
Invoke-RestMethod "$api/api/admin/codes/$codeId/disable" -Method Post -Headers $adminHeaders
~~~

停用后拒绝兑换、开测、保存和完成；已持有效登录仍可回看历史结果。停用不等于删除或退款。

## 删除和备份

先核实请求人与订单/兑换码的关系，不仅凭末四位删除。erase 删除码、登录凭证、所有测试和结果，API 无法撤销，不自动退款：

~~~powershell
$confirm = @{ confirmId = $codeId } | ConvertTo-Json
Invoke-RestMethod "$api/api/admin/codes/$codeId/erase" -Method Post -Headers $adminHeaders -ContentType 'application/json' -Body $confirm
~~~

备份含敏感信息，独立保管，不进 Git 或静态站。迁移前可在 worker/ 手工执行：

~~~powershell
npx wrangler d1 export DB --remote --output ../private-backup-before-upgrade.sql
~~~

本轮未读取或导出生产数据库。恢复先在独立测试库演练，核对关联和数量，不用旧备份直接覆盖生产新订单。备份周期与隐私承诺保持一致。

每天 UTC 03:17 清理超过 30 天未使用的登录凭证、超过 1 天的限流记录。不自动删除测试/结果/订单；开售前需确定期限并更新代码和隐私说明。

GET /api/admin/stats 只有累计开测和完答记录数，删除会影响统计；不是支付、独立用户、曝光或分享数据。card_download_click 只表示点击，不证明成功存入相册。

## 上线与回退

1. 备份；在 worker/ 运行 npm run db:remote，确认 0002 成功。
2. npm run deploy 会先同步题目/文案再部署 API。
3. Pages 使用根目录 npm run build、输出 dist；前端发布晚于 API。
4. 专用码验收兑换、续答、完成、回看和卡片；检查内部审阅与历史截图不可公开访问。
5. 故障优先回退前端或兼容 API，不删迁移列、不清空生产表，保留 worker/legacy。

密钥仅存 Cloudflare secrets/本地 .dev.vars，不用本地示例值上线。

## 个人项目和 1.99 元/次

尚无可核验准入结论，不能保证个人主体能卖。先在小红书商家后台确认：

- 主体与商品类目是否准入，测试/数字服务是否需要额外资质。
- 是否允许这个 H5 以兑换码交付，允许怎样展示/跳转。
- 笔记商品卡、时效、售后、费用和保证金有哪些要求。

保留具体规则链接、截图和答复日期后，再定方案。不以评论留联系方式、站外收款或模糊描述绕过审核。

每单贡献 = 1.99 − 平台及支付费用 − 退款损耗 − 获客 − 售后工时 − 基础设施 − 适用税费。固定规则评分没有逐次模型推理费，但其他成本不为零。无真实销量与成本数据，不预估可靠利润。

salesEnabled=true 还须有 merchantName、supportText、HTTPS purchaseUrl，构建会检查字段齐全。这不等于获准经营；info.html 中当前未开售、保存期限和售后内容也须一起更新。
