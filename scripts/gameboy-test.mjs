import { chromium } from "playwright";
import assert from "node:assert/strict";
import { gameboyProbe } from "./gameboy-probe.mjs";
import { ensureTestServer } from "./test-server.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const stop = await ensureTestServer(),
  b = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
try {
  const p = await b.newPage();
  await p.addInitScript(() =>
    Object.defineProperty(window, "EJS_GameManager", {
      configurable: true,
      set(C) {
        Object.defineProperty(window, "EJS_GameManager", {
          configurable: true,
          writable: true,
          value: class extends C {
            constructor(...a) {
              super(...a);
              window.testManager = this;
            }
          },
        });
      },
    }),
  );
  await p.goto(
    process.argv.includes("--offline")
      ? pathToFileURL(resolve("dist/UnboundEMU-mgba-desmume.html")).href
      : "http://127.0.0.1:4173",
  );
  if (process.argv.includes("--offline")) await p.context().setOffline(true);
  for (const color of [false, true]) {
    const name = color ? "color.gbc" : "mono.gb";
    await p.locator("#roms").setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: gameboyProbe(color),
    });
    await p
      .locator(".card")
      .filter({
        has: p.getByRole("heading", {
          name: color ? "color" : "mono",
          exact: true,
        }),
      })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await p.waitForFunction(
      () =>
        document
          .querySelector("#screen iframe")
          ?.contentDocument?.querySelector("[data-resume-game]") ||
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 20,
      null,
      { timeout: 60000 },
    );
    const f = p.frames().find((f) => f !== p.mainFrame());
    if (await f.locator("[data-resume-game]").isVisible())
      await f.locator("[data-resume-game]").click();
    await p.waitForFunction(
      () =>
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 30,
    );
    console.log(
      name,
      await f.evaluate(() => ({
        save: Array.from(testManager.getSaveFile() || []).slice(0, 4),
        width: testManager.getVideoDimensions("width"),
        height: testManager.getVideoDimensions("height"),
      })),
    );
    assert.equal(
      await f.evaluate(() => testManager.getVideoDimensions("width")),
      160,
    );
    assert.equal(await f.evaluate(() => testManager.getSaveFile()[0]), 0x42);
    await f.locator("canvas").click();
    await p.keyboard.down("KeyZ");
    await p.waitForTimeout(100);
    assert.equal(await f.evaluate(() => testManager.getSaveFile()[1] & 1), 0);
    await p.keyboard.up("KeyZ");
    await p.waitForTimeout(100);
    assert.equal(await f.evaluate(() => testManager.getSaveFile()[1] & 1), 1);
    const png = await f.locator("canvas").screenshot();
    const pixel = await p.evaluate(async (s) => {
      const img = new Image();
      img.src = "data:image/png;base64," + s;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0);
      return [...x.getImageData(c.width / 2, c.height / 2, 1, 1).data];
    }, png.toString("base64"));
    console.log(name, pixel);
    if (color) assert.ok(pixel[0] > 180 && pixel[1] < 90 && pixel[2] < 90);
    else assert.ok(pixel.slice(0, 3).every((v) => v < 90));
    await p.locator("#saveState").click();
    await p.waitForFunction(() =>
      document.querySelector("#notice").textContent.startsWith("State saved"),
    );
    await p.locator("#loadState").click();
    await p.waitForFunction(
      () => document.querySelector("#notice").textContent === "State restored",
    );
    await p.locator("#exit").click();
    await p.waitForFunction(
      () =>
        !document.querySelector("#library").hidden &&
        !document.querySelector("#screen iframe"),
    );
    // The cartridge backup must exist independently of the save state.
    assert.equal(
      await p.evaluate(
        () =>
          new Promise((resolve) => {
            const q = indexedDB.open("unboundemu");
            q.onsuccess = () => {
              const db = q.result,
                r = db.transaction("saves").objectStore("saves").getAll();
              r.onsuccess = () => {
                resolve(r.result.some((s) => s[0] === 0x42));
                db.close();
              };
            };
          }),
      ),
      true,
    );
    console.log(
      "PASS",
      name,
      "pixels, input, cartridge backup and state restore",
    );
  }
} finally {
  await b.close();
  await stop();
}
