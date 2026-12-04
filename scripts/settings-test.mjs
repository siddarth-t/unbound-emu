import { ensureTestServer } from "./test-server.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const engine =
  process.argv.slice(2).find((arg) => !arg.startsWith("--")) ||
  (process.platform === "win32" ? "msedge" : "chromium");
const stopServer = await ensureTestServer();
const browser = await chromium.launch({
  ...(engine === "chromium" ? {} : { channel: engine }),
  headless: true,
});
const context = await browser.newContext({
  serviceWorkers: "block",
  offline: process.argv.includes("--offline"),
});
const p = await context.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("dialog", (d) => d.accept());
const setRange = async (id, value) =>
  p.locator('[id="' + id + '"]').evaluate((el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
try {
  await p.goto(
    process.argv.includes("--offline")
      ? pathToFileURL(resolve("dist/UnboundEMU-mgba-desmume.html")).href
      : "http://127.0.0.1:4173",
  );
  await p.locator("#appSettings").click();
  await setRange("setting-speed", 3);
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  await p
    .locator("#roms")
    .setInputFiles([
      ".artifacts/roms/unbound-gba.gba",
      ".artifacts/roms/unbound-nds.nds",
    ]);
  await p.waitForFunction(
    () => document.querySelectorAll(".card").length === 2,
  );
  const gba = p.locator(".card").filter({
    has: p.getByRole("heading", { name: "unbound-gba", exact: true }),
  });
  await gba.getByRole("button", { name: "Game settings", exact: true }).click();
  await p.locator("#settingsDialog").waitFor({ state: "visible" });
  assert.equal(await p.locator('[id="setting-speed"]').isDisabled(), true);
  await p
    .getByRole("checkbox", {
      name: "Use global: Fast-forward multiplier",
      exact: true,
    })
    .uncheck();
  await setRange("setting-speed", 5);
  await p.getByRole("button", { name: "Keymapping", exact: true }).click();
  await p
    .getByRole("button", { name: "Shared shortcuts", exact: true })
    .click();
  await p
    .getByRole("checkbox", {
      name: "Use global: Toggle fast-forward",
      exact: true,
    })
    .uncheck();
  await p.locator('[id="setting-hotkey.speed"]').click();
  await p.keyboard.press("KeyF");
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  await gba.getByRole("button", { name: "Play", exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector("#notice").textContent === "",
    null,
    { timeout: 60000 },
  );
  assert.equal(await p.locator("#speed").inputValue(), "5");
  assert.equal(await p.locator("#speedToggle").isChecked(), false);
  const frame = p.frames().find((f) => f !== p.mainFrame());
  await frame.locator("canvas").click();
  await p.keyboard.down("KeyF");
  assert.equal(await p.locator("#speedToggle").isChecked(), true);
  await p.keyboard.down("KeyF");
  assert.equal(await p.locator("#speedToggle").isChecked(), true);
  await p.keyboard.up("KeyF");
  await p.keyboard.press("KeyF");
  assert.equal(await p.locator("#speedToggle").isChecked(), false);
  await p.keyboard.press("Space");
  assert.equal(await p.locator("#speedToggle").isChecked(), false);
  await p.locator("#gameSettings").click();
  await p.getByRole("button", { name: "Audio", exact: true }).click();
  await p.screenshot({ path: ".artifacts/settings-panel.png" });
  await p.locator("#closeSettings").click();
  await p.locator("#exit").click();
  await p.waitForFunction(() => !document.querySelector("#library").hidden);
  await p.reload();
  await p.waitForFunction(
    () => document.querySelectorAll(".card").length === 2,
  );
  await p
    .locator(".card")
    .filter({
      has: p.getByRole("heading", { name: "unbound-nds", exact: true }),
    })
    .getByRole("button", { name: "Play", exact: true })
    .click();
  await p.waitForFunction(
    () => document.querySelector("#notice").textContent === "",
    null,
    { timeout: 60000 },
  );
  assert.equal(await p.locator("#speed").inputValue(), "3");
  await p.locator("#gameSettings").click();
  await p.getByRole("button", { name: "Display", exact: true }).click();
  await p
    .getByRole("checkbox", {
      name: "Use global: DS screen layout",
      exact: true,
    })
    .uncheck();
  await p.locator('[id="setting-dsLayout"]').selectOption("left/right");
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  await p.waitForTimeout(1000);
  await p.screenshot({ path: ".artifacts/ds-horizontal.png" });
  await p.locator("#exit").click();
  assert.deepEqual(errors, []);
  console.log(
    "PASS global settings, isolated game override, persistence, iframe hotkey toggle/repeat and DS layout",
  );
} catch (e) {
  console.error("NOTICE", await p.locator("#notice").textContent());
  console.error("SETTINGS", await p.locator("#settingsError").textContent());
  throw e;
} finally {
  await browser.close();
  stopServer();
}
