import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(new URL(".", import.meta.url)));
const requireFromSystem = createRequire(path.join("F:\\AGprojects\\FoundryModules\\CTS-DND-35", "package.json"));
const archiver = requireFromSystem("archiver");

const moduleJson = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const dist = path.join(root, "dist");
fs.mkdirSync(dist, { recursive: true });

const zipPath = path.join(dist, `${moduleJson.id}.zip`);
if (fs.existsSync(zipPath)) fs.rmSync(zipPath);

const output = fs.createWriteStream(zipPath);
const archive = archiver("zip", { zlib: { level: 9 } });
archive.pipe(output);

const include = ["module.json", "README.md", "CHANGELOG.md", "LICENSE.txt", "scripts", "templates", "styles", "lib"];
for (const entry of include) {
  const full = path.join(root, entry);
  if (!fs.existsSync(full)) continue;
  const stat = fs.statSync(full);
  if (stat.isDirectory()) archive.directory(full, `${moduleJson.id}/${entry}`);
  else archive.file(full, { name: `${moduleJson.id}/${entry}` });
}

await archive.finalize();
await new Promise((resolve, reject) => {
  output.on("close", resolve);
  output.on("error", reject);
});

fs.copyFileSync(path.join(root, "module.json"), path.join(dist, "module.json"));
console.log(`Packaged ${zipPath}`);
