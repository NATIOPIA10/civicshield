import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";
import path from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const djangoTarget = env.VITE_DJANGO_TARGET || "http://127.0.0.1:8000";
  const djangoProxy = env.VITE_DJANGO_TARGET
    ? {
        "/api": { target: djangoTarget, changeOrigin: true },
        "/public": { target: djangoTarget, changeOrigin: true },
      }
    : undefined;

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
      {
        name: "copy-unbundled-src-assets",
        apply: "build",
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, "dist");
          const srcAssets = path.resolve(__dirname, "src/assets");
          const distAssets = path.resolve(distDir, "src/assets");
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    optimizeDeps: {
      include: ["react", "react-dom", "react-dom/client"],
    },
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: {
        "@": path.resolve(__dirname, "."),
      },
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
      proxy: djangoProxy,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== "true",
      watch: process.env.DISABLE_HMR === "true" ? null : {},
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      testTimeout: 30000,
    },
  };
});
