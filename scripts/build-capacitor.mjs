import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = process.cwd();
const apiDir = path.join(rootDir, "src", "app", "api");
const backupDir = path.join(rootDir, ".cap-api-backup");
const nextDir = path.join(rootDir, ".next");
const outDir = path.join(rootDir, "out");
const androidDir = path.join(rootDir, "android");

function removeDirSafe(target) {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

let movedApi = false;
function restoreApi() {
  if (fs.existsSync(backupDir) && !fs.existsSync(apiDir)) {
    fs.renameSync(backupDir, apiDir);
    movedApi = false;
    console.log("[build-capacitor] Restored src/app/api");
  }
}

process.on("SIGINT", () => {
  restoreApi();
  process.exit(130);
});
process.on("SIGTERM", () => {
  restoreApi();
  process.exit(143);
});

// Recover if a prior interrupted build left backup around
if (fs.existsSync(backupDir) && !fs.existsSync(apiDir)) {
  fs.renameSync(backupDir, apiDir);
}

try {
  if (fs.existsSync(apiDir)) {
    removeDirSafe(backupDir);
    fs.renameSync(apiDir, backupDir);
    movedApi = true;
    console.log("[build-capacitor] Temporarily moved src/app/api -> .cap-api-backup");
  }

  removeDirSafe(nextDir);
  removeDirSafe(outDir);

  console.log("[build-capacitor] Running Next.js static export (CAPACITOR_BUILD=true)...");
  execSync("npx next build", {
    stdio: "inherit",
    env: {
      ...process.env,
      CAPACITOR_BUILD: "true",
    },
  });
} finally {
  if (movedApi) {
    restoreApi();
  }
}

if (fs.existsSync(androidDir)) {
  console.log("[build-capacitor] Syncing web assets into android/...");
  execSync("npx cap sync android", { stdio: "inherit" });
} else {
  console.log("[build-capacitor] android/ not present yet; run `npx cap add android` next.");
}
