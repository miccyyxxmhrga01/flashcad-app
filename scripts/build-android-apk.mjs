import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = process.cwd();
const androidDir = path.join(rootDir, "android");
const assetsIndex = path.join(
  androidDir,
  "app",
  "src",
  "main",
  "assets",
  "public",
  "index.html"
);

if (!fs.existsSync(androidDir)) {
  console.error("[apk-debug] android/ directory missing. Run `npx cap add android` first.");
  process.exit(1);
}

if (!fs.existsSync(assetsIndex)) {
  console.error(
    "[apk-debug] Android web assets missing. Run `npm run build:android` before building the APK."
  );
  process.exit(1);
}

function resolveSdkPath() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Android", "Sdk")
      : "",
    process.env.HOME ? path.join(process.env.HOME, "Library", "Android", "sdk") : "",
    process.env.HOME ? path.join(process.env.HOME, "Android", "Sdk") : "",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || "";
}

const sdkPath = resolveSdkPath();
if (!sdkPath) {
  console.error("[apk-debug] Android SDK not found. Set ANDROID_HOME.");
  process.exit(1);
}

const escapedSdk = sdkPath.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
fs.writeFileSync(
  path.join(androidDir, "local.properties"),
  `sdk.dir=${escapedSdk}\n`,
  "utf8"
);
console.log(`[apk-debug] Wrote android/local.properties -> ${sdkPath}`);

function resolveJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(process.env.JAVA_HOME)) {
    return process.env.JAVA_HOME;
  }
  const jbrPath = "C:\\Program Files\\Android\\Android Studio\\jbr";
  if (fs.existsSync(path.join(jbrPath, "bin", "java.exe"))) {
    return jbrPath;
  }
  const adoptiumDir = "C:\\Program Files\\Eclipse Adoptium";
  if (fs.existsSync(adoptiumDir)) {
    const jdks = fs
      .readdirSync(adoptiumDir)
      .filter((d) => fs.existsSync(path.join(adoptiumDir, d, "bin", "java.exe")))
      .sort((a, b) => {
        const score = (name) =>
          name.includes("jdk-21") ? 0 : name.includes("jdk-17") ? 1 : 2;
        return score(a) - score(b);
      });
    if (jdks.length > 0) {
      return path.join(adoptiumDir, jdks[0]);
    }
  }
  return "";
}

const javaHome = resolveJavaHome();
if (javaHome) {
  console.log(`[apk-debug] Using JAVA_HOME -> ${javaHome}`);
}

const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
execSync(`${gradlew} assembleDebug`, {
  cwd: androidDir,
  stdio: "inherit",
  env: {
    ...process.env,
    ...(javaHome ? { JAVA_HOME: javaHome } : {}),
    ANDROID_HOME: sdkPath,
    ANDROID_SDK_ROOT: sdkPath,
  },
});

const apkPath = path.join(
  androidDir,
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk"
);

if (!fs.existsSync(apkPath)) {
  console.error("[apk-debug] Build completed but APK not found at expected path:", apkPath);
  process.exit(1);
}

const stats = fs.statSync(apkPath);
console.log(
  `[apk-debug] Built ${apkPath} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`
);
