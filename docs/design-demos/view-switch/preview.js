const params = new URLSearchParams(location.search);
const density = params.get('scheme') === 'density';
const options = density ? [['cards', '舒适'], ['compact', '紧凑']] : [['cards', '卡片'], ['list', '列表']];
// Tabler Outline fingerprint, MIT; see web/licenses/Tabler-MIT.txt.
const fingerprintIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M18.9 7a8 8 0 0 1 1.1 5v1a6 6 0 0 0 .8 3M8 11a4 4 0 0 1 8 0v1a10 10 0 0 0 2 6M12 11v2a14 14 0 0 0 2.5 8M8 15a18 18 0 0 0 1.8 6M4.9 19a22 22 0 0 1 -.9 -7v-1a8 8 0 0 1 12 -6.95"/></svg>';
const icon = name => name === 'fingerprint' ? fingerprintIcon : '<svg aria-hidden="true"><use href="../probe-progress/icons.svg#' + name + '"/></svg>';
const samples = [
  ['AgentRouter', 'router.example', 'gpt-6-astra', 'openai.svg', 4, 'ok', '821'],
  ['AnyGemini', 'gemini.example', 'gemini-3-pro', 'gemini-color.svg', 3, 'ok', '1,205'],
  ['AnyRouter', 'any.example', 'claude-sonnet-4-5', 'claude-color.svg', 6, 'ok', '2,033'],
  ['Bitwise', 'bitwise.example', 'deepseek-v3.2', 'deepseek-color.svg', 2, 'timeout', '20,002'],
  ['Chat', 'chat.example', 'gpt-6.2-sol', 'openai.svg', 3, 'ok', '954'],
  ['CodeArts', 'code.example', 'glm-4.7', 'zai.svg', 2, 'ok', '1,482'],
  ['Jarvis', 'jarvis.example', 'claude-opus-4-5', 'claude-color.svg', 4, '', ''],
  ['Muse', 'muse.example', 'muse-spark', 'muse-color.svg', 2, '', ''],
];
document.querySelector('#scheme-title').textContent = density ? 'A · 舒适 / 紧凑：只调信息密度' : 'B · 卡片 / 列表：图标切换（已选）';
document.querySelector('#scheme-description').textContent = density
  ? '优点：保留双行信息和全部操作，熟悉、改动小。取舍：只减少留白，跨服务商比较仍要逐张看。适合日常逐个操作。'
  : '优点：列表按列对齐模型、耗时与状态，同屏容纳更多服务商。取舍：需要维护两种布局；窄屏退回堆叠展示。适合批量探测后的对比。';
document.querySelectorAll('nav a')[density ? 0 : 1].setAttribute('aria-current', 'page');
document.querySelector('.chevron').innerHTML = icon('chevron');
document.querySelector('.search-settings').innerHTML = icon('settings');
document.querySelector('.activity-icon').innerHTML = icon('activity');
document.querySelector('.refresh-icon').innerHTML = icon('refresh');
document.querySelector('.settings-icon').innerHTML = icon('settings');
document.querySelector('.logs-icon').innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 5h8M13 9h5M13 15h8M13 19h5M3 5h6v6H3zM3 15h6v6H3z"/></svg>';
document.querySelector('.success-count').innerHTML = icon('check') + '5';
document.querySelector('.failure-count').innerHTML = icon('x') + '1';
document.querySelector('.waiting-count').innerHTML = icon('circle') + '2';
document.querySelector('#providers').innerHTML = samples.map(([name, host, model, logo, count, status, latency]) => `
  <article class="provider" aria-label="${name}">
    <img class="logo" src="../../../web/src/assets/model-logos/${logo}" alt="">
    <div class="identity"><h2>${name}</h2><span class="website">${host}</span></div>
    <div class="model-cell"><span class="model-selector"><span class="model-tag">${model}</span><span class="model-selector-count">${count}</span>${icon('chevron')}</span></div>
    <span class="latency">${latency ? latency + ' ms' : ''}</span>
    <div class="status-cell">${status ? '<span class="status" data-status="' + status + '">' + icon(status === 'ok' ? 'check' : 'x') + (status === 'ok' ? '通' : '超时') + '</span>' : ''}</div>
    <div class="actions">${['fingerprint', 'code', 'activity'].map((action, i) => '<span class="action ' + action + '" aria-label="' + ['指纹检查', '请求', '探测'][i] + '">' + icon(action) + '</span>').join('')}</div>
  </article>`).join('');
const control = document.querySelector('#view-switch');
// Tabler Outline 3.59.0, MIT; see web/licenses/Tabler-MIT.txt.
const viewIcons = {
  cards: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -12M14 6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2l0 -6"/></svg>',
  list: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l11 0M9 12l11 0M9 18l11 0M5 6l0 .01M5 12l0 .01M5 18l0 .01"/></svg>',
};
control.classList.toggle('icon-only', !density);
control.innerHTML = options.map(([value, label]) => '<button type="button" data-view="' + value + '" aria-label="' + label + (density ? '' : '视图') + '" aria-pressed="false">' + (density ? label : viewIcons[value]) + '</button>').join('');
const tip = document.querySelector('#view-tooltip');
function showTip(event) {
  const button = event.target.closest('.icon-only button');
  if (!button) return;
  tip.textContent = button.getAttribute('aria-label'); tip.hidden = false;
  const box = button.getBoundingClientRect();
  tip.style.top = Math.max(8, box.top - tip.offsetHeight - 6) + 'px';
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, box.left + (box.width - tip.offsetWidth) / 2)) + 'px';
}
control.addEventListener('pointerover', showTip);
control.addEventListener('focusin', showTip);
control.addEventListener('pointerleave', () => tip.hidden = true);
control.addEventListener('focusout', () => tip.hidden = true);
document.addEventListener('scroll', () => tip.hidden = true, true);
window.addEventListener('resize', () => tip.hidden = true);
function select(view) {
  document.body.dataset.view = view;
  for (const button of control.children) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  const url = new URL(location);
  url.searchParams.set('view', view);
  history.replaceState(null, '', url);
}
control.addEventListener('click', event => { const button = event.target.closest('button'); if (button) select(button.dataset.view); tip.hidden = true; });
control.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...control.children];
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (buttons.indexOf(document.activeElement) + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[index].focus();
});
select(options.some(([value]) => value === params.get('view')) ? params.get('view') : 'cards');
