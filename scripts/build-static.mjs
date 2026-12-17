// Builds a fully static site into ./out (no Node.js server required).
import { spawnSync } from "node:child_process";

const result = spawnSync("npm", ["run", "build"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, STATIC_EXPORT: "1" },
});
process.exit(result.status ?? 1);
