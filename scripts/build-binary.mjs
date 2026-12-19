import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const web = join(root, "dist/web");
const lmfpd = dirname(dirname(require.resolve("lmfpd/bin/fpd.js")));
const detection = (await readdir(join(lmfpd, "bin"))).filter((name) => /^detect-.*\.js$/.test(name));
if (detection.length !== 1) throw new Error("Cannot locate the pinned lmfpd detection entry point");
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
  const bank = embed(join(lmfpd, "data/unified_bank.json"));
  const detector = embed(join(lmfpd, "data/shared_detector.bin"));
  const entry = join(temporary, "entry.ts");
  await writeFile(entry, [
    ...imports,
    `import { access } from "node:fs/promises";`,
    `import { embedded } from ${JSON.stringify(join(root, "src/embedded.ts"))};`,
    `if (process.argv[2] === "--internal-fingerprint") {`,
    `  await access(${detector});`,
    `  const { runDetectionCommand } = await import(${JSON.stringify(join(lmfpd, "bin", detection[0]))});`,
    `  await runDetectionCommand([...process.argv.slice(3), "--bank", ${bank}]);`,
    `} else {`,
    `  embedded.web = { ${routes.join(", ")} };`,
    `  embedded.fingerprint = ["--internal-fingerprint"];`,
    `  await import(${JSON.stringify(join(root, "src/cli.ts"))});`,
    `}`,
  ].join("\n"));
  const output = join(root, "dist", process.platform === "win32" ? "pulsar.exe" : "pulsar");
  execFileSync("bun", ["build", "--compile", "--minify", "--asset-naming", "[name].[ext]",
    "--no-compile-autoload-dotenv", "--no-compile-autoload-bunfig",
    "--no-compile-autoload-tsconfig", "--no-compile-autoload-package-json",
    entry, "--outfile", output], { cwd: temporary, stdio: "inherit" });
  console.log(`Built ${output} (${process.platform}/${process.arch})`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
