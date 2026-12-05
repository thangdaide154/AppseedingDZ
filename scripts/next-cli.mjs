import { spawn } from "node:child_process";
import path from "node:path";

const args = process.argv.slice(2);
const preloadPath = path.resolve(process.cwd(), "scripts", "exfat-readlink-fix.cjs");
const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

const existingNodeOptions = process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : "";
const child = spawn(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_OPTIONS: `${existingNodeOptions}--require ${JSON.stringify(preloadPath)}`.trim(),
  },
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
