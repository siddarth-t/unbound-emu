import assert from "node:assert/strict";
import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import { gamecubeCardProbe } from "./gamecube-card-probe.mjs";
import { ensureTestServer } from "./test-server.mjs";

const offline = process.argv.includes("--offline");
const stop = offline ? () => {} : await ensureTestServer();
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
const errors = [];
const url = offline
  ? pathToFileURL(
      resolve(
        "dist/UnboundEMU-mgba-desmume-genesis_plus_gx-mupen64plus_next-panda3ds-gecko.html",
      ),
    ).href
  : "http://127.0.0.1:4173/";
async function launch(name, buffer) {
  const p = await browser.newPage({
    offline,
    acceptDownloads: true,
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(20000);
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.locator("#appSettings:enabled").waitFor();
  await p
    .locator("#roms")
    .setInputFiles({ name, mimeType: "application/octet-stream", buffer });
  await p.getByRole("button", { name: "Play", exact: true }).click();
  const f = await ready(p);
  return { p, f };
}
async function ready(p) {
  await p.locator('#screen iframe[aria-busy="false"]').waitFor();
  await p.locator("#exportSave:enabled").waitFor();
  const f = p.frames().find((frame) => frame !== p.mainFrame());
  await f.waitForFunction(() => unbound.frames >= 6);
  return f;
}
async function backup(p) {
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.locator("#exportSave").click(),
  ]);
  assert.match(download.suggestedFilename(), /\.ue-save$/);
  return {
    name: download.suggestedFilename(),
    mimeType: "application/octet-stream",
    buffer: await readFile(await download.path()),
  };
}
async function restore(p, file) {
  const detached = p.waitForEvent("framedetached");
  await p.locator("#saveFile").setInputFiles(file);
  await detached;
  return ready(p);
}
async function noCartridgeCopies(p) {
  const count = await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("unboundemu");
        req.onsuccess = () => {
          const db = req.result,
            current = db.transaction("saves").objectStore("saves").count();
          current.onsuccess = () => {
            resolve(current.result);
            db.close();
          };
          current.onerror = () => reject(current.error);
        };
      }),
  );
  assert.equal(count, 0);
}
try {
  const card = (frame) => frame.evaluate(() => unbound.engine.export_card()[0]);
  const dol = gamecubeCardProbe();
  const gc = await launch("card.dol", dol);
  assert.equal(await card(gc.f), 0);
  const cardFile = await backup(gc.p);
  await gc.p.context().close();
  const next = await launch("card.dol", dol);
  assert.equal(await card(next.f), 0);
  const loaded = await restore(next.p, cardFile);
  assert.equal(await card(loaded), 1);
  await next.p.locator("#exit").click();
  await next.p.locator("#library").waitFor();
  await noCartridgeCopies(next.p);
  await next.p.context().close();
  console.log(
    "PASS Slot A read, write, download and import across clean profiles",
  );

  // The idle homebrew loop has no save menu. Supply test files through the
  // real emulated filesystem, including the archive metadata and SD data.
  const idle = Buffer.alloc(56 + 4096);
  idle.write("3DSX");
  idle.writeUInt16LE(32, 4);
  idle.writeUInt16LE(8, 6);
  idle.writeUInt32LE(4096, 16);
  idle.writeUInt32LE(0xeafffffe, 56);
  const first = await launch("test.3dsx", idle);
  assert.ok(await first.p.locator("#saveState").isHidden());
  await first.p.locator("#exportSave").click();
  await first.p.getByText(/No save data yet/).waitFor();
  await first.f.evaluate(() => {
    const fs = unbound.module.FS,
      dir = "/libsdl/Alber/game/";
    fs.mkdirTree(dir + "SaveData/slot");
    fs.mkdirTree(dir + "SDMC/empty");
    fs.writeFile(dir + "SaveData/slot/main", new Uint8Array([42, 0, 255]));
    fs.writeFile(dir + "SDMC/extra", new Uint8Array([9]));
    fs.writeFile(dir + "FormatInfo/SaveData.format", new Uint8Array([1, 2]));
  });
  const file = await backup(first.p);
  await first.p.context().close();
  const second = await launch("test.3dsx", idle);
  await second.p.locator("#saveFile").setInputFiles(cardFile);
  await second.p.getByText(/Choose a valid UnboundEMU save/).waitFor();
  assert.ok(!second.f.isDetached());
  const after = await restore(second.p, file);
  assert.deepEqual(
    await after.evaluate(() => {
      const fs = unbound.module.FS,
        dir = "/libsdl/Alber/game/";
      return [
        ["SaveData/slot/main", "SDMC/extra", "FormatInfo/SaveData.format"].map(
          (name) => Array.from(fs.readFile(dir + name)),
        ),
        fs.isDir(fs.stat(dir + "SDMC/empty").mode),
      ];
    }),
    [[[42, 0, 255], [9], [1, 2]], true],
  );
  await second.p.locator("#exit").click();
  await second.p.locator("#library").waitFor();
  await noCartridgeCopies(second.p);
  assert.deepEqual(errors, []);
  console.log(
    "PASS 3DS archive, format record, SD data, cross-game rejection and no periodic save copies",
  );
} finally {
  await browser.close();
  stop();
}
