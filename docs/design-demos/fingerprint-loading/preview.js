// Reuse the production loading styles without building or running the app.
const source = await fetch('../../../web/src/index.css').then(response => {
  if (!response.ok) throw new Error('无法读取声纹样式');
  return response.text();
});
const style = document.createElement('style');
style.textContent = source.slice(source.indexOf('.fingerprint-pending {'), source.indexOf('.fingerprint-ranking-heading {'))
  + source.slice(source.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
document.head.append(style);
const startedAt = performance.now();
const elapsed = document.querySelector('.fingerprint-elapsed > span');
function updateElapsed() {
  const seconds = Math.floor((performance.now() - startedAt) / 1000);
  elapsed.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
setInterval(updateElapsed, 1000);
document.addEventListener('visibilitychange', updateElapsed);
for (const host of document.querySelectorAll('[data-wave]')) {
  const compact = host.dataset.wave === 'compact';
  const wave = document.createElement('span');
  wave.className = 'fingerprint-wave' + (compact ? ' fingerprint-wave-compact' : '');
  wave.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < (compact ? 5 : 17); index++) wave.append(document.createElement('span'));
  host.append(wave);
}
const scheme = new URLSearchParams(location.search).get('scheme');
if (scheme === 'a' || scheme === 'b') document.body.dataset.scheme = scheme;
document.querySelectorAll('nav a')[scheme === 'a' ? 1 : scheme === 'b' ? 2 : 0].setAttribute('aria-current', 'page');
document.querySelector('#pause').addEventListener('click', event => {
  const paused = document.body.dataset.paused !== 'true';
  document.body.dataset.paused = String(paused);
  event.currentTarget.setAttribute('aria-pressed', String(paused));
  event.currentTarget.textContent = paused ? '播放动画' : '暂停动画';
});
