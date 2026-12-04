// Opt-in preparation: local Panda3DS build + pinned public Gecko browser build.
// See docs/experimental-consoles.md for source, patches and redistribution notes.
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
for (const [name, remote, sha] of [
  [
    "gecko-loader.js",
    "gecko_web.js",
    "cb2c9efca18a96a4d80208ac7068d95e5623ee5a4dd25de19ef93b99ab02b0fc",
  ],
  [
    "gecko-wasm.data",
    "gecko_web_bg.wasm",
    "6148c5148b6ac072269ebefae220d119803dcff6a487e19357f08a78ceffbbd2",
  ],
]) {
  const url = "https://gecko.layle.dev/pkg/" + remote;
  const response = await fetch(url);
  if (!response.ok) throw Error("Download failed: " + url);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== sha)
    throw Error(
      "Gecko build changed; review source/provenance before updating pins",
    );
  specs.push([name, bytes, url]);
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
  "public/experimental-assets.json",
  JSON.stringify({ assets }, null, 2) + "\n",
);
console.log(
  "Prepared experimental cores. Rebuild and explicitly select them in Export HTML.",
);
