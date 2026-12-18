// Build static icon comparisons from official SVGs. No frontend compilation.
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const previewFile = new URL("docs/服务商卡片预览.html", root);
const source = await readFile(previewFile, "utf8");
const families = [
  { id: "tabler", name: "Tabler Outline", weight: "1.5px", site: "https://tabler.io/icons", note: "推荐 · 更贴近参考图", pro: "铅笔末端圆润，横向终端框与参考图接近；细线配浅灰按钮很自然。", con: "探测折线仍与原图有差异；正式替换时需统一项目图标来源。", files: ["pencil", "terminal-2", "brackets-angle", "activity", "power"] },
  { id: "lucide", name: "Lucide", weight: "1.5px", site: "https://lucide.dev/icons/", note: "沿用现有图标库", pro: "轮廓清楚，已有组件正在使用；整页风格容易保持一致。", con: "方形终端框和铅笔尖更利落，柔和程度稍逊于 Tabler。", files: ["pencil", "square-terminal", "code", "activity", "power"] },
  { id: "phosphor", name: "Phosphor Light", weight: "Light", site: "https://phosphoricons.com/", note: "更轻、更纤细", pro: "留白多、线条轻，适合希望界面更安静、轻盈的风格。", con: "16px 下细节更淡；铅笔结构复杂一些，与参考图并非最接近。", files: ["pencil-light", "terminal-window-light", "code-simple-light", "pulse-light", "power-light"] },
];
const names = ["编辑", "终端", "代码", "探测", "启停"];
const kinds = ["pencil", "terminal", "code", "activity", "power"];
const sets = {};
for (const family of families) {
  sets[family.id] = await Promise.all(family.files.map(async (file) => {
    const raw = await readFile(new URL("docs/assets/icons/" + family.id + "/" + file + ".svg", root), "utf8");
    if (/<script|<foreignObject|\bon\w+=|\bhref=/i.test(raw)) throw new Error("Unexpected SVG content");
    return raw.replace(/<!--[\s\S]*?-->/g, "").trim()
      .replace('stroke-width="2"', 'stroke-width="1.5"')
      .replace(/<svg\s/, '<svg aria-hidden="true" focusable="false" ');
  }));
}

function actionRow(id, disabled = false) {
  return sets[id].map((svg, index) => '<span class="icon action ' + kinds[index] + (disabled && (index === 0 || index === 4) ? ' unavailable' : '') + '" aria-label="' + names[index] + '">' + svg + '</span>').join("");
}

const tabs = '<div class="icon-tabs" role="group" aria-label="切换图标库">' + families.map((family, index) => '<button type="button" data-icon-set="' + family.id + '" aria-pressed="' + (index === 0) + '">' + family.name + '</button>').join("") + '</div>';
const script = '<script id="icon-toggle">const iconSets=' + JSON.stringify(sets) + ';document.querySelectorAll("[data-icon-set]").forEach(button=>button.addEventListener("click",()=>{const id=button.dataset.iconSet;document.querySelectorAll(".live-preview .actions,.provider-preview .actions").forEach(row=>{[...row.children].forEach((item,index)=>item.innerHTML=iconSets[id][index])});document.querySelectorAll("[data-icon-set]").forEach(item=>item.setAttribute("aria-pressed",String(item.dataset.iconSet===id)));document.querySelectorAll("[data-family-name]").forEach(item=>item.textContent=button.textContent);document.querySelectorAll(".live-preview .primary svg,.provider-preview .primary svg").forEach(item=>item.outerHTML=iconSets[id][3]);}));</script>';
const css = [
  '.icon-tabs{display:flex;gap:6px;flex-wrap:wrap}.icon-tabs button{font:500 12px Inter,"PingFang SC",sans-serif;border:1px solid #e1e4e8;border-radius:7px;padding:8px 12px;background:#fff;color:#6c737d;cursor:pointer}.icon-tabs button[aria-pressed=true]{background:#edf3ff;border-color:#b2c5f3;color:#376bd6}.icon-tabs button:focus-visible{outline:2px solid #7296eb;outline-offset:2px}',
  '.icon svg{flex-shrink:0}.icon-guide{font-size:12px;color:#6c737d}.comparison-note a{color:#376bd6}.specimen .icon-tabs{margin-left:auto}.specimen>a{color:#376bd6;font-size:12px;text-decoration:none}',
  '.comparison{max-width:1080px;margin:auto;padding:36px}.comparison h1{font-size:26px;line-height:1.25;letter-spacing:-.025em;font-weight:600;margin:0 0 10px}.comparison-intro{font-size:13px;color:#6c737d;margin:0 0 26px;line-height:1.8;max-width:70ch}',
  '.family-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:0 0 28px}.family{border:1px solid #e1e4e8;border-radius:12px;padding:22px 18px}.family.recommended{border-color:#b2c5f3;background:#fafcff}.family h2{font-size:16px;font-weight:550;margin:0 0 5px;line-height:1.4}.family h2 a{color:inherit;text-decoration:none}.family .subtitle{font-size:12px;color:#6c737d;margin:0 0 22px}.family.recommended .subtitle{color:#376bd6}',
  '.enlarged{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-bottom:20px}.enlarged>div{display:flex;flex-direction:column;gap:10px;align-items:center}.enlarged svg{width:28px;height:28px;color:#6c737d}.enlarged span{font-size:11px;color:#6c737d}.sample-label{font-size:11px;color:#6c737d;margin:0 0 8px}.family .actions{margin:0 0 20px;gap:7px}.family .icon{width:32px;height:32px}.family p.detail{font-size:12px;line-height:1.8;color:#515762;margin:8px 0 0}.family p.tradeoff{color:#6c737d}',
  '.live-heading{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin:8px 0 16px}.live-heading h2{font-size:16px;font-weight:550;margin:0}.live-heading small{display:block;font-size:12px;font-weight:400;color:#6c737d;margin-top:5px}.live-preview .card{margin-bottom:12px}.comparison-foot{font-size:12px;color:#6c737d;line-height:1.8;margin-top:18px}.comparison-foot a{color:#376bd6}',
  '@media(max-width:800px){.family-grid{grid-template-columns:1fr}.family{padding:18px}.enlarged{max-width:360px}.comparison{padding:24px 18px}.family .actions{margin-bottom:16px}.comparison h1{font-size:23px}}',
  '@media(max-width:640px){.specimen .icon-tabs{margin-left:0}.specimen>span{width:100%}.icon-tabs button{min-height:40px}}',
].join('\n');

// The full card preview now fixes typography to the user's selected scheme A.
let preview = source.replace(/<style id="icon-comparison">[\s\S]*?<\/style>/, "").replace(/<script id="icon-toggle">[\s\S]*?<\/script>/, "");
preview = preview.replace(/<script id="font-toggle">[\s\S]*?<\/script>/, "");
preview = preview.replace(/<div class="specimen">[\s\S]*?<\/div>(?:<a[^>]*>[^<]*<\/a><\/div>)?/, '<div class="specimen"><span>方案 A · 图标对照 · 演示数据</span>' + tabs + '<a href="图标风格对照.html">查看并排对照 ↗</a></div>');
preview = preview.replace(/<p class="comparison-note">[\s\S]*?<\/p>/, '<p class="comparison-note">字体固定为 Inter + IBM Plex Mono。切换仅用于图标选型；演示按钮不执行操作。Tabler 推荐，Lucide 便于沿用，Phosphor Light 更纤细。<a href="图标风格对照.html">查看详细对照</a></p>');
preview = preview.replace(/<main(?: class="provider-preview")?>/, '<main class="provider-preview">');
preview = preview.replace(/<div class="actions">[\s\S]*?<\/div>/g, '<div class="actions">' + actionRow('tabler', true) + '</div>');
preview = preview.replace(/(<div class="primary">)<svg[\s\S]*?<\/svg>/, '$1' + sets.tabler[3]);
preview = preview.replace('</head>', '<style id="icon-comparison">' + css + '</style></head>').replace('</body>', script + '</body>');
await writeFile(previewFile, preview);

const styles = [...preview.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map(match => match[0]).join('\n');
const card = preview.match(/<article class="card"[\s\S]*?<\/article>/)?.[0]
  ?.replace(/<button class="expand icon [\s\S]*?<\/button>/, '<span class="icon" aria-hidden="true">›</span>');
if (!card) throw new Error("Missing reference card");
const familiesHtml = families.map((family, index) => '<section class="family ' + (index === 0 ? 'recommended' : '') + '"><h2><a href="' + family.site + '" target="_blank" rel="noreferrer">' + family.name + '</a></h2><p class="subtitle">' + family.note + ' · ' + family.weight + '</p><div class="enlarged">' + sets[family.id].map((svg, i) => '<div>' + svg + '<span>' + names[i] + '</span></div>').join("") + '</div><p class="sample-label">16px 图标 / 32px 按钮 · 统一可用态</p><div class="actions">' + actionRow(family.id) + '</div><p class="detail">' + family.pro + '</p><p class="detail tradeoff">' + family.con + '</p></section>').join("");
const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>图标风格对照 · 方案 A</title>' + styles + '</head><body><main class="comparison"><h1>同一张卡片，三种图标</h1><p class="comparison-intro">字体固定方案 A。对照参考图的五个操作：编辑、终端、代码、探测、启停。下方均使用官方 SVG；保持相同颜色与按钮尺寸，方便比较轮廓。</p><div class="family-grid">' + familiesHtml + '</div><div class="live-heading"><h2>在卡片上切换<small data-family-name>Tabler Outline</small></h2>' + tabs + '</div><section class="live-preview" aria-label="图标切换卡片">' + card + '</section><p class="comparison-foot">参考图经过缩放，无法据此确认原图的图标库。Tabler 的轮廓更接近；Phosphor Light 更轻。卡片保留实际的编辑 / 启停灰态，图标放大对照使用统一可用态。样例不发送探测。<br><a href="服务商卡片预览.html">查看完整页面 ↗</a> · <a href="assets/icons/README.md">来源与许可证</a></p></main>' + script + '</body></html>';
await writeFile(new URL("docs/图标风格对照.html", root), html);
