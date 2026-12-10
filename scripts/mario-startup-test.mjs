import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { ensureTestServer } from "./test-server.mjs";
const file = process.argv[2];
if (!file)
  throw Error(
    "Usage: node scripts/mario-startup-test.mjs <local Mario 3D Land file>",
  );
await mkdir(".artifacts/engine-lab", { recursive: true });
const stop = await ensureTestServer();
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 1500));
  });
  await p.goto("http://127.0.0.1:4173");
  await p.locator("#roms").setInputFiles(file);
  await p
    .getByRole("button", { name: "Play", exact: true })
    .click({ timeout: 120000 });
  await p.waitForTimeout(20000);
  const f = p.frames().find((f) => f !== p.mainFrame());
  assert.equal(
    await f.evaluate(() => unbound.softwareVertex),
    true,
    "3DS defaults to compatibility mode",
  );
  await f.locator("canvas").click();
  for (let i = 0; i < 20; i++) {
    await p.keyboard.down("KeyZ");
    await p.waitForTimeout(180);
    await p.keyboard.up("KeyZ");
    await p.waitForTimeout(1000);
  }
  await p.waitForTimeout(5000);
  assert.equal(
    await f.evaluate(() => !!unbound.failed),
    false,
    "Engine crashed during Mario startup",
  );
  console.log(
    await f?.evaluate(() => ({
      frames: unbound.frames,
      logs: unbound.logs,
      status: document.querySelector("#status").textContent,
    })),
  );
  await p.screenshot({ path: ".artifacts/engine-lab/mario-startup-check.png" });
  console.log(
    "PASS Mario menu sequence without an engine failure; inspect screenshot for rendered progress",
  );
} finally {
  await b.close();
  stop();
}
// This checks one setup-menu sequence, not complete gameplay or persistent saves.
