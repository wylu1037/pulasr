import confetti from '../../../node_modules/canvas-confetti/dist/confetti.module.mjs';

const icon = name => name === 'logs'
  ? '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 5h8M13 9h5M13 15h8M13 19h5M3 5h6v6H3zM3 15h6v6H3z"/></svg>'
  : '<svg aria-hidden="true"><use href="../probe-progress/icons.svg#' + name + '"/></svg>';
for (const section of document.querySelectorAll('[data-variant]')) {
  section.querySelector('.sample').innerHTML = `
    <div class="search-toolbar"><div class="filter">Demo (tmp)<span>⌄</span></div><div class="search-input">搜索模型名称或 ID${icon('settings')}</div><div class="probe-all">${icon('activity')}全部探测</div></div>
    <div class="result-toolbar"><div class="progress"><i></i>探测完成<span>1 / 1</span><em></em></div><div class="result-tools"><div class="counts"><span>${icon('check')}1</span><span>${icon('x')}0</span><span>${icon('circle')}0</span></div><span class="tool">${icon('refresh')}</span><span class="tool">${icon('settings')}</span><span class="tool">${icon('logs')}</span></div></div>
    <article class="card"><div class="card-inner"><div class="provider-summary"><span class="model-logo"><img src="../../../web/src/assets/model-logos/openai.svg" alt="OpenAI Logo" width="32" height="32"></span><div class="left-info"><div class="identity"><h2>Demo</h2><span class="website">gateway.example</span></div><div class="model-line"><span class="model-selector"><span class="model-tag">gpt-6.2-sol</span><span class="model-selector-count">3</span>${icon('chevron')}</span></div></div></div><div class="right-controls"><div class="outcome"><span class="latency">7,342 ms</span><button class="status" data-status="ok" aria-label="成功状态">${icon('check')}通</button></div><div class="actions">${['pencil', 'terminal', 'code', 'activity', 'power'].map((action, index) => '<button class="action ' + action + '" aria-label="' + ['编辑', '终端', '代码', '探测', '启停'][index] + '" ' + ([0, 4].includes(index) ? 'disabled' : '') + '>' + icon(action) + '</button>').join('')}</div></div></div></article>`;

  const badge = section.querySelector('.status');
  let timer;
  let stop;
  function simulate(success) {
    clearTimeout(timer);
    stop?.();
    badge.dataset.status = 'pending';
    badge.innerHTML = icon('circle') + '探测中';
    timer = setTimeout(() => {
      badge.dataset.status = success ? 'ok' : 'timeout';
      badge.innerHTML = icon(success ? 'check' : 'x') + (success ? '通' : '不通');
      badge.setAttribute('aria-label', success ? '成功状态' : '失败状态');
      if (!success || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'celebration';
      canvas.width = 320; canvas.height = 280;
      const box = badge.getBoundingClientRect();
      canvas.style.left = box.left + box.width / 2 + 'px';
      canvas.style.top = box.top + box.height / 2 + 'px';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.append(canvas);
      const fire = confetti.create(canvas, { useWorker: false, disableForReducedMotion: true });
      const cleanup = () => {
        fire.reset(); canvas.remove();
        window.removeEventListener('scroll', cleanup, true);
        window.removeEventListener('resize', cleanup);
      };
      window.addEventListener('scroll', cleanup, { capture: true, once: true });
      window.addEventListener('resize', cleanup, { once: true });
      const options = section.dataset.variant === 'a'
        ? { particleCount: 24, spread: 360, startVelocity: 10, decay: 0.88, gravity: 0.15, ticks: 42, scalar: 0.55, flat: true, shapes: ['circle'], colors: ['#22885a', '#63bd91', '#acd9bf'] }
        : { particleCount: 32, spread: 100, startVelocity: 13, decay: 0.9, gravity: 0.65, ticks: 60, scalar: 0.65, colors: ['#22885a', '#63bd91', '#6a98e8', '#ecc575'] };
      fire({ ...options, origin: { x: 0.5, y: 0.5 } })?.then(cleanup);
      stop = cleanup;
    }, 450);
  }
  section.querySelector('[data-replay]')?.addEventListener('click', () => simulate(true));
  section.querySelector('[data-failure]')?.addEventListener('click', () => simulate(false));
  if (section.dataset.variant !== 'before') section.querySelector('.activity').addEventListener('click', () => simulate(true));
}
