/* 部署配置。
 * 本地：Pages 静态站跑在 5173，Worker 跑在 8787。
 * 生产：把 apiBase 改成 `wrangler deploy` 输出的 Worker 地址，
 *       并把 Pages 域名加进 Worker 的 ALLOWED_ORIGINS。
 * 这里不放任何兑换码、密钥或管理员 token。
 */
(function () {
  const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  window.PF_CONFIG = {
    apiBase: local
      ? 'http://127.0.0.1:8787'
      : 'https://burnout-archive-api.acai147918.workers.dev',
  };
})();
