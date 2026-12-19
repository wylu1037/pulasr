// Static design fixtures only. No model requests or production changes.
// Tabler Outline paths, MIT; see web/licenses/Tabler-MIT.txt.
const paths = {
  fingerprint: '<path d="M18.9 7a8 8 0 0 1 1.1 5v1a6 6 0 0 0 .8 3M8 11a4 4 0 0 1 8 0v1a10 10 0 0 0 2 6M12 11v2a14 14 0 0 0 2.5 8M8 15a18 18 0 0 0 1.8 6M4.9 19a22 22 0 0 1 -.9 -7v-1a8 8 0 0 1 12 -6.95"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  samples: '<path d="m12 3 9 5-9 5-9-5 9-5M3 12l9 5 9-5M3 16l9 5 9-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
const names = ['gpt-6-astra/6.1-sol', 'gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-sol'];
const scenarios = {
  clear: { samples: 3, probabilities: [99.9, 0.1, 0, 0, 0] },
  close: { samples: 3, probabilities: [51.2, 43.6, 3.1, 1.6, 0.5] },
  uncalibrated: { samples: 2, probabilities: [null, null, null, null, null] },
  empty: { samples: 1, probabilities: [] },
};
let selected = 'clear';
const scheme = new URLSearchParams(location.search).get('scheme');
if (['a', 'b', 'c'].includes(scheme)) {
  document.body.dataset.scheme = scheme;
  document.querySelectorAll('[data-variant]').forEach(section => { section.hidden = section.dataset.variant !== scheme; });
}
document.querySelectorAll('nav a')[['a', 'b', 'c'].indexOf(scheme) + 1].setAttribute('aria-current', 'page');
const percent = value => value === null ? '—' : `${value.toFixed(1)}%`;
const heroPercent = value => value === null ? '—' : `${value.toFixed(1)}<small>%</small>`;

function ranking(probabilities, start = 0, distribution = false) {
  return `<ol class="ranking ${distribution ? 'distribution' : ''}" start="${start + 1}">${probabilities.slice(start).map((value, i) => `<li>
    <span class="rank" aria-hidden="true">${i + start + 1}</span><span class="candidate">${names[i + start]}</span><span class="probability">${percent(value)}</span>
    ${distribution && value !== null ? `<span class="track" aria-hidden="true"><span class="fill" style="--probability: ${value}%"></span></span>` : ''}
  </li>`).join('')}</ol>`;
}

function resultContent(variant, probabilities) {
  if (!probabilities.length) return `<div class="empty"><span class="fingerprint-symbol">${icon('fingerprint')}</span><strong>暂无可评分的指纹</strong><p>本次样本未能生成候选排名，可重新检查。</p></div>`;
  if (variant === 'a') return `
    <div class="featured"><div class="featured-labels"><span>第一候选</span><span>库内相对概率</span></div>
      <div class="featured-content"><span class="featured-name">${names[0]}</span><span class="featured-value">${heroPercent(probabilities[0])}</span></div>
    </div><div class="section-label other-heading"><span>其他候选</span></div>${ranking(probabilities, 1)}`;
  if (variant === 'b') return `<div class="section-label"><span>候选模型</span><span>库内相对概率</span></div>${ranking(probabilities, 0, true)}`;
  return `<div class="compact-result"><span class="fingerprint-symbol">${icon('fingerprint')}</span><div class="compact-copy">
      <span class="compact-label">第一候选</span><span class="compact-name">${names[0]}</span>
      <div class="compact-probability"><span class="featured-value">${heroPercent(probabilities[0])}</span><span>库内相对概率</span></div>
    </div></div>
    <button type="button" class="disclosure" aria-expanded="false" aria-controls="other-candidates"><span>其他 4 个候选</span>${icon('chevron')}</button>
    <div class="disclosed" id="other-candidates" hidden>${ranking(probabilities, 1)}</div>`;
}

function renderDialog(dialog) {
  const variant = dialog.closest('[data-variant]').dataset.variant;
  const { samples, probabilities } = scenarios[selected];
  dialog.innerHTML = `
    <header><h3>模型指纹检查</h3><p class="model">openminds/gpt-6.1-sol</p><button class="close" type="button" aria-label="关闭样稿">${icon('close')}</button></header>
    <dl class="meta"><div><dt>${icon('samples')}有效样本</dt><dd><span class="mono">${samples}/3</span></dd></div><div><dt>${icon('clock')}耗时</dt><dd><span class="mono">56.6 s</span></dd></div></dl>
    <div class="result">${resultContent(variant, probabilities)}</div>
    ${selected === 'uncalibrated' ? '<p class="calibration-note">样本不足或参考库未校准，仅展示候选排名。</p>' : ''}
    <p class="notice">${icon('info')}<span>概率仅表示与参考库的相似程度，不代表模型身份确认。</span></p>
    <footer><button class="submit" type="button">${icon('fingerprint')}<span>重新检查</span></button></footer>`;
  dialog.querySelector('.disclosure')?.addEventListener('click', event => {
    const button = event.currentTarget;
    const expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    dialog.querySelector('.disclosed').hidden = !expanded;
    button.querySelector('span').textContent = expanded ? '收起其他候选' : '其他 4 个候选';
  });
  dialog.querySelector('.submit').addEventListener('click', event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.querySelector('span').textContent = '模拟检查中';
    setTimeout(() => { button.disabled = false; button.querySelector('span').textContent = '重新检查'; }, 900);
  });
  dialog.querySelector('.close').addEventListener('click', () => {
    dialog.hidden = true;
    const reopen = document.createElement('button');
    reopen.type = 'button'; reopen.className = 'reopen'; reopen.textContent = '重新打开样稿';
    dialog.after(reopen); reopen.focus();
    reopen.addEventListener('click', () => { dialog.hidden = false; reopen.remove(); dialog.querySelector('.close').focus(); });
  });
}

function render() {
  document.querySelectorAll('.dialog').forEach(renderDialog);
  document.querySelectorAll('[data-scenario]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scenario === selected)));
}
document.querySelectorAll('[data-scenario]').forEach(button => button.addEventListener('click', () => { selected = button.dataset.scenario; render(); }));
render();
