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
// Keep the header and favicon available in standalone HTML without a network request.
const logo = await readFile("src/logo.svg", "utf8");
const svgUrl = (svg) =>
  "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
const shell = (await readFile("src/index.html", "utf8"))
  .replace("./logo.svg", svgUrl(logo))
  .replace(
    "./logo-mark.svg",
    svgUrl(logo.replace('<rect id="tile"', '<rect display="none"')),
  );
await writeFile("dist/index.html", shell);
// Experimental binaries are opt-in, and never fetched by a normal build.
try {
  const extra = JSON.parse(
    await readFile("public/experimental-assets.json", "utf8"),
  );
  const lock = JSON.parse(await readFile("assets.lock.json", "utf8"));
  for (const asset of extra.assets)
    await readFile("public/vendor/" + asset.path);
  lock.assets.push(...extra.assets);
  await writeFile("dist/assets.lock.json", JSON.stringify(lock, null, 2));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
console.log("Built dist/");

const { createHash } = await import("node:crypto");
const buildId = createHash("sha256")
  .update(shell)
  .update(await readFile("dist/style.css"))
  .update(await readFile("dist/app.js"))
  .update(await readFile("dist/assets.lock.json"))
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
