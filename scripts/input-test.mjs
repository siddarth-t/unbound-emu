import { ensureTestServer } from "./test-server.mjs";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const stopServer = await ensureTestServer();
const browser = await chromium.launch({
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  headless: true,
});
const context = await browser.newContext({ serviceWorkers: "block" });
const p = await context.newPage();
try {
  await p.route("**/__seed", (r) =>
    r.fulfill({
      body: "<!doctype html><title>Migration fixture</title>",
      contentType: "text/html",
    }),
  );
  await p.goto("http://127.0.0.1:4173/__seed");
  await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("unboundemu", 1);
        r.onupgradeneeded = () => {
          for (const name of ["games", "roms", "saves", "states"])
            r.result.createObjectStore(name);
        };
        r.onsuccess = () => {
          const db = r.result;
          const tx = db.transaction(["saves", "states"], "readwrite");
          tx.objectStore("saves").put(new Uint8Array([42]), "legacy");
          tx.objectStore("states").put({ marker: "preserved" }, "legacy:1");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await p.goto("http://127.0.0.1:4173");
  await p.waitForFunction(
    () => !document.querySelector("#appSettings").disabled,
  );
  const migrated = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open("unboundemu", 2);
        r.onsuccess = () => {
          const db = r.result;
          const q = db
            .transaction("states")
            .objectStore("states")
            .get("legacy:1");
          q.onsuccess = () => {
            resolve({
              version: db.version,
              marker: q.result.marker,
              settings: db.objectStoreNames.contains("settings"),
            });
            db.close();
          };
        };
      }),
  );
  assert.deepEqual(migrated, {
    version: 2,
    marker: "preserved",
    settings: true,
  });
  await p.locator("#roms").setInputFiles(".artifacts/roms/unbound-gba.gba");
  await p
    .locator(".card")
    .getByRole("button", { name: "Game settings", exact: true })
    .click();
  await p.locator("#settingsDialog").waitFor({ state: "visible" });
  await p.getByRole("button", { name: "Keymapping", exact: true }).click();
  await p
    .getByRole("checkbox", {
      name: "Use global: Game Boy Advance — A",
      exact: true,
    })
    .uncheck();
  await p.locator('[id="setting-key.gba.a"]').click();
  await p.keyboard.press("KeyB");
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  await p
    .locator(".card")
    .getByRole("button", { name: "Play", exact: true })
    .click();
  await p.waitForFunction(
    () =>
      Number(
        document
          .querySelector("#stats")
          .textContent.match(/Frames executed: (\d+)/)?.[1],
      ) > 30,
    null,
    { timeout: 60000 },
  );
  const f = p.frames().find((f) => f !== p.mainFrame());
  await f.locator("canvas").click();
  async function keypad() {
    await p.waitForTimeout(100);
    const download = p.waitForEvent("download");
    await p.locator("#exportSave").evaluate((el) => el.click());
    const d = await download;
    await d.saveAs(".artifacts/input-probe.sav");
    return (await readFile(".artifacts/input-probe.sav"))[1];
  }
  assert.equal((await keypad()) & 1, 1);
  await p.keyboard.down("KeyB");
  assert.equal((await keypad()) & 1, 0);
  await p.keyboard.up("KeyB");
  assert.equal((await keypad()) & 1, 1);
  await p.keyboard.down("KeyZ");
  assert.equal((await keypad()) & 1, 1);
  await p.keyboard.up("KeyZ");
  await p.keyboard.down("KeyB");
  assert.equal((await keypad()) & 1, 0);
  await p.locator("#gameSettings").click();
  await p.locator("#settingsDialog").waitFor({ state: "visible" });
  await p.locator("#closeSettings").click();
  assert.equal((await keypad()) & 1, 1);
  await p.keyboard.up("KeyB");
  console.log(
    "PASS v1 storage migration, real GBA input remap, old binding suppression and release on settings",
  );
} catch (e) {
  console.error(await p.locator("#notice").textContent());
  throw e;
} finally {
  await browser.close();
  stopServer();
}
