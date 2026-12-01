const config = window.PF_CONFIG || {};
if (config.merchantName && config.supportText) document.getElementById('supportInfo').textContent = `维护者：${config.merchantName}。联系：${config.supportText}`;
document.getElementById('clearLocal').addEventListener('click', () => {
  if (!confirm('清除本机草稿、登录和结果缓存？未同步答案无法恢复，服务器记录不受影响。')) return;
  try {
    Object.keys(localStorage).filter((key) => key.startsWith('pf_')).forEach((key) => localStorage.removeItem(key));
    document.getElementById('clearStatus').textContent = '本机测试数据已清除。凭兑换码可恢复已同步记录。';
  } catch { document.getElementById('clearStatus').textContent = '浏览器阻止了清除操作，请在浏览器设置中清除本站数据。'; }
});
