import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2018",
    outDir: "dist",
    assetsInlineLimit: 4096,
    minify: "esbuild",
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: {
      "/ws": {
        target: "ws://127.0.0.1:8787",
        ws: true,
      },
      "/api": {
        target: "http://127.0.0.1:8787",
      },
    },
  },
});
