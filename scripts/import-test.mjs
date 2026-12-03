import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  let manifestRequests = 0;
  await page.route("**/assets.lock.json", (r) => {
    manifestRequests++;
    return r.abort();
  });
  await page.goto("http://127.0.0.1:4173");
  await page.locator("#roms").setInputFiles(".artifacts/roms/unbound-gba.gba");
  await page.waitForFunction(
    () => document.querySelectorAll(".card").length === 1,
  );
  assert.equal(manifestRequests, 0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() =>
    document
      .querySelector("#notice")
      .textContent.includes("Start the local preview server"),
  );
  assert.equal(await page.locator("#library").isVisible(), true);
  console.log(
    "PASS local import requires no manifest request; unavailable core assets produce actionable error",
  );
} finally {
  await browser.close();
}
