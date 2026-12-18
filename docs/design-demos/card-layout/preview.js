// Design-only fixtures. All probe, command and details interactions stay local.
const params = new URLSearchParams(location.search);
const layout = ['current', 'a', 'b'].includes(params.get('layout')) ? params.get('layout') : 'a';
document.body.dataset.layout = layout;
if (params.has('embed')) document.body.dataset.embed = '';
document.querySelector('[data-layout="' + layout + '"]')?.setAttribute('aria-current', 'page');
const logoLayout = ['plain', 'tile'].includes(params.get('logos')) ? params.get('logos') : '';
if (logoLayout) {
  document.body.dataset.logos = logoLayout;
  document.querySelector('.preview-header h1').textContent = logoLayout === 'plain' ? 'A · 独立品牌 Logo' : 'B · 浅底品牌图块';
  document.querySelector('.preview-header p').textContent = '切换 muse-web 的模型，查看 Logo 同步变化；全部为本地演示数据。';
  document.querySelector('nav').innerHTML = '<a href="preview.html?layout=a&logos=plain">A 独立 Logo</a><a href="preview.html?layout=a&logos=tile">B 浅底图块</a><a href="logos.html">Logo 对比</a>';
}
const logoExamples = {
  'muse-spark': ['muse-color.svg', 'Muse / Meta'],
  'gpt-4o': ['openai.svg', 'ChatGPT / OpenAI'],
  'claude-sonnet-4-5': ['claude-color.svg', 'Claude'],
  'gemini-3-pro': ['gemini-color.svg', 'Gemini'],
  'deepseek-v3.2': ['deepseek-color.svg', 'DeepSeek'],
  'glm-4.7': ['zai.svg', 'GLM / Z.ai'],
};
const samples = logoLayout ? [
  { name: 'muse-web', host: '', platform: '', models: ['muse-spark', 'gpt-4o', 'claude-sonnet-4-5', 'gemini-3-pro', 'deepseek-v3.2', 'glm-4.7', 'custom-model'], status: 'timeout', elapsed: 20002 },
  { name: 'openai-route', host: '', platform: '', models: ['gpt-4o'], status: '', elapsed: 0 },
  { name: 'claude-route', host: '', platform: '', models: ['claude-sonnet-4-5'], status: '', elapsed: 0 },
  { name: 'gemini-route', host: '', platform: '', models: ['gemini-3-pro'], status: '', elapsed: 0 },
  { name: 'deepseek-route', host: '', platform: '', models: ['deepseek-v3.2'], status: '', elapsed: 0 },
  { name: 'glm-route', host: '', platform: '', models: ['glm-4.7'], status: '', elapsed: 0 },
] : [
  { name: 'Demo Alpha', host: 'alpha.example', platform: 'new-api', models: ['gpt-6-astra', 'gpt-6-astra-fast', 'gpt-6-astra-thinking'], status: 'ok', elapsed: 821 },
  { name: 'Demo / 全球推理服务 · 亚太备用入口', host: 'api.apac.inference-gateway.example', platform: 'sub2api', models: ['vendor/very-long-model-name-thinking-2026-12-preview', 'vendor/model-fast'], status: 'timeout', elapsed: 20000 },
  { name: 'Demo Gamma', host: 'gamma.example', platform: '', models: ['deepseek/flash'], status: '', elapsed: 0 },
  { name: 'route-delta', host: '', platform: '', models: ['gpt-6-astra', 'gpt-6-astra-mini'], status: '', elapsed: 0 },
];
let state = 'mixed';
const selected = samples.map(() => 0);
const expanded = new Set();
const outcomes = new Map();
const timers = new Map();
const icon = name => '<svg aria-hidden="true"><use href="../probe-progress/icons.svg#' + name + '"/></svg>';
const tooltip = document.querySelector('#tooltip');
const detail = document.querySelector('#detail');
const modelMenu = document.querySelector('#model-menu');
let menuTrigger = null;
let menuIndex = 0;
function positionMenu() {
  if (!modelMenu.matches(':popover-open') || !menuTrigger) return;
  const box = menuTrigger.getBoundingClientRect();
  modelMenu.style.setProperty('--anchor-width', box.width + 'px');
  modelMenu.style.maxHeight = Math.min(300, Math.max(innerHeight - box.bottom - 16, box.top - 16)) + 'px';
  modelMenu.style.left = Math.max(12, Math.min(box.left, innerWidth - modelMenu.offsetWidth - 12)) + 'px';
  modelMenu.style.top = (box.bottom + modelMenu.offsetHeight + 16 <= innerHeight ? box.bottom + 4 : Math.max(12, box.top - modelMenu.offsetHeight - 4)) + 'px';
}
function openMenu(button, index) {
  if (modelMenu.matches(':popover-open')) modelMenu.hidePopover();
  menuTrigger?.setAttribute('aria-expanded', 'false');
  menuTrigger = button;
  menuIndex = index;
  modelMenu.innerHTML = samples[index].models.map((name, modelIndex) => '<button class="model-menu-option" role="option" aria-selected="' + (selected[index] === modelIndex) + '" data-model-index="' + modelIndex + '"><span>' + name + '</span>' + icon('check') + '</button>').join('');
  modelMenu.style.setProperty('--anchor-width', button.getBoundingClientRect().width + 'px');
  modelMenu.showPopover();
  button.setAttribute('aria-expanded', 'true');
  positionMenu();
  modelMenu.querySelector('[aria-selected=true]').focus();
}
modelMenu.addEventListener('toggle', event => { if (event.newState === 'closed') menuTrigger?.setAttribute('aria-expanded', 'false'); });
modelMenu.addEventListener('click', event => {
  const option = event.target.closest('[data-model-index]');
  if (!option) return;
  selected[menuIndex] = Number(option.dataset.modelIndex);
  clearTimeout(timers.get(menuIndex)); timers.delete(menuIndex); outcomes.set(menuIndex, '');
  modelMenu.hidePopover(); render();
  document.querySelector('.card[data-index="' + menuIndex + '"] .model-selector').focus();
});
modelMenu.addEventListener('keydown', event => {
  const options = [...modelMenu.querySelectorAll('[role=option]')];
  let next = options.indexOf(document.activeElement);
  if (event.key === 'ArrowDown') next = (next + 1) % options.length;
  else if (event.key === 'ArrowUp') next = (next - 1 + options.length) % options.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = options.length - 1;
  else if (event.key === 'Escape') { modelMenu.hidePopover(); menuTrigger.focus(); return; }
  else if (event.key === 'Tab') { modelMenu.hidePopover(); menuTrigger.focus(); return; }
  else return;
  event.preventDefault(); options[next].focus();
});
window.addEventListener('resize', positionMenu);
document.addEventListener('scroll', event => { if (event.target !== modelMenu) positionMenu(); }, true);
function statusFor(index) {
  if (outcomes.has(index)) return outcomes.get(index);
  return state === 'idle' ? '' : state === 'pending' ? 'pending' : state === 'done' ? (index === 1 ? 'timeout' : 'ok') : samples[index].status;
}
function outcome(index) {
  const status = statusFor(index);
  if (!status) return '';
  const latency = status === 'pending' ? '' : '<span class="latency">' + (samples[index].elapsed || 936).toLocaleString() + ' ms</span>';
  const button = '<button class="status" data-status="' + status + '" data-action="status" aria-label="' + samples[index].name + ' 查看结果">' + icon(status === 'ok' ? 'check' : status === 'timeout' ? 'x' : 'circle') + (status === 'ok' ? '通' : status === 'timeout' ? '超时' : '探测中') + '</button>';
  return '<div class="outcome">' + (layout === 'b' ? button + latency : latency + button) + '</div>';
}
function actions(index) {
  return '<div class="actions">' + ['pencil', 'terminal', 'code', 'activity', 'power'].map((action, i) => {
    const label = ['编辑服务商', '终端命令', '请求代码', '探测', '启停服务商'][i];
    const unavailable = action === 'pencil' || action === 'power';
    const tip = unavailable ? label + '需在 Magpie 中操作' : label;
    const button = '<button class="action ' + action + '" data-action="' + action + '" aria-label="' + samples[index].name + ' ' + label + '" ' + (unavailable || statusFor(index) === 'pending' ? 'disabled' : '') + '>' + icon(action) + '</button>';
    return '<span ' + (unavailable ? 'class="unavailable" tabindex="0" aria-label="' + tip + '"' : '') + ' data-tip="' + tip + '">' + button + '</span>';
  }).join('') + '</div>';
}
function render() {
  if (modelMenu.matches(':popover-open')) modelMenu.hidePopover();
  tooltip.hidden = true;
  document.querySelector('.cards').innerHTML = samples.map((sample, index) => {
    const count = sample.models.length;
    const platform = sample.platform ? '<span class="platform ' + (sample.platform === 'sub2api' ? 'violet' : '') + '">' + sample.platform + '</span>' : '';
    const host = sample.host ? '<span class="website" tabindex="0" data-tip="https://' + sample.host + '">' + sample.host + '</span>' : '';
    const model = '<span class="model-tag">' + sample.models[selected[index]] + '</span>';
    const countControl = count > 1 ? '<button class="model-count" data-action="expand" aria-expanded="' + expanded.has(index) + '" aria-controls="models-' + index + '">' + count + ' 个模型' + icon('chevron') + '</button>' : '<span class="model-count">1 个模型</span>';
    const identity = '<div class="identity"><h2>' + sample.name + '</h2>' + platform + host + '</div>';
    const selector = count > 1 ? '<button class="model-selector" data-action="select" aria-haspopup="listbox" aria-label="' + sample.name + '：当前 ' + sample.models[selected[index]] + '，共 ' + count + ' 个模型" aria-expanded="false" aria-controls="model-menu" ' + (state === 'pending' || statusFor(index) === 'pending' ? 'disabled' : '') + '>' + model + '<span class="model-selector-count" aria-hidden="true">' + count + '</span>' + icon('chevron') + '</button>' : model;
    const modelLine = '<div class="model-line">' + (layout === 'a' ? selector : model + countControl) + '</div>';
    let body;
    if (layout === 'current') body = '<button class="expand" data-action="expand" aria-label="展开 ' + sample.name + ' 的模型" aria-expanded="' + expanded.has(index) + '" aria-controls="models-' + index + '">' + icon('chevron') + '</button><div class="current-info"><h2>' + sample.name + '</h2>' + model + ((host || platform) ? '<div class="current-meta">' + host + platform + '</div>' : '') + '<p class="model-count">' + count + ' 个匹配模型</p></div>' + outcome(index) + actions(index);
    else if (layout === 'a') {
      const logo = logoExamples[sample.models[selected[index]]];
      const logoMarkup = '<span class="model-logo">' + (logo ? '<img src="../../../web/src/assets/model-logos/' + logo[0] + '" alt="' + logo[1] + ' Logo" width="32" height="32">' : '') + '</span>';
      const info = '<div class="left-info">' + identity + modelLine + '</div>';
      body = (logoLayout ? '<div class="provider-summary">' + logoMarkup + info + '</div>' : info) + '<div class="right-controls">' + outcome(index) + actions(index) + '</div>';
    }
    else body = identity + modelLine + '<div class="card-footer">' + outcome(index) + actions(index) + '</div>';
    const options = '<div class="model-options" id="models-' + index + '" role="group" aria-label="' + sample.name + ' 的模型" ' + (expanded.has(index) ? '' : 'hidden') + '>' + sample.models.map((name, modelIndex) => '<label class="model-option"><input type="radio" name="model-' + index + '" value="' + modelIndex + '" ' + (selected[index] === modelIndex ? 'checked' : '') + '><span>' + name + '</span></label>').join('') + '</div>';
    return '<article class="card" data-index="' + index + '"><div class="card-inner">' + body + '</div>' + (layout === 'a' ? '' : options) + '</article>';
  }).join('');
}
document.querySelector('.cards').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const index = Number(button.closest('.card').dataset.index);
  const action = button.dataset.action;
  if (action === 'select') {
    openMenu(button, index);
  } else if (action === 'expand') {
    if (expanded.has(index)) expanded.delete(index); else expanded.add(index);
    render();
    document.querySelector('.card[data-index="' + index + '"] [data-action="expand"]').focus();
  } else if (action === 'activity') {
    outcomes.set(index, 'pending'); render();
    timers.set(index, setTimeout(() => { outcomes.set(index, 'ok'); timers.delete(index); render(); }, 900));
  } else {
    detail.querySelector('h2').textContent = action === 'status' ? '探测结果' : action === 'terminal' ? '终端命令' : '请求代码';
    detail.querySelector('p').textContent = samples[index].name + '\n' + samples[index].models[selected[index]] + '\n此处仅演示详情入口。';
    detail.showModal();
  }
});
document.querySelector('.cards').addEventListener('change', event => {
  if (!event.target.matches('input[type=radio]')) return;
  const index = Number(event.target.closest('.card').dataset.index);
  selected[index] = Number(event.target.value);
  clearTimeout(timers.get(index)); timers.delete(index); outcomes.set(index, '');
  render(); document.querySelector('.card[data-index="' + index + '"] input:checked').focus();
});
document.querySelectorAll('[data-state]').forEach(button => button.onclick = () => {
  state = button.dataset.state;
  timers.forEach(timer => clearTimeout(timer)); timers.clear(); outcomes.clear();
  document.querySelectorAll('[data-state]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  render();
});
function showTip(target) {
  tooltip.textContent = target.dataset.tip; tooltip.hidden = false;
  const box = target.getBoundingClientRect();
  tooltip.style.left = Math.max(12, Math.min(innerWidth - tooltip.offsetWidth - 12, box.x + (box.width - tooltip.offsetWidth) / 2)) + 'px';
  tooltip.style.top = Math.max(8, box.y - tooltip.offsetHeight - 6) + 'px';
}
document.addEventListener('pointerover', event => { const target = event.target.closest('[data-tip]'); if (target) showTip(target); else tooltip.hidden = true; });
document.addEventListener('focusin', event => { const target = event.target.closest('[data-tip]'); if (target) showTip(target); else tooltip.hidden = true; });
document.addEventListener('keydown', event => { if (event.key === 'Escape') tooltip.hidden = true; });
document.addEventListener('scroll', () => { tooltip.hidden = true; }, true);
detail.querySelector('button').onclick = () => detail.close();
render();
