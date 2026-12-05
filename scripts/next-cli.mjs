import { spawn } from "node:child_process";
import path from "node:path";

const args = process.argv.slice(2);
const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

const env = { ...process.env };
if (process.platform === "win32") {
  const preloadPath = path.resolve(
    process.cwd(),
    "scripts",
    "exfat-readlink-fix.cjs"
  );
  const existingNodeOptions = process.env.NODE_OPTIONS
    ? `${process.env.NODE_OPTIONS} `
    : "";
  env.NODE_OPTIONS = `${existingNodeOptions}--require ${JSON.stringify(preloadPath)}`.trim();
}

const child = spawn(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env,
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
