import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Git-connected Vercel builds from the repo root. Local / `rootDirectory=app`
 * builds from `app/`. Vite and the API live under `app/`; the Build Output API
 * must still land in `$cwd/.vercel/output`.
 */
const cwd = process.cwd();
const appRoot = existsSync(path.join(cwd, "vite.config.ts"))
  ? cwd
  : path.join(cwd, "app");
const output = path.join(cwd, ".vercel", "output");
const fnDir = path.join(output, "functions", "api.func");

const vite = spawnSync("npx", ["vite", "build"], {
  cwd: appRoot,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, VITE_BETA_TEST: "1" },
});
if (vite.status !== 0) process.exit(vite.status ?? 1);

await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, "static"), { recursive: true });
await mkdir(fnDir, { recursive: true });
await cp(path.join(appRoot, "dist", "public"), path.join(output, "static"), {
  recursive: true,
});

await build({
  absWorkingDir: appRoot,
  entryPoints: [path.join(appRoot, "api/vercel-handler.ts")],
  outfile: path.join(fnDir, "index.mjs"),
  platform: "node",
  bundle: true,
  format: "esm",
  target: "node20",
  logLevel: "info",
  banner: {
    js: `import { createRequire } from 'module';const require = createRequire(import.meta.url);`,
  },
});

await writeFile(
  path.join(fnDir, ".vc-config.json"),
  JSON.stringify(
    {
      runtime: "nodejs20.x",
      handler: "index.mjs",
      launcherType: "Nodejs",
      shouldAddHelpers: false,
      supportsResponseStreaming: true,
      maxDuration: 60,
    },
    null,
    2,
  ),
);

await writeFile(
  path.join(output, "config.json"),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { handle: "filesystem" },
        { src: "^/api(?:/.*)?$", dest: "/api" },
        {
          src: "^/admin(?:/.*)?$",
          status: 308,
          headers: { Location: "/" },
        },
        { src: "^/(.*)$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);

console.log("Vercel build output ready at .vercel/output");
