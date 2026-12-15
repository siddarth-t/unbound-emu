// Opt-in preparation from local, documented Panda3DS and patched Gecko builds.
// See docs/3ds-gamecube.md for source, patches and redistribution notes.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
const root = process.argv[2] || process.env.UNBOUND_PANDA_ROOT;
if (!root)
  throw Error(
    "Pass the panda3ds-webxr source directory containing build-core/AlberWeb.js and .wasm",
  );
const specs = [
  [
    "panda3ds-loader.js",
    await readFile(join(root, "build-core/AlberWeb.js")),
    "local Panda3DS build",
  ],
  [
    "panda3ds-wasm.data",
    await readFile(join(root, "build-core/AlberWeb.wasm")),
    "local Panda3DS build",
  ],
];
const geckoRoot = process.argv[3] || process.env.UNBOUND_GECKO_ROOT;
if (!geckoRoot)
  throw Error(
    "Pass the patched Gecko source directory as the second argument; the old public DOL-only build is not supported",
  );
for (const [name, file] of [
  ["gecko-loader.js", "gecko_web.js"],
  ["gecko-wasm.data", "gecko_web_bg.wasm"],
]) {
  specs.push([
    name,
    await readFile(join(geckoRoot, "crates/web/pkg", file)),
    "local Gecko disc-enabled build",
  ]);
}
const loader = specs
  .find(([name]) => name === "gecko-loader.js")[1]
  .toString("utf8");
for (const name of ["export_card", "save_snapshot", "restore_snapshot"]) {
  if (!loader.includes("export function " + name + "("))
    throw Error(
      "Rebuild Gecko with the current engines/gecko-disc.patch before preparing assets.",
    );
}
const assets = [];
await mkdir("public/vendor/cores", { recursive: true });
for (const [name, bytes, url] of specs) {
  const path = "cores/" + name;
  await writeFile("public/vendor/" + path, bytes);
  assets.push({
    path,
    url,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}
await writeFile(
  "public/optional-assets.json",
  JSON.stringify({ assets }, null, 2) + "\n",
);
console.log(
  "Prepared 3DS and GameCube cores. Rebuild and explicitly select them in Export HTML.",
);
