// Static fixtures reflect the existing probe result fields. No API requests.
// Tabler Outline paths, MIT; see web/licenses/Tabler-MIT.txt.
const paths = {
  check: '<path d="m5 12 4 4L19 6"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  warning: '<path d="m10.4 3.9-8 14A2 2 0 0 0 4.1 21h15.8a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.2 0M12 9v4m0 4h.01"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  http: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>';
const fixtures = {
  ok: { tone: 'success', icon: 'check', title: '连接可用', badge: '通', detail: '收到模型文本响应', elapsedMs: 2038, http: 200 },
  http: { tone: 'error', icon: 'x', title: '请求失败', badge: '不通', detail: 'HTTP 429', elapsedMs: 482, http: 429 },
  timeout: { tone: 'warning', icon: 'clock', title: '请求超时', badge: '超时', detail: '请求超时', elapsedMs: 20001, http: 0 },
  network: { tone: 'error', icon: 'x', title: '连接未完成', badge: '不通', detail: '请求未完成；请检查 Pi 配置和 Magpie 连接', elapsedMs: 146, http: 0 },
  empty: { tone: 'warning', icon: 'warning', title: '未收到有效内容', badge: '空响应', detail: 'HTTP 成功但无文本；可能需要更多输出 token', elapsedMs: 1084, http: 200 },
  invalid: { tone: 'warning', icon: 'warning', title: '响应异常', badge: '响应异常', detail: '响应格式异常或流未完整结束', elapsedMs: 5402, http: 200 },
  pending: { tone: 'active', icon: 'activity', title: '正在探测', badge: '探测中', detail: '正在请求模型，结果返回后自动更新。' },
  queued: { tone: 'neutral', icon: 'clock', title: '等待开始', badge: '等待中', detail: '等待并发名额，尚未发起请求。' },
};
let selected = 'ok';
const scheme = new URLSearchParams(location.search).get('scheme');
if (['a', 'b', 'c'].includes(scheme)) {
  document.body.dataset.scheme = scheme;
  document.querySelectorAll('[data-variant]').forEach(section => { section.hidden = section.dataset.variant !== scheme; });
}
document.querySelectorAll('nav a')[['a', 'b', 'c'].indexOf(scheme) + 1].setAttribute('aria-current', 'page');

function metrics(data) {
  if (data.elapsedMs === undefined) return '';
  return '<dl class="metrics"><div class="metric"><dt>' + icon('clock') + '耗时</dt><dd><span class="metric-value">' + data.elapsedMs.toLocaleString('en-US') + '</span><span class="metric-unit">ms</span></dd></div><div class="metric"><dt>' + icon('http') + 'HTTP</dt><dd><span class="metric-value' + (data.http ? '' : ' metric-empty') + '">' + (data.http || '未收到') + '</span></dd></div></dl>';
}
function result(variant, data) {
  if (variant === 'c') return '<p class="compact-label">探测结果</p><p class="message" data-pending="' + (data.elapsedMs === undefined) + '">' + data.detail + '</p>' + metrics(data);
  return '<div class="' + (variant === 'a' ? 'result-summary' : 'centered') + '"><span class="status-icon">' + icon(data.icon) + '</span><div class="summary-copy"><p class="outcome-title">' + data.title + '</p><p class="message">' + data.detail + '</p></div></div>' + metrics(data);
}
function render() {
  const data = fixtures[selected];
  document.querySelectorAll('[data-state]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.state === selected)));
  document.querySelectorAll('[data-variant]').forEach(section => {
    const variant = section.dataset.variant;
    const stage = section.querySelector('.stage');
    stage.innerHTML = '<article class="dialog variant-' + variant + '" data-tone="' + data.tone + '" aria-label="方案 ' + variant.toUpperCase() + ' 探测结果"><header><div class="title-row"><h3>OpenMinds</h3>' + (variant === 'c' ? '<span class="outcome-badge">' + icon(data.icon) + data.badge + '</span>' : '') + '</div><p class="model">openminds/gpt-6.1-sol</p><button type="button" class="close" aria-label="关闭结果样稿">' + icon('x') + '</button></header><div class="result-body">' + result(variant, data) + '</div></article><button type="button" class="reopen" hidden>重新打开结果</button>';
    const dialog = stage.querySelector('.dialog');
    const reopen = stage.querySelector('.reopen');
    function close() { dialog.hidden = true; reopen.hidden = false; reopen.focus(); }
    stage.querySelector('.close').addEventListener('click', close);
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    reopen.addEventListener('click', () => { reopen.hidden = true; dialog.hidden = false; dialog.querySelector('.close').focus(); });
  });
}
document.querySelectorAll('[data-state]').forEach(button => button.addEventListener('click', () => { selected = button.dataset.state; render(); }));
render();
