// Layout comparison only: fixture records, no API calls.
(() => {
  const params = new URLSearchParams(location.search);
  const mode = params.get('logs');
  if (!mode) return;
  const recordIcon = '<svg class="record-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h8M13 9h5M13 15h8M13 19h5M3 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5M3 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4"/></svg>';
  const closeIcon = '<svg class="record-close" aria-hidden="true"><use href="../probe-progress/icons.svg#x"/></svg>';
  const trigger = document.createElement('button');
  trigger.className = 'logs-trigger';
  trigger.setAttribute('aria-label', '运行记录');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = recordIcon + closeIcon;
  const panel = document.createElement(mode === 'modal' ? 'dialog' : 'div');
  panel.className = mode === 'modal' ? 'log-dialog' : 'log-panel';
  panel.id = 'run-records';
  trigger.setAttribute('aria-controls', panel.id);
  panel.innerHTML = (mode === 'modal' ? '<h2 id="log-title">运行记录</h2><p class="log-description">32 条记录</p><button class="log-close" aria-label="关闭运行记录">' + closeIcon + '</button>' : '') + '<div class="log-scroll" tabindex="0" role="region" aria-label="运行记录内容"><div class="probe-log"></div></div>';
  const records = Array.from({ length: 32 }, (_, i) => '14:20:' + String(i).padStart(2, '0') + '  ' + (i % 6 === 5 ? 'TIMEOUT  demo-beta/gpt-6-astra  20000 ms  探测超时' : 'OK  demo-alpha/gpt-6-astra  821 ms  请求成功'));
  panel.querySelector('.probe-log').textContent = records.join('\n');
  const viewport = panel.querySelector('.log-scroll');
  if (mode === 'modal') {
    document.querySelector('.result-tools').append(trigger);
    document.body.append(panel);
    panel.setAttribute('aria-labelledby', 'log-title');
    trigger.setAttribute('aria-haspopup', 'dialog');
    panel.addEventListener('close', () => { trigger.setAttribute('aria-expanded', 'false'); trigger.focus(); });
    panel.querySelector('.log-close').onclick = () => panel.close();
    panel.addEventListener('click', event => { const rect = panel.getBoundingClientRect(); if (event.target === panel && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) panel.close(); });
  } else {
    const wrapper = document.createElement('div');
    wrapper.className = 'run-records';
    trigger.innerHTML = '<svg class="record-icon" aria-hidden="true"><use href="../probe-progress/icons.svg#chevron"/></svg>运行记录';
    wrapper.append(trigger, panel);
    document.querySelector('.provider-workspace').append(wrapper);
    panel.hidden = true;
  }
  trigger.onclick = () => {
    const open = trigger.getAttribute('aria-expanded') !== 'true';
    trigger.setAttribute('aria-expanded', String(open));
    if (mode === 'modal') { if (open) { panel.showModal(); viewport.focus(); } else panel.close(); }
    else panel.hidden = !open;
    if (open) viewport.scrollTop = viewport.scrollHeight;
  };
  if (params.get('open') === 'true') trigger.click();
})();
