// Static fixtures only. Tabler Outline paths are MIT, see web/licenses/Tabler-MIT.txt.
const paths = {
  check: '<path d="m5 12 4 4L19 6"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  warning: '<path d="m10.4 3.9-8 14A2 2 0 0 0 4.1 21h15.8a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.2 0M12 9v4m0 4h.01"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  http: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>',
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
const layout = new URLSearchParams(location.search).get('layout');
if (['d', 'e', 'f'].includes(layout)) {
  document.body.dataset.only = layout;
  document.querySelectorAll('section[data-layout]').forEach(section => { section.hidden = section.dataset.layout !== layout; });
}
document.querySelectorAll('nav a')[['d', 'e', 'f'].indexOf(layout) + 1].setAttribute('aria-current', 'page');
const closeButton = '<button type="button" class="close" aria-label="关闭结果样稿">' + icon('x') + '</button>';
const model = 'openminds/gpt-6.1-sol';
function metricRows(data, className) {
  if (data.elapsedMs === undefined) return '';
  return '<div class="' + className + '"><dt>' + icon('clock') + '耗时</dt><dd><span class="fact-number">' + data.elapsedMs.toLocaleString('en-US') + '</span><span class="fact-unit">ms</span></dd></div><div class="' + className + '"><dt>' + icon('http') + 'HTTP</dt><dd><span class="' + (data.http ? 'fact-number' : 'fact-missing') + '">' + (data.http || '未收到') + '</span></dd></div>';
}
function body(variant, data) {
  if (variant === 'd') return '<dl class="facts-grid" data-pending="' + (data.elapsedMs === undefined) + '"><div class="fact fact-status"><dt>' + icon(data.icon) + '状态</dt><dd>' + data.badge + '</dd></div>' + metricRows(data, 'fact') + '</dl><div class="result-explanation">' + icon('info') + '<p class="detail-copy">' + data.detail + '</p></div>';
  return '<dl class="checklist"><div class="checklist-row"><dt>' + icon('activity') + '探测状态</dt><dd><span class="checklist-status">' + icon(data.icon) + data.title + '</span></dd></div>' + metricRows(data, 'checklist-row') + '</dl>' + (data.detail.trim() === data.title ? '' : '<div class="result-explanation">' + icon('info') + '<p class="detail-copy">' + data.detail + '</p></div>');
}
function render(state) {
  const data = fixtures[state];
  document.querySelectorAll('[data-state]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.state === state)));
  document.querySelectorAll('section[data-layout]').forEach(section => {
    const variant = section.dataset.layout;
    const stage = section.querySelector('.stage');
    if (variant === 'f') {
      stage.innerHTML = '<div class="context-card tone-surface" data-tone="' + data.tone + '"><div class="context-identity"><p class="context-name">OpenMinds</p><p class="context-model">gpt-6.1-sol</p></div><button type="button" class="context-trigger" aria-expanded="true" aria-controls="anchored-result" aria-label="查看探测结果">' + icon(data.icon) + data.badge + '</button></div><article id="anchored-result" class="anchored-result tone-surface" data-tone="' + data.tone + '" aria-label="探测结果浮层样稿"><p class="anchored-title">' + icon(data.icon) + data.title + '</p><p class="anchored-model">' + model + '</p><p class="detail-copy">' + data.detail + '</p>' + (data.elapsedMs === undefined ? '' : '<dl class="inline-facts">' + metricRows(data, '') + '</dl>') + closeButton + '</article>';
      const trigger = stage.querySelector('.context-trigger');
      const popup = stage.querySelector('.anchored-result');
      function close() { popup.hidden = true; trigger.setAttribute('aria-expanded', 'false'); trigger.focus({ preventScroll: true }); }
      trigger.addEventListener('click', () => { popup.hidden = !popup.hidden; trigger.setAttribute('aria-expanded', String(!popup.hidden)); if (!popup.hidden) popup.querySelector('.close').focus({ preventScroll: true }); });
      popup.querySelector('.close').addEventListener('click', close);
      stage.onkeydown = event => { if (event.key === 'Escape' && !popup.hidden) close(); };
      return;
    }
    stage.innerHTML = '<article class="dialog variant-' + variant + '" data-tone="' + data.tone + '" aria-label="方案 ' + variant.toUpperCase() + ' 探测结果样稿"><header><h3>OpenMinds</h3><p class="model">' + model + '</p>' + closeButton + '</header><div class="alternative-body">' + body(variant, data) + '</div></article><button type="button" class="reopen" hidden>重新打开结果</button>';
    const dialog = stage.querySelector('.dialog');
    const reopen = stage.querySelector('.reopen');
    function close() { dialog.hidden = true; reopen.hidden = false; reopen.focus({ preventScroll: true }); }
    dialog.querySelector('.close').addEventListener('click', close);
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    reopen.addEventListener('click', () => { reopen.hidden = true; dialog.hidden = false; dialog.querySelector('.close').focus({ preventScroll: true }); });
  });
}
document.querySelectorAll('[data-state]').forEach(button => button.addEventListener('click', () => render(button.dataset.state)));
document.addEventListener('pointerdown', event => {
  const popup = document.querySelector('.anchored-result');
  const trigger = document.querySelector('.context-trigger');
  if (popup && !popup.hidden && !popup.contains(event.target) && !trigger.contains(event.target) && !event.target.closest('.scenarios')) { popup.hidden = true; trigger.setAttribute('aria-expanded', 'false'); }
});
render('ok');
