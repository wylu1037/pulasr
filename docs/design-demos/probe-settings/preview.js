// Static interaction study. Values remain in this page; no API requests.
// Tabler Outline SVG paths, MIT; see web/licenses/Tabler-MIT.txt.
const paths = {
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5 9-5M3 12l9 5 9-5M3 16l9 5 9-5"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const noMotion = () => reduced.matches || document.body.dataset.reduced === 'true';
const scheme = new URLSearchParams(location.search).get('scheme');
if (['a', 'b', 'c'].includes(scheme)) {
  document.body.dataset.scheme = scheme;
  document.querySelectorAll('[data-variant]').forEach(section => { section.hidden = section.dataset.variant !== scheme; });
}
document.querySelectorAll('nav a')[['a', 'b', 'c'].indexOf(scheme) + 1].setAttribute('aria-current', 'page');
for (const [id, key] of [['slow', 'slow'], ['reduce', 'reduced']]) document.getElementById(id).addEventListener('click', event => {
  const active = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed', String(active));
  document.body.dataset[key] = String(active);
  if (noMotion()) document.getAnimations().forEach(animation => animation.finish());
});
reduced.addEventListener('change', () => { if (noMotion()) document.getAnimations().forEach(animation => animation.finish()); });

function roll(element, value, animate = true) {
  const next = String(value);
  const previous = element.dataset.value;
  if (previous === next) return;
  element.dataset.value = next;
  element.replaceChildren();
  const direction = Number(next) > Number(previous) ? 1 : -1;
  [...next].forEach((character, index) => {
    const digit = document.createElement('span');
    digit.className = 'digit'; digit.dataset.dot = String(character === '.');
    const glyph = document.createElement('span'); glyph.className = 'glyph'; glyph.textContent = character; digit.append(glyph); element.append(digit);
    const old = previous?.[index - next.length + previous.length];
    if (!animate || noMotion() || previous === undefined || old === character) return;
    const options = { duration: document.body.dataset.slow === 'true' ? 2400 : 380, delay: index * 16, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' };
    glyph.animate([{ transform: `translateY(${direction * 105}%)`, opacity: .35 }, { transform: 'translateY(0)', opacity: 1 }], options);
    if (old !== undefined) {
      const outgoing = document.createElement('span'); outgoing.className = 'glyph outgoing'; outgoing.textContent = old; digit.append(outgoing);
      const animation = outgoing.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${-direction * 105}%)`, opacity: .2 }], options);
      animation.onfinish = () => outgoing.remove();
    }
  });
}

const lanes = () => '<span class="lanes" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
const segments = () => `<div class="segments" role="radiogroup" aria-label="并发数"><span class="segment-marker" aria-hidden="true"></span>${[1,2,3,4].map(value => `<button type="button" role="radio" data-concurrency="${value}" aria-checked="false">${value}</button>`).join('')}</div>`;
const presets = () => `<div class="presets" role="group" aria-label="超时快捷值">${[20,60,180,360].map(value => `<button type="button" data-preset="${value}" aria-pressed="false">${value < 60 ? value + " 秒" : value / 60 + " 分钟"}</button>`).join('')}</div>`;
const timeoutReadout = variant => `<div class="readout-line" data-timeout><button type="button" class="value-button" data-edit aria-label="编辑超时秒数"><span class="roller" data-number="timeout" aria-hidden="true"></span></button><input class="timeout-input" id="timeout-${variant}" inputmode="decimal" aria-label="超时秒数" aria-describedby="error-${variant}" hidden><span class="unit">秒</span></div>`;
const step = (field, direction) => `<button class="step" type="button" data-step="${direction}" data-field="${field}" aria-label="${direction > 0 ? '增加' : '减少'}${field === 'timeout' ? '超时一秒' : '并发数'}">${icon(direction > 0 ? 'plus' : 'minus')}</button>`;
const fieldTitle = (name, label) => `<p class="field-title">${icon(name)}${label}</p>`;
const error = variant => `<p class="error" id="error-${variant}" role="alert" hidden>请输入 1–360 秒（最多 6 分钟），最多三位小数</p>`;

function fields(variant) {
  if (variant === 'a') return `<div class="controls">
    <div><div class="field-heading"><div>${fieldTitle('stack', '并发数')}<p class="field-caption">同时发起的探测请求数</p></div>${lanes()}</div>${segments()}</div>
    <div><div class="field-heading">${fieldTitle('clock', '请求超时')}${timeoutReadout(variant)}</div>${error(variant)}<div class="range-wrap"><input type="range" min="1" max="360" step="1" value="20" aria-label="请求超时秒数"><div class="range-labels" aria-hidden="true"><span>1s</span><span>6 分钟</span></div></div>${presets()}</div>
  </div>`;
  if (variant === 'b') return `<div class="controls tiles">
    <div class="number-tile">${fieldTitle('stack', '并发数')}<div class="tile-readout"><span class="value-button" role="img" data-concurrency-label><span class="roller" data-number="concurrency" aria-hidden="true"></span></span><span class="unit">路</span></div><div class="step-controls">${step('concurrency', -1)}${lanes()}${step('concurrency', 1)}</div></div>
    <div class="number-tile">${fieldTitle('clock', '请求超时')}<div class="tile-readout">${timeoutReadout(variant)}</div><div class="step-controls">${step('timeout', -1)}<span class="step-unit">±1s</span>${step('timeout', 1)}</div></div>
  </div>${error(variant)}<div class="quick-row"><span>超时快捷值</span>${presets()}</div>`;
  return `<div class="controls compact-controls">
    <div class="compact-field"><div>${fieldTitle('stack', '并发数')}<p class="field-caption">同时请求数</p></div>${segments()}</div>
    <div><div class="compact-field"><div>${fieldTitle('clock', '请求超时')}<p class="field-caption">单次等待上限</p></div><div class="compact-stepper">${step('timeout', -1)}${timeoutReadout(variant)}${step('timeout', 1)}</div></div>${error(variant)}${presets()}</div>
  </div><div class="draft-summary">${icon('arrow')}<span>下一次探测：<strong data-summary></strong></span></div>`;
}

for (const section of document.querySelectorAll('[data-variant]')) {
  const variant = section.dataset.variant;
  const stage = section.querySelector('.stage');
  let saved = { concurrency: 2, timeout: 20 };
  let draft;
  let invalid = false;
  stage.innerHTML = `<article class="settings-dialog" aria-label="方案 ${variant.toUpperCase()} 探测设置"><header class="dialog-header"><h3>探测设置</h3><p class="description">调整请求节奏，应用后用于下一次探测。</p><button class="close" type="button" aria-label="关闭设置">${icon('close')}</button></header>${fields(variant)}<footer class="settings-footer"><span class="status" aria-live="polite">当前设置</span><div class="footer-actions"><button class="cancel" type="button">取消</button><button class="primary" type="button">应用设置</button></div></footer></article><div class="closed-state" hidden><span class="success-mark">${icon('check')}</span><p data-saved></p><button type="button" class="reopen">重新打开设置</button></div>`;
  const dialog = stage.querySelector('.settings-dialog');
  const closed = stage.querySelector('.closed-state');
  const editor = dialog.querySelector('.timeout-input');
  const editButton = dialog.querySelector('[data-edit]');
  function update(animate = true) {
    dialog.querySelectorAll('[data-number]').forEach(element => roll(element, draft[element.dataset.number], animate));
    editButton.setAttribute('aria-label', `超时 ${draft.timeout} 秒，点击编辑`);
    editButton.dataset.long = String(String(draft.timeout).length > 3);
    dialog.querySelector('[data-concurrency-label]')?.setAttribute('aria-label', `并发数 ${draft.concurrency}`);
    dialog.querySelectorAll('[data-concurrency]').forEach(button => { const selected = Number(button.dataset.concurrency) === draft.concurrency; button.setAttribute('aria-checked', String(selected)); button.tabIndex = selected ? 0 : -1; });
    dialog.querySelector('.segments')?.style.setProperty('--selected', draft.concurrency - 1);
    dialog.querySelectorAll('.lanes i').forEach((lane, index) => { lane.dataset.on = String(index < draft.concurrency); });
    dialog.querySelectorAll('[data-preset]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.preset) === draft.timeout)));
    dialog.querySelectorAll('[data-step]').forEach(button => { const value = draft[button.dataset.field]; button.disabled = Number(button.dataset.step) < 0 ? value <= 1 : value >= (button.dataset.field === 'timeout' ? 360 : 4); });
    const range = dialog.querySelector('input[type=range]');
    if (range) { range.value = draft.timeout; range.style.setProperty('--fill', `${(draft.timeout - 1) / 359 * 100}%`); range.setAttribute('aria-valuetext', `${draft.timeout} 秒`); }
    const summary = dialog.querySelector('[data-summary]');
    if (summary) summary.textContent = `${draft.concurrency} 路并发 · ${draft.timeout} 秒`;
    dialog.querySelector('.status').textContent = draft.concurrency === saved.concurrency && draft.timeout === saved.timeout ? '当前设置' : '尚未应用';
  }
  function setTimeoutValue(value) {
    draft.timeout = Math.max(1, Math.min(360, Math.round(value * 1000) / 1000));
    invalid = false; dialog.querySelector('.error').hidden = true; editor.removeAttribute('aria-invalid');
    editor.hidden = true; editButton.hidden = false; update();
  }
  function commitEditor() {
    const value = editor.value.trim();
    invalid = !/^[0-9]+(?:[.][0-9]{1,3})?$/.test(value) || Number(value) < 1 || Number(value) > 360;
    dialog.querySelector('.error').hidden = !invalid; editor.setAttribute('aria-invalid', String(invalid));
    if (invalid) return false;
    setTimeoutValue(Number(value)); return true;
  }
  function open() {
    draft = { ...saved }; invalid = false; editor.hidden = true; editButton.hidden = false; dialog.querySelector('.error').hidden = true;
    dialog.hidden = false; closed.hidden = true; update(false);
  }
  function close(apply) {
    if (apply && !editor.hidden && !commitEditor()) { editor.focus(); return; }
    if (apply) saved = { ...draft };
    dialog.hidden = true; closed.hidden = false;
    closed.querySelector('[data-saved]').textContent = `${apply ? '已应用到样稿' : '已保留原设置'}：${saved.concurrency} 路并发 · ${saved.timeout} 秒`;
    closed.querySelector('.reopen').focus();
  }
  editButton.addEventListener('click', () => { editor.value = draft.timeout; editButton.hidden = true; editor.hidden = false; editor.focus(); editor.select(); });
  editor.addEventListener('blur', () => { if (!editor.hidden) commitEditor(); });
  editor.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); if (commitEditor()) editButton.focus(); }
    if (event.key === 'Escape') { event.stopPropagation(); setTimeoutValue(draft.timeout); editButton.focus(); }
  });
  dialog.querySelectorAll('[data-concurrency]').forEach(button => button.addEventListener('click', () => { draft.concurrency = Number(button.dataset.concurrency); update(); }));
  dialog.querySelector('.segments')?.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    draft.concurrency = event.key === 'Home' ? 1 : event.key === 'End' ? 4 : (draft.concurrency - 1 + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : 3)) % 4 + 1;
    update(); dialog.querySelector(`[data-concurrency="${draft.concurrency}"]`).focus();
  });
  dialog.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => setTimeoutValue(Number(button.dataset.preset))));
  dialog.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => { if (button.dataset.field === 'timeout') setTimeoutValue(draft.timeout + Number(button.dataset.step)); else { draft.concurrency += Number(button.dataset.step); update(); } }));
  dialog.querySelector('input[type=range]')?.addEventListener('input', event => setTimeoutValue(Number(event.target.value)));
  dialog.querySelector('.primary').addEventListener('click', () => close(true));
  dialog.querySelectorAll('.cancel, .close').forEach(button => button.addEventListener('click', () => close(false)));
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') close(false); });
  closed.querySelector('.reopen').addEventListener('click', () => { open(); dialog.querySelector('.close').focus(); });
  open();
}
