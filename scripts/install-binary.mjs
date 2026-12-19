import { chmod, copyFile, mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const name = process.platform === "win32" ? "pulsar.exe" : "pulsar";
const source = join(root, "dist", name);
try { await stat(source); }
catch { throw new Error("缺少二进制文件，请先运行 pnpm run build:binary"); }
const directory = resolve(process.env.PULSAR_INSTALL_DIR || join(homedir(), ".local/bin"));
await mkdir(directory, { recursive: true });
const temporary = await mkdtemp(join(directory, ".pulsar-"));
try {
  const staged = join(temporary, name);
  await copyFile(source, staged);
  await chmod(staged, 0o755);
  await rename(staged, join(directory, name));
} finally {
  await rm(temporary, { recursive: true, force: true });
}
console.log("已安装：" + join(directory, name));
if ((process.env.PATH ?? "").split(delimiter).some((part) => resolve(part) === directory)) {
  console.log("运行 pulsar 即可启动 Web；Ctrl+C 停止。");
} else {
  console.log("请将此目录加入终端 PATH：" + directory);
}
