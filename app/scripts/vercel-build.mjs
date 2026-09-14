import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, ".vercel", "output");
const fnDir = path.join(output, "functions", "api.func");

const vite = spawnSync("npx", ["vite", "build"], {
  cwd: root,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, VITE_BETA_TEST: "1" },
});
if (vite.status !== 0) process.exit(vite.status ?? 1);

await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, "static"), { recursive: true });
await mkdir(fnDir, { recursive: true });
await cp(path.join(root, "dist", "public"), path.join(output, "static"), {
  recursive: true,
});

await build({
  absWorkingDir: root,
  entryPoints: [path.join(root, "api/vercel-handler.ts")],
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
        { src: "^/(.*)$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);

console.log("Vercel build output ready at .vercel/output");
