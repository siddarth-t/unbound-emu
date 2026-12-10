// Original synthetic bytes only; no commercial game data.
import { chromium } from "playwright";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { ensureTestServer } from "./test-server.mjs";
import assert from "node:assert/strict";
await build({
  entryPoints: ["src/storage.ts"],
  outfile: ".artifacts/storage-test.js",
  bundle: true,
  format: "iife",
  globalName: "storage",
});
const stop = await ensureTestServer();
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:4173");
  await p.addScriptTag({
    content: await readFile(".artifacts/storage-test.js", "utf8"),
  });
  const result = await p.evaluate(async () => {
    await storage.openStorage();
    const bytes = new Uint8Array(140 * 1024 * 1024);
    bytes[0] = 55;
    bytes[bytes.length - 1] = 99;
    const game = {
      id: "large-storage-probe",
      title: "Original storage probe",
      console: "3ds",
      filename: "probe.3dsx",
      bytes: bytes.length,
      favorite: false,
      lastPlayed: 0,
      playtime: 0,
      genre: "",
      year: "",
    };
    await storage.importGame(game, bytes);
    const saved = await storage.get("roms", game.id);
    const restored = await storage.getRom(game.id);
    const large = [
      saved instanceof Blob,
      restored.length,
      restored[0],
      restored.at(-1),
    ];
    await storage.put("roms", "legacy-probe", new Uint8Array([4, 5, 6]));
    const legacy = [...(await storage.getRom("legacy-probe"))];
    await storage.remove(game);
    await storage.remove({ ...game, id: "legacy-probe" });
    return {
      large,
      legacy,
      removed: (await storage.getRom(game.id)) === undefined,
    };
  });
  assert.deepEqual(result, {
    large: [true, 140 * 1024 * 1024, 55, 99],
    legacy: [4, 5, 6],
    removed: true,
  });
  console.log("PASS large ROM Blob round-trip, legacy bytes and deletion");
} finally {
  await b.close();
  stop();
}
