import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(new URL(".", import.meta.url)));
const dest = process.argv[2] || path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
  "FoundryVTT", "Data", "modules", "cts-dnd-35-json-importer",
);

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, target);
    else fs.copyFileSync(src, target);
  }
}

if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
for (const entry of ["module.json", "README.md", "CHANGELOG.md", "LICENSE.txt", "scripts", "templates", "styles", "lib"]) {
  const src = path.join(root, entry);
  const target = path.join(dest, entry);
  if (fs.statSync(src).isDirectory()) copyDir(src, target);
  else fs.copyFileSync(src, target);
}
console.log(`Installed ${dest}`);
