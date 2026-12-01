/* 只填写公开资料。不得放入管理 token 或兑换码。正式开售前补齐三项资料。 */
(function () {
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  window.PF_CONFIG = {
    apiBase: local ? 'http://127.0.0.1:8787' : 'https://testing-ai-api.acai147918.workers.dev',
    salesEnabled: false,
    purchaseUrl: '',
    merchantName: '',
    supportText: '',
  };
})();
