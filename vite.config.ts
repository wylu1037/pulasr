import { defineConfig } from "vite";
import devServer from "@hono/vite-dev-server";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: fileURLToPath(new URL("./web", import.meta.url)),
  plugins: [
    react(),
    tailwindcss(),
    devServer({
      entry: fileURLToPath(new URL("./src/dev.ts", import.meta.url)),
      exclude: [/^(?!\/api(?:\/|\?|$))/],
      injectClientScript: false,
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./web/src", import.meta.url)) } },
  server: { host: "127.0.0.1", port: 5173, strictPort: true, cors: false },
  build: { outDir: "../dist/web", emptyOutDir: true },
});
