import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const srcDir = path.join(rootDir, "node_modules", "sql.js", "dist");
const publicDir = path.join(rootDir, "public");

if (!fs.existsSync(srcDir)) {
  console.warn("[copy-sqljs-assets] sql.js dist directory not found, skipping.");
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });

for (const fileName of ["sql-wasm.js", "sql-wasm.wasm"]) {
  const from = path.join(srcDir, fileName);
  const to = path.join(publicDir, fileName);
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, to);
    console.log(`[copy-sqljs-assets] Copied ${fileName} -> public/${fileName}`);
  } else {
    console.warn(`[copy-sqljs-assets] Missing ${from}`);
  }
}
