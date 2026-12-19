import { execFile } from "node:child_process";

export function openBrowser(url: string): void {
  const command = process.platform === "darwin" ? "open" : process.platform === "win32" ? "rundll32.exe" : "xdg-open";
  const args = process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url];
  execFile(command, args, { timeout: 10_000, windowsHide: true }, (error) => {
    if (error) console.error("无法自动打开浏览器，请手动访问：" + url);
  });
}
