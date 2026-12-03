import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({
  offline: true,
  viewport: { width: 1280, height: 1000 },
});
const page = await context.newPage();
let requests = [];
page.on("request", (r) => {
  if (/^https?:/.test(r.url())) requests.push(r.url());
});
page.on("pageerror", (e) => console.log("ERROR", e.message));
try {
  const start = performance.now();
  await page.goto(
    pathToFileURL(resolve("dist/UnboundEMU-mgba-desmume.html")).href,
  );
  await page
    .locator("#roms")
    .setInputFiles([
      ".artifacts/roms/unbound-gba.gba",
      ".artifacts/roms/unbound-nds.nds",
    ]);
  await page.waitForFunction(
    () => document.querySelectorAll(".card").length === 2,
  );
  console.log("OFFLINE IMPORT", Math.round(performance.now() - start) + "ms");
  for (const name of ["unbound-gba", "unbound-nds"]) {
    await page
      .locator(".card")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector("#notice").textContent === "",
      {},
      { timeout: 60000 },
    );
    await page.waitForTimeout(1200);
    console.log(name, await page.locator("#stats").textContent());
    await page.screenshot({ path: ".artifacts/offline-" + name + ".png" });
    await page.locator("#saveState").click();
    await page.waitForFunction(() =>
      document.querySelector("#notice").textContent.startsWith("State saved"),
    );
    await page.locator("#loadState").click();
    await page.waitForFunction(
      () => document.querySelector("#notice").textContent === "State restored",
    );
    const event = page.waitForEvent("download", { timeout: 8000 });
    await page.locator("#exportSave").click();
    try {
      const d = await event;
      await d.saveAs(".artifacts/offline-" + name + ".sav");
      console.log(
        "OFFLINE SAVE",
        name,
        (await readFile(".artifacts/offline-" + name + ".sav")).length,
      );
    } catch (e) {
      console.log(
        "SAVE UNAVAILABLE",
        name,
        await page.locator("#notice").textContent(),
      );
    }
    await page.locator("#exit").click();
    await page.waitForFunction(
      () => !document.querySelector("#library").hidden,
    );
  }
  assert.equal(requests.length, 0);
  console.log("OFFLINE NETWORK REQUESTS", requests.length);
  await page.locator("#settings").click();
  await page.locator("#exportConsoles input[value=desmume]").uncheck();
  const event = page.waitForEvent("download");
  await page.locator("#downloadHtml").click();
  const d = await event;
  await d.saveAs(".artifacts/selective-gba.html");
  console.log(
    "SELECTIVE EXPORT",
    (await readFile(".artifacts/selective-gba.html")).length,
  );
} catch (e) {
  console.log("FAIL", e.stack, await page.locator("#notice").textContent());
  await page.screenshot({ path: ".artifacts/offline-failure.png" });
  process.exitCode = 1;
} finally {
  await browser.close();
}
