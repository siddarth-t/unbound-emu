import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ensureTestServer } from "./test-server.mjs";
const stop = await ensureTestServer();
const browser = await chromium.launch({
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
});
const offline = process.argv.includes("--offline");
const page = await browser.newPage({ offline });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  const Original = window.AudioContext;
  if (!Original) return;
  window.__audio = [];
  window.AudioContext = class extends Original {
    constructor(...args) {
      super(...args);
      window.__audio.push(this);
    }
  };
});
try {
  await page.goto(
    offline
      ? pathToFileURL(resolve("dist/UnboundEMU-mgba-desmume.html")).href
      : "http://127.0.0.1:4173",
  );
  await page.locator("#roms").setInputFiles(".artifacts/roms/unbound-gba.gba");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(
    () =>
      Number(
        document
          .querySelector("#stats")
          .textContent.match(/Frames executed: (\d+)/)?.[1],
      ) > 30,
    null,
    { timeout: 60000 },
  );
  const frame = page.frames().find((f) => f !== page.mainFrame());

  await page.locator("#pause").click();
  await page.waitForFunction(
    () => document.querySelector("#pause").textContent === "Resume",
  );
  const frames = async () =>
    Number(
      (await page.locator("#stats").textContent()).match(
        /Frames executed: (\d+)/,
      )?.[1],
    );
  await page.waitForTimeout(1100);
  const frozen = await frames();
  await page.waitForTimeout(1100);
  assert.equal(await frames(), frozen);
  await page.locator("#pause").click();
  await page.waitForTimeout(1200);
  assert.notEqual(await frames(), frozen);
  assert.equal(
    await frame.getByRole("button", { name: "Play", exact: true }).isVisible(),
    false,
  );
  assert.equal(
    await frame.getByRole("button", { name: "Pause", exact: true }).isVisible(),
    false,
  );
  await frame.evaluate(async () => {
    if (!window.__audio?.length) throw Error("No audio contexts captured");
    await Promise.all(window.__audio.map((c) => c.suspend()));
  });
  await page.waitForFunction(
    () => document.querySelector("#pause").textContent === "Resume",
  );
  assert.equal(
    await frame
      .getByRole("button", {
        name: "Click to start / resume game",
        exact: true,
      })
      .isVisible(),
    true,
  );
  await page.locator("#pause").click();
  await page.waitForFunction(
    () => document.querySelector("#pause").textContent === "Pause",
  );
  assert.equal(
    await frame
      .getByRole("button", {
        name: "Click to start / resume game",
        exact: true,
      })
      .count(),
    0,
  );
  await frame.evaluate(async () => {
    await Promise.all(window.__audio.map((c) => c.suspend()));
  });
  await frame
    .getByRole("button", { name: "Click to start / resume game", exact: true })
    .click();
  await page.waitForFunction(
    () => document.querySelector("#pause").textContent === "Pause",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS outer pause/resume, hidden duplicate buttons, suspended audio detection and both resume paths",
  );
} finally {
  await browser.close();
  stop();
}
