// Update the static design specimen without compiling React or sending inference.
import { readFile, writeFile } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const path = new URL("docs/服务商卡片预览.html", root);
let html = await readFile(path, "utf8");
const fonts = [
  ["Inter", "100 900", "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"],
  ["IBM Plex Mono", "400", "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2"],
  ["IBM Plex Mono", "500", "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2"],
];
let faces = "";
for (const [family, weight, file] of fonts) {
  const bytes = await readFile(new URL("web/node_modules/" + file, root));
  faces += '@font-face{font-family:"' + family + '";font-style:normal;font-weight:' + weight + ';font-display:swap;src:url(data:font/woff2;base64,' + bytes.toString("base64") + ') format("woff2")}';
}
const paths = {
  pencil: '<path d="m16 3 5 5-12 12-6 1 1-6Z M14 5l5 5"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  power: '<path d="M12 3v9m-5-7a9 9 0 1 0 10 0"/>',
};
const icon = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
const samples = [
  ["gogo.aiqingxiang.xyz", "new-api"], ["api.duduplus.cv", "new-api"],
  ["jarvisai.to", "new-api"], ["xingchiapi.com", "sub2api"],
  ["ai.chatflowsai.com", "sub2api"], ["keyruo.com", "new-api"],
];
let cardIndex = 0;
html = html.replace(/<article class="card"[\s\S]*?<\/article>/g, (card) => {
  const [host, platform] = samples[cardIndex++];
  const metadata = '<div class="provider-meta"><a href="https://' + host + '" target="_blank" rel="noreferrer">' + host + '</a><span class="platform ' + platform + '">' + platform + '</span></div>';
  card = card.replace(/<div class="provider-meta">[\s\S]*?<\/div>/, "");
  card = card.replace('<p class="meta">', metadata + '<p class="meta">');
  const actions = ['pencil', 'terminal', 'code', 'activity', 'power'].map((kind) => '<span class="icon action ' + kind + ((kind === 'pencil' || kind === 'power') ? ' unavailable' : '') + '">' + icon(kind) + '</span>').join('');
  return card.replace(/<div class="actions">[\s\S]*?<\/div>/, '<div class="actions">' + actions + '</div>');
});
html = html.replaceAll('stroke-width="1.7"', 'stroke-width="1.5"');
const css = [
  ':root{font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif;--mono:"IBM Plex Mono",monospace;--muted:#6c737d}',
  'body{font-synthesis:none;line-height:1.5;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}',
  '.row{grid-template-columns:24px minmax(0,1fr) auto auto;min-height:128px}.icon{border-radius:7px;color:#6c737d}',
  '.provider-meta{display:flex;align-items:center;gap:8px;min-height:20px;font-size:12px;color:var(--muted);margin-top:5px}',
  '.provider-meta a{font-family:var(--mono);color:inherit;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:none}.provider-meta a:hover{text-decoration:underline}',
  '.platform{font:400 12px var(--mono);border-radius:3px;padding:2px 6px;white-space:nowrap}.new-api{color:#247244;background:#e5f7ec}.sub2api{color:#8054b0;background:#f2eafe}',
  '.meta,.hint{font-size:12px;color:var(--muted)}.meta{margin-top:4px}.time{font-size:12px;color:var(--muted)}.time small{font-size:inherit}.counts{font-weight:500;font-variant-numeric:tabular-nums}',
  '.terminal{background:#f5f8ff;border-color:#b2c5f3;color:#467be5}.unavailable{opacity:.4}.status{height:32px}',
  '.specimen{max-width:1080px;margin:auto;padding:20px 36px 0;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted);flex-wrap:wrap}.specimen>span{margin-right:auto}.specimen button{font-size:12px;border:1px solid var(--line);border-radius:7px;padding:7px 11px;color:var(--muted);background:#fff}.specimen button[aria-pressed=true]{background:#f0f4fc;color:var(--blue);border-color:#a8bde9}',
  'body[data-font=b]{--mono:Inter,"PingFang SC",sans-serif}.comparison-note{max-width:1008px;margin:0 auto 18px;padding:0 12px;font-size:12px;color:var(--muted)}',
  '@container(max-width:620px){.row{grid-template-columns:24px minmax(0,1fr) auto}}@container(max-width:430px){.row{grid-template-columns:24px minmax(0,1fr)}}',
  '@media(max-width:640px){.specimen{padding:14px 14px 0}.specimen>span{width:100%}.search-row input{font-size:16px}.hint{font-size:12px}}',
].join('\n');
html = html.replace(/<style id="font-specimen">[\s\S]*?<\/style>/, "");
html = html.replace('</head>', '<style id="font-specimen">' + faces + css + '</style></head>');
html = html.replace(/<div class="preview-note">[\s\S]*?<\/div>|<div class="specimen">[\s\S]*?<\/div>/, '<div class="specimen"><span>字体对照 · 演示数据</span><button data-font="a" aria-pressed="true">A · Inter + Plex Mono</button><button data-font="b" aria-pressed="false">B · 统一 Inter</button></div>');
html = html.replace(/<p class="comparison-note">[\s\S]*?<\/p>/, "");
html = html.replace('</main>', '</main><p class="comparison-note">A：等宽模型文字更接近参考图，标点易辨认；长网址占宽稍多。B：全部使用 Inter 更紧凑、整体感更强，终端感较弱。中文均使用系统苹方回退。此页仅比较样式，按钮不发送探测。</p>');
html = html.replace(/<script id="font-toggle">[\s\S]*?<\/script>/, "");
html = html.replace('</body>', '<script id="font-toggle">document.querySelectorAll(".specimen button").forEach(button=>button.addEventListener("click",()=>{document.body.dataset.font=button.dataset.font;document.querySelectorAll(".specimen button").forEach(item=>item.setAttribute("aria-pressed",String(item===button)))}));</script></body>');
await writeFile(path, html);
