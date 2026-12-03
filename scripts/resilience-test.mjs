import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  headless: true,
});
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await page.route("**/vendor/emulator.min.js", (r) =>
    r.fulfill({ body: "corrupt", contentType: "text/javascript" }),
  );
  await page.goto("http://127.0.0.1:4173");
  await page.locator("#roms").setInputFiles(".artifacts/roms/unbound-gba.gba");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() =>
    document
      .querySelector("#notice")
      .textContent.includes("integrity verification"),
  );
  assert.equal(await page.locator("#library").isVisible(), true);
  console.log("PASS corrupt asset rejected and library recovered");
  await context.close();
  const cached = await browser.newContext();
  const p = await cached.newPage();
  await p.goto("http://127.0.0.1:4173");
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.locator("#roms").setInputFiles(".artifacts/roms/unbound-gba.gba");
  await p.getByRole("button", { name: "Play", exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector("#notice").textContent === "",
    null,
    { timeout: 60000 },
  );
  await p.locator("#exit").click();
  await cached.setOffline(true);
  await p.reload();
  await p.getByRole("button", { name: "Play", exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector("#notice").textContent === "",
    null,
    { timeout: 60000 },
  );
  console.log("PASS cached web application starts core offline");
  await p.screenshot({ path: ".artifacts/cached-offline.png" });
  await cached.close();
} catch (e) {
  process.exitCode = 1;
  console.error(e);
} finally {
  await browser.close();
}
