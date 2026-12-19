// Local state simulation only. No network calls, settings changes or model inference.
// Tabler Outline icons, MIT; see web/licenses/Tabler-MIT.txt.
const paths = {
  fingerprint: '<path d="M18.9 7a8 8 0 0 1 1.1 5v1a6 6 0 0 0 .8 3M8 11a4 4 0 0 1 8 0v1a10 10 0 0 0 2 6M12 11v2a14 14 0 0 0 2.5 8M8 15a18 18 0 0 0 1.8 6M4.9 19a22 22 0 0 1 -.9 -7v-1a8 8 0 0 1 12 -6.95"/>',
  code: '<path d="m8 4-5 8 5 8m8-16 5 8-5 8"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>';
const scheme = new URLSearchParams(location.search).get('scheme');
document.querySelectorAll('nav a')[['a','b','c'].indexOf(scheme) + 1].setAttribute('aria-current','page');
if (['a','b','c'].includes(scheme)) document.querySelectorAll('[data-variant]').forEach(section => { section.hidden = section.dataset.variant !== scheme; });
let parallel = false;
const timeoutMs = 20000;
const groups = [];
let frame;
const signal = '<svg class="signal" style="--signal-gradient:url(#signal-color)" viewBox="0 0 240 52" aria-hidden="true"><defs><linearGradient id="signal-color"><stop stop-color="#69a9e9" stop-opacity=".25"/><stop offset=".48" stop-color="#5f86d9"/><stop offset="1" stop-color="#a195e3" stop-opacity=".25"/></linearGradient></defs><path class="rail" d="M4 26 C55 26 60 10 90 16 S146 36 170 32 S211 26 236 26"/><path class="rail" d="M4 26 C55 26 60 42 90 36 S146 16 170 20 S211 26 236 26"/><path class="rail" d="M4 26H236"/><path class="ray" pathLength="100" d="M4 26H236"/><path class="ray two" pathLength="100" d="M4 26 C55 26 60 10 90 16 S146 36 170 32 S211 26 236 26"/><path class="ray three" pathLength="100" d="M4 26 C55 26 60 42 90 36 S146 16 170 20 S211 26 236 26"/><circle class="aura" cx="120" cy="26" r="21"/><circle class="orbit" cx="120" cy="26" r="10"/><circle class="core" cx="120" cy="26" r="4"/></svg>';
const edge = '<svg class="edge" aria-hidden="true"><rect class="tail" x="1" y="1" width="calc(100% - 2px)" height="calc(100% - 2px)" rx="10" pathLength="100"/><rect x="1" y="1" width="calc(100% - 2px)" height="calc(100% - 2px)" rx="10" pathLength="100"/></svg>';
for (const section of document.querySelectorAll('[data-variant]')) {
  const variant = section.dataset.variant;
  const group = { section, cards: [] };
  ['AnyRouter', 'AnyGemini'].forEach((name, index) => {
    const card = document.createElement('article');
    card.className = 'card'; card.dataset.scheme = variant; card.setAttribute('aria-label', name);
    const model = index ? 'gemini-4-neon' : 'gemini-4-neon-cc-format';
    card.innerHTML = (variant === 'b' ? '<div class="effect-clip" aria-hidden="true"><div class="time-fill"></div><div class="time-front"></div></div>' : variant === 'c' ? edge : '') + '<div class="card-row"><div class="identity"><span class="logo"><img src="../../../web/src/assets/model-logos/gemini-color.svg" width="32" height="32" alt="Gemini Logo"></span><div class="info"><div class="provider"><h3>' + name + '</h3><span class="domain">gateway.example</span></div><div class="model"><span>' + model + '</span></div></div></div><div class="center">' + (variant === 'a' ? signal.replaceAll('signal-color', 'signal-color-' + index) : variant === 'b' ? '<span class="time-reading" aria-hidden="true">已等待 / 20s 上限</span>' : '') + '</div><div class="controls"><span class="elapsed" role="timer" aria-live="off"></span><span class="status" role="status"></span><div class="actions"><button class="action" type="button" disabled aria-label="模型指纹检查（样稿）">' + icon('fingerprint') + '</button><button class="action" type="button" disabled aria-label="请求代码（样稿）">' + icon('code') + '</button><button class="action probe" type="button" aria-label="模拟探测 ' + name + '">' + icon('activity') + '</button></div></div></div>';
    section.querySelector('.stage').append(card);
    const entry = { element: card, state: 'idle', started: 0, elapsed: 0, clock: '' };
    group.cards.push(entry);
    card.querySelector('.probe').addEventListener('click', () => { start(entry); wake(); syncActions(group); });
  });
  section.querySelectorAll('[data-finish]').forEach(button => button.addEventListener('click', () => {
    const active = group.cards.find(card => card.state === 'active');
    if (active) finish(group, active, button.dataset.finish);
  }));
  groups.push(group);
}
function state(card, next) {
  card.state = next; card.element.dataset.state = next;
  card.element.setAttribute('aria-busy', String(next === 'active'));
  const status = card.element.querySelector('.status');
  status.innerHTML = next === 'ok' ? icon('check') + '通' : next === 'error' ? icon('x') + '不通' : next === 'timeout' ? icon('x') + '超时' : '<span class="status-dot" aria-hidden="true"></span>' + (next === 'queued' ? '等待中' : '探测中');
  card.element.querySelector('.probe').disabled = next === 'active' || next === 'queued';
  if (next !== 'active') { card.element.querySelector('.elapsed').textContent = (card.elapsed / 1000).toFixed(1) + ' s'; card.element.style.removeProperty('--elapsed-ratio'); }
}
function start(card) {
  card.started = performance.now(); card.elapsed = 0; card.clock = '';
  card.element.querySelector('.elapsed').textContent = '0.0 s';
  state(card, 'active');
}
function syncActions(group) { group.section.querySelectorAll('[data-finish]').forEach(button => { button.disabled = !group.cards.some(card => card.state === 'active'); }); }
function finish(group, card, result) {
  card.elapsed = Math.min(timeoutMs, performance.now() - card.started);
  state(card, result);
  const queued = group.cards.find(item => item.state === 'queued');
  if (queued) start(queued);
  syncActions(group); wake();
}
function tick(now) {
  frame = undefined;
  for (const group of groups) {
    if (group.section.hidden) continue;
    for (const card of group.cards) {
      if (card.state !== 'active') continue;
      card.elapsed = Math.max(0, now - card.started);
      if (card.elapsed >= timeoutMs) { finish(group, card, 'timeout'); continue; }
      const next = (card.elapsed / 1000).toFixed(1);
      if (next !== card.clock) { card.clock = next; card.element.querySelector('.elapsed').textContent = (group.section.dataset.variant === 'b' ? '等待 ' : '') + next + ' s'; }
      if (group.section.dataset.variant === 'b') card.element.style.setProperty('--elapsed-ratio', String(card.elapsed / timeoutMs));
    }
  }
  if (groups.some(group => !group.section.hidden && group.cards.some(card => card.state === 'active')) && frame === undefined && !document.hidden) frame = requestAnimationFrame(tick);
}
function wake() { if (frame === undefined && !document.hidden) frame = requestAnimationFrame(tick); }
function restart() {
  for (const group of groups) {
    if (group.section.hidden) continue;
    group.cards.forEach((card, index) => { card.elapsed = 0; if (!index || parallel) start(card); else state(card, 'queued'); });
    syncActions(group);
  }
  wake();
}
document.querySelector('[data-restart]').addEventListener('click', restart);
document.getElementById('batch').addEventListener('click', event => { parallel = !parallel; event.currentTarget.setAttribute('aria-pressed', String(parallel)); restart(); });
document.getElementById('reduce').addEventListener('click', event => { const active = event.currentTarget.getAttribute('aria-pressed') !== 'true'; event.currentTarget.setAttribute('aria-pressed', String(active)); document.body.dataset.reduced = String(active); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frame); frame = undefined; } else wake(); });
restart();
