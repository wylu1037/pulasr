// Design-only simulation. No requests are made to Pulsar or Magpie.
const variant = document.body.dataset.variant;
if (new URLSearchParams(location.search).has('compact')) document.body.dataset.compact = 'true';
let done = 9;
let state = 'running';
let timer;
const total = 16;
const failed = new Set([3, 7, 12]);
const names = ['auto', 'Demo Alpha', 'Demo Beta', 'Demo Gamma'];
const icon = name => '<svg aria-hidden="true"><use href="icons.svg#' + name + '"></use></svg>';
const list = document.getElementById('provider-list');
// Four representative rows keep the comparison focused; the simulated batch has 16 items.
list.innerHTML = names.map((name, index) => '<article class="provider-card"><button class="expand" aria-label="展开 ' + name + ' 的示例模型" aria-expanded="false">' + icon('chevron') + '</button><div class="provider-info"><h2>' + name + '</h2><span class="model-tag">demo/model-' + ['alpha', 'beta', 'gamma', 'delta'][index] + '</span><p class="model-count">1 个匹配模型</p></div><div class="probe-outcome"><span class="latency"></span><span class="result-badge"></span></div><div class="provider-actions" aria-hidden="true">' + ['pencil', 'terminal', 'code', 'activity', 'power'].map(action => '<span class="' + action + '">' + icon(action) + '</span>').join('') + '</div><div class="model-detail" hidden>demo/model-' + ['alpha', 'beta', 'gamma', 'delta'][index] + '</div></article>').join('');
for (const button of document.querySelectorAll('.expand')) button.addEventListener('click', () => {
  const expanded = button.getAttribute('aria-expanded') === 'true';
  button.setAttribute('aria-expanded', String(!expanded));
  button.parentElement.querySelector('.model-detail').hidden = expanded;
});
const progress = variant === 'b' ? document.querySelector('.button-track') : document.querySelector(variant === 'a' ? '.track' : '.segments');
progress.setAttribute('role', 'progressbar');
progress.setAttribute('aria-label', '本轮探测完成进度');
progress.setAttribute('aria-valuemin', '0');
progress.setAttribute('aria-valuemax', String(total));
const segments = document.querySelector('.segments');
segments.innerHTML = Array.from({ length: total }, () => '<span class="segment"></span>').join('');
function render() {
  document.body.dataset.state = state;
  const failures = [...failed].filter(index => index < done).length;
  document.documentElement.style.setProperty('--percent', done / total * 100 + '%');
  const label = state === 'idle' ? '16 个服务商匹配' : state === 'complete' ? '探测完成' : state === 'interrupted' ? '连接中断' : done === 0 ? '等待首个结果' : '探测中';
  document.getElementById('status-label').textContent = variant === 'b' && state === 'running' ? '16 个服务商匹配' : label;
  document.getElementById('counter').textContent = done + ' / ' + total;
  document.getElementById('success-count').textContent = String(done - failures);
  document.getElementById('failure-count').textContent = String(failures);
  document.getElementById('waiting-count').textContent = String(total - done);
  document.getElementById('counts').setAttribute('aria-label', '可用 ' + (done - failures) + '，失败 ' + failures + '，未收到结果 ' + (total - done));
  progress.setAttribute('aria-valuenow', String(done));
  progress.setAttribute('aria-valuetext', label + '，已收到 ' + done + ' 项结果，共 ' + total + ' 项');
  progress.setAttribute('aria-hidden', String(state === 'idle'));
  const primary = document.getElementById('primary');
  primary.disabled = state === 'running';
  document.getElementById('button-label').textContent = state === 'running' ? (variant === 'b' ? '探测中 ' + done + '/' + total : '探测中') : '全部探测';
  Array.from(segments.children).forEach((segment, index) => { segment.className = 'segment' + (index < done ? (failed.has(index) ? ' failure' : ' success') : ''); });
  document.querySelectorAll('.provider-card').forEach((card, index) => {
    const received = index < done;
    const failure = received && failed.has(index);
    const badge = card.querySelector('.result-badge');
    badge.className = 'result-badge ' + (received ? (failure ? 'failure' : 'success') : 'pending');
    badge.innerHTML = icon(received ? (failure ? 'x' : 'check') : 'circle') + (received ? (failure ? '超时' : '可用') : '未探测');
    card.querySelector('.latency').textContent = received ? (failure ? '20,000 ms' : [821, 1248, 936, 0][index].toLocaleString() + ' ms') : '—';
  });
  document.getElementById('announcement').textContent = label + '，已完成 ' + done + ' / ' + total;
}
function stop() { clearTimeout(timer); }
function advance() { if (state !== 'running') return; done = Math.min(total, done + 1); if (done === total) state = 'complete'; render(); }
function replay() {
  stop(); done = 0; state = 'running'; render();
  function tick() { advance(); if (state === 'running') timer = setTimeout(tick, done === 5 || done === 14 ? 2200 : 550); }
  timer = setTimeout(tick, 1400);
}
document.getElementById('primary').addEventListener('click', replay);
document.getElementById('replay').addEventListener('click', replay);
document.getElementById('step').addEventListener('click', () => { stop(); if (done === total || state === 'idle') done = 0; state = 'running'; advance(); });
document.getElementById('complete').addEventListener('click', () => { stop(); done = total; state = 'complete'; render(); });
document.getElementById('interrupt').addEventListener('click', () => { stop(); if (done === total) done = 9; state = 'interrupted'; render(); });
document.getElementById('reset').addEventListener('click', () => { stop(); done = 0; state = 'idle'; render(); });
render();
