import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const base = "https://cdn.emulatorjs.org/4.2.3/data/";
const paths = [
  "loader.js",
  "emulator.min.js",
  "emulator.min.css",
  "compression/extract7z.js",
  "compression/extractzip.js",
  ...[
    "mgba",
    "desmume",
    "genesis_plus_gx",
    "mupen64plus_next",
    "pcsx_rearmed",
  ].flatMap((c) => [
    "cores/" + c + "-wasm.data",
    "cores/" + c + "-legacy-wasm.data",
    "cores/reports/" + c + ".json",
  ]),
];
const manifest = { version: "4.2.3", assets: [] };
let lock;
try {
  lock = JSON.parse(await readFile("assets.lock.json", "utf8"));
} catch {}
for (const path of paths) {
  const url = base + path;
  const r = await fetch(url);
  if (!r.ok) throw Error(url + ": " + r.status);
  const bytes = Buffer.from(await r.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const expected = lock?.assets.find((a) => a.path === path);
  if (lock && (!expected || expected.sha256 !== sha256))
    throw Error("Integrity mismatch: " + path);
  await mkdir("public/vendor/" + path.split("/").slice(0, -1).join("/"), {
    recursive: true,
  });
  await writeFile("public/vendor/" + path, bytes);
  manifest.assets.push({ path, url, bytes: bytes.length, sha256 });
  console.log(path, bytes.length);
}
if (!lock)
  await writeFile("assets.lock.json", JSON.stringify(manifest, null, 2) + "\n");
