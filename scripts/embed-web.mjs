import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const directory = join(root, "web", "dist");
const files = await readdir(directory);
const html = await readFile(join(directory, "index.html"), "utf8");
const script = await readFile(join(directory, "app.js"), "utf8");
const stylesheet = files.find((file) => file.endsWith(".css"));
if (!stylesheet || files.some((file) => file.endsWith(".js") && file !== "app.js")) {
  throw new Error("前端资源不符合单文件布局，请检查 Vite 输出");
}
const css = await readFile(join(directory, stylesheet), "utf8");
if (!/<script[^>]+src="\/app\.js"[^>]*><\/script>/.test(html) || !/<link[^>]+rel="stylesheet"[^>]*>/.test(html)) {
  throw new Error("HTML 中没有找到待内嵌的脚本或样式入口");
}
const page = html
  .replace(/<script[^>]+src="\/app\.js"[^>]*><\/script>/, () => '<script type="module">' + script.replace(/<\/script/gi, "<\\/script") + "</script>")
  .replace(/<link[^>]+rel="stylesheet"[^>]*>/, () => "<style>" + css.replace(/<\/style/gi, "<\\/style") + "</style>");
await writeFile(join(root, "src", "page.ts"), "// Generated from web/ by scripts/embed-web.mjs. Edit web/src instead.\nexport const PAGE = " + JSON.stringify(page) + ";\n");
console.log("Afterglow 浏览器资源已内嵌到 src/page.ts");
