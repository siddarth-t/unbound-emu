import { build } from "esbuild";
import { mkdir, readFile, writeFile, cp } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/app.ts"],
  outfile: "dist/app.js",
  bundle: true,
  format: "iife",
  target: "es2022",
  minify: true,
});
await cp("public", "dist", { recursive: true });
await cp("src/style.css", "dist/style.css");
await cp("assets.lock.json", "dist/assets.lock.json");
await cp("THIRD_PARTY_NOTICES", "dist/THIRD_PARTY_NOTICES");
await cp("licenses", "dist/licenses", { recursive: true });
await writeFile("dist/index.html", await readFile("src/index.html", "utf8"));
console.log("Built dist/");

const { createHash } = await import("node:crypto");
const buildId = createHash("sha256")
  .update(await readFile("dist/app.js"))
  .update(await readFile("assets.lock.json"))
  .digest("hex")
  .slice(0, 16);
await writeFile(
  "dist/sw.js",
  (await readFile("public/sw.js", "utf8")).replace("__BUILD__", buildId),
);
let notices = await readFile("THIRD_PARTY_NOTICES", "utf8");
for (const file of [
  "GPL-3.0.txt",
  "GPL-2.0.txt",
  "MPL-2.0.txt",
  "genesis_plus_gx.txt",
  "mupen64plus_next.txt",
])
  notices +=
    "\n\n" + file + "\n" + (await readFile("licenses/" + file, "utf8"));
await writeFile("dist/THIRD_PARTY_NOTICES", notices);
