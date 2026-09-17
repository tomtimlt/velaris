import devServer from "@hono/vite-dev-server";
import path from "path";
const __dirname = import.meta.dirname;
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { inspectAttr } from "plugin-inspect-react-code";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, path.resolve(__dirname), "");
  for (const [key, value] of Object.entries(fileEnv)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return {
    plugins: [
      devServer({
        entry: "api/boot.ts",
        // `/api/trpc` is Hono. `/api/lib/*.ts` is source the client imports
        // (heatmap catalogue); without this exclude Hono 404s those modules
        // and the whole app fails to mount.
        exclude: [/^\/(?!api\/).*$/, /^\/api\/lib\/.+\.(ts|tsx)$/],
      }),
      inspectAttr(),
      react(),
    ],
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
    },
    worker: {
      format: "es",
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    envDir: path.resolve(__dirname),
    build: {
      outDir: path.resolve(__dirname, "dist/public"),
      emptyOutDir: true,
    },
    test: {
      environment: "node",
      // Chart maths lives under src/, so pure front-end modules are covered too.
      include: [
        "api/**/*.test.ts",
        "api/**/*.spec.ts",
        "src/**/*.test.ts",
        "src/**/*.spec.ts",
      ],
    },
  };
});
