import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const djangoTarget = env.VITE_DJANGO_TARGET || "http://127.0.0.1:8000";
  const djangoProxy = {
    "/api": { target: djangoTarget, changeOrigin: true },
    "/public": { target: djangoTarget, changeOrigin: true },
  };

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: djangoProxy,
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      testTimeout: 30000,
    },
  };
});
