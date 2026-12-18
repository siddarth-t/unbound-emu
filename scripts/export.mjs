import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
await mkdir(".artifacts", { recursive: true });
await build({
  entryPoints: ["src/export.ts"],
  outfile: ".artifacts/export.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { renderBundle } = await import("../.artifacts/export.mjs");
const cores = process.argv.slice(2);
if (!cores.length) cores.push("mgba", "desmume");
if (
  cores.some(
    (c) =>
      ![
        "mgba",
        "desmume",
        "genesis_plus_gx",
        "mupen64plus_next",
        "pcsx_rearmed",
        "panda3ds",
        "gecko",
      ].includes(c),
  )
)
  throw Error(
    "Select mgba, desmume, genesis_plus_gx, mupen64plus_next, pcsx_rearmed, panda3ds or gecko",
  );
const lock = JSON.parse(await readFile("dist/assets.lock.json", "utf8"));
lock.assets = lock.assets.filter(
  (a) =>
    !a.path.startsWith("cores/") ||
    cores.some(
      (c) =>
        a.path.startsWith("cores/" + c + "-") ||
        a.path === "cores/reports/" + c + ".json",
    ),
);
for (const core of cores)
  if (!lock.assets.some((a) => a.path === "cores/" + core + "-wasm.data"))
    throw Error("Core not prepared: " + core);
const assets = {};
for (const a of lock.assets) {
  const bytes = await readFile("public/vendor/" + a.path);
  if (createHash("sha256").update(bytes).digest("hex") !== a.sha256)
    throw Error("Integrity failure: " + a.path);
  assets[a.path] = bytes.toString("base64");
}
const text = (path) => readFile("dist/" + path, "utf8");
const html = renderBundle({
  assets,
  lock,
  shell: await text("index.html"),
  app: await text("app.js"),
  css: await text("style.css"),
  notices: await text("THIRD_PARTY_NOTICES"),
});
const path = "dist/UnboundEMU-" + cores.join("-") + ".html";
await writeFile(path, html);
console.log(path, Buffer.byteLength(html) + " bytes");
