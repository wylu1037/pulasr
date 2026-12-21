import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "dist/web");
const bunVersion = execFileSync("bun", ["--version"], { encoding: "utf8" }).trim();
const [major, minor] = bunVersion.split(".").map(Number);
if (!(major > 1 || major === 1 && minor >= 5)) {
  throw new Error("Bun 1.5.0 or newer is required to build the trimmed standalone executable");
}
await stat(join(web, "index.html"));
await mkdir(join(root, "tmp"), { recursive: true });
const temporary = await mkdtemp(join(root, "tmp/binary-"));

try {
  const imports = [];
  const routes = [];
  const names = new Set();
  function embed(path) {
    const name = basename(path);
    if (names.has(name)) throw new Error("Duplicate embedded asset filename: " + name);
    names.add(name);
    const variable = "asset" + imports.length;
    imports.push(`import ${variable} from ${JSON.stringify(path)} with { type: "file" };`);
    return variable;
  }
  for (const relative of (await readdir(web, { recursive: true })).sort()) {
    const path = resolve(web, relative);
    if (!(await stat(path)).isFile()) continue;
    const route = relative === "index.html" ? "/" : "/" + relative.replaceAll("\\", "/");
    routes.push(`${JSON.stringify(route)}: ${embed(path)}`);
  }
  const entry = join(temporary, "entry.ts");
  await writeFile(entry, [
    ...imports,
    `import { embedded } from ${JSON.stringify(join(root, "src/embedded.ts"))};`,
    `embedded.web = { ${routes.join(", ")} };`,
    `await import(${JSON.stringify(join(root, "src/main.ts"))});`,
  ].join("\n"));
  const output = join(root, "dist", process.platform === "win32" ? "pulsar.exe" : "pulsar");
  execFileSync("bun", ["build", "--compile", "--trim", "--minify", "--asset-naming", "[name].[ext]",
    "--no-compile-autoload-dotenv", "--no-compile-autoload-bunfig",
    "--no-compile-autoload-tsconfig", "--no-compile-autoload-package-json",
    entry, "--outfile", output], { cwd: temporary, stdio: "inherit" });
  console.log(`Built ${output} (${process.platform}/${process.arch})`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
