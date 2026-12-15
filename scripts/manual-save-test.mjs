import { pandaSaveProbe } from "./panda-save-probe.mjs";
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
  await next.p.locator("#slot").selectOption("9");
  await next.p.locator("#saveState").click();
  await next.p.getByText("State saved in slot 9").waitFor();
  await next.p.locator("#exit").click();
  await next.p.locator("#library").waitFor();
  await next.p.reload();
  await next.p.getByRole("button", { name: "Play", exact: true }).click();
  const fresh = await ready(next.p);
  assert.equal(await card(fresh), 0);
  await next.p.locator("#pause").click();
  await next.p.locator("#slot").selectOption("9");
  await next.p.locator("#loadState").click();
  await next.p.getByText("State restored").waitFor();
  assert.equal(await card(fresh), 1);
  assert.ok(await fresh.evaluate(() => unbound.paused));
  const at = await fresh.evaluate(() => unbound.frames);
  await next.p.locator("#pause").click();
  await fresh.waitForFunction((n) => unbound.frames > n + 5, at);
  assert.equal(await card(fresh), 1);
  console.log(
    "PASS GameCube slot 9 after reload, paused restore and resumed emulation",
  );
  await next.p.locator("#exit").click();
  await next.p.locator("#library").waitFor();
  await noCartridgeCopies(next.p);
  await next.p.context().close();
  console.log(
    "PASS Slot A read, write, download and import across clean profiles",
  );

  const program = pandaSaveProbe();
  const first = await launch("test.3dsx", program);
  assert.ok(await first.p.locator("#saveState").isHidden());
  const counter = (frame) =>
    frame.evaluate(
      () => unbound.module.FS.readFile("/libsdl/Alber/game/SaveData/p")[0],
    );
  assert.equal(await counter(first.f), 1);
  // Also check nested files and empty directories in the SD archive.
  await first.f.evaluate(() => {
    const fs = unbound.module.FS,
      dir = "/libsdl/Alber/game/";
    fs.mkdirTree(dir + "SaveData/slot");
    fs.mkdirTree(dir + "SDMC/empty");
    fs.writeFile(dir + "SaveData/slot/main", new Uint8Array([42, 0, 255]));
    fs.writeFile(dir + "SDMC/extra", new Uint8Array([9]));
  });
  const file = await backup(first.p);
  await first.p.context().close();
  const second = await launch("test.3dsx", program);
  await second.p.locator("#saveFile").setInputFiles(cardFile);
  await second.p.getByText(/Choose a valid UnboundEMU save/).waitFor();
  assert.ok(!second.f.isDetached());
  assert.equal(await counter(second.f), 1);
  const after = await restore(second.p, file);
  assert.equal(
    await counter(after),
    2,
    "The 3DS program read and incremented its imported save",
  );
  assert.deepEqual(
    await after.evaluate(() => {
      const fs = unbound.module.FS,
        dir = "/libsdl/Alber/game/";
      return [
        ["SaveData/slot/main", "SDMC/extra"].map((name) =>
          Array.from(fs.readFile(dir + name)),
        ),
        fs.isDir(fs.stat(dir + "SDMC/empty").mode),
      ];
    }),
    [[[42, 0, 255], [9]], true],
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
