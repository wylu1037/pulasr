// Use the production failure styles; no build, inference or credentials required.
const source = await fetch('../../../web/src/index.css').then(response => {
  if (!response.ok) throw new Error('无法读取错误提示样式');
  return response.text();
});
const style = document.createElement('style');
style.textContent = source.slice(source.indexOf('.fingerprint-error[data-slot='), source.indexOf('.request-code {'));
document.head.append(style);
// Tabler Outline 3.59.0, MIT; see web/licenses/Tabler-MIT.txt.
const fingerprint = '<svg viewBox="0 0 24 24"><path d="M18.9 7a8 8 0 0 1 1.1 5v1a6 6 0 0 0 .8 3M8 11a4 4 0 0 1 8 0v1a10 10 0 0 0 2 6M12 11v2a14 14 0 0 0 2.5 8M8 15a18 18 0 0 0 1.8 6M4.9 19a22 22 0 0 1 -.9 -7v-1a8 8 0 0 1 12 -6.95"/></svg>';
const fingerprintOff = '<svg viewBox="0 0 24 24"><path d="M18.9 7a8 8 0 0 1 1.1 5v1a6 6 0 0 0 .8 3M8 11c0 -.848 .264 -1.634 .713 -2.28m2.4 -1.621a4 4 0 0 1 4.887 3.901l0 1M12 12v1a14 14 0 0 0 2.5 8M8 15a18 18 0 0 0 1.8 6M4.9 19a22 22 0 0 1 -.9 -7v-1a8 8 0 0 1 1.854 -5.143m2.176 -1.825a8 8 0 0 1 7.97 .018M3 3l18 18"/></svg>';
for (const icon of document.querySelectorAll('.error-icon')) icon.innerHTML = fingerprintOff;
for (const icon of document.querySelectorAll('.retry-icon')) icon.innerHTML = fingerprint;
const messages = {
  failure: '指纹检查失败，请确认模型连接、协议及 lmfpd 是否支持该模型',
  timeout: '指纹检查超过 3 分钟，已停止',
  config: '当前模型使用自定义请求头，lmfpd 暂不支持此配置',
};
let selected = 'failure';
function updateMessages() {
  for (const message of document.querySelectorAll('[data-message]')) message.textContent = messages[selected];
  for (const button of document.querySelectorAll('[data-scenario]')) button.setAttribute('aria-pressed', String(button.dataset.scenario === selected));
}
for (const button of document.querySelectorAll('[data-scenario]')) button.addEventListener('click', () => {
  selected = button.dataset.scenario;
  updateMessages();
});
for (const button of document.querySelectorAll('[data-retry]')) button.addEventListener('click', () => {
  button.disabled = true;
  button.closest('article').dataset.retrying = 'true';
  button.querySelector('[data-retry-label]').textContent = '模拟检查中';
  setTimeout(() => {
    button.disabled = false;
    delete button.closest('article').dataset.retrying;
    button.querySelector('[data-retry-label]').textContent = '重新检查';
  }, 1200);
});
const scheme = new URLSearchParams(location.search).get('scheme');
if (scheme === 'a' || scheme === 'b') document.body.dataset.scheme = scheme;
document.querySelectorAll('nav a')[scheme === 'a' ? 1 : scheme === 'b' ? 2 : 0].setAttribute('aria-current', 'page');
updateMessages();
