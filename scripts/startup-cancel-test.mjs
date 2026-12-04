import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ensureTestServer } from "./test-server.mjs";
const stop = await ensureTestServer();
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const context = await browser.newContext({ serviceWorkers: "block" }),
    p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    if (window !== window.top && window.parent.holdStartup) {
      for (const name of ["instantiate", "instantiateStreaming"])
        WebAssembly[name] = () => {
          window.instantiationBlocked = true;
          return new Promise(() => {});
        };
    }
  });
  const offline = process.argv.includes("--offline");
  await p.goto(
    "http://127.0.0.1:4173/" + (offline ? "UnboundEMU-mgba-desmume.html" : ""),
  );
  if (offline) await context.setOffline(true);
  await p
    .locator("#roms")
    .setInputFiles(
      offline
        ? [".artifacts/roms/unbound-gba.gba"]
        : [
            ".artifacts/roms/unbound-gba.gba",
            ".artifacts/roms/unbound-n64.z64",
          ],
    );
  const card = (name) =>
    p
      .locator(".card")
      .filter({ has: p.getByRole("heading", { name, exact: true }) });
  if (!offline) {
    let blockedResolve, release;
    const blocked = new Promise((r) => (blockedResolve = r)),
      held = new Promise((r) => (release = r));
    await p.route(
      "**/vendor/cores/mupen64plus_next-wasm.data",
      async (route) => {
        blockedResolve();
        await held;
        await route.continue().catch(() => {});
      },
    );
    await card("unbound-n64")
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await blocked;
    await p.locator("#exit").click();
    await p.locator("#library").waitFor({ state: "visible" });
    assert.equal(
      await p.locator("#notice").textContent(),
      "Startup cancelled.",
    );
    release();
    await p.unroute("**/vendor/cores/mupen64plus_next-wasm.data");
    await card("unbound-gba")
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await p.waitForFunction(
      () =>
        /Frames executed: [1-9]/.test(
          document.querySelector("#stats").textContent,
        ),
      null,
      { timeout: 60000 },
    );
    assert.equal(await p.locator("#title").textContent(), "unbound-gba");
    await p.locator("#exit").click();
    await p.locator("#library").waitFor({ state: "visible" });
  }
  await p.evaluate(() => (window.holdStartup = true));
  await card("unbound-gba")
    .getByRole("button", { name: "Play", exact: true })
    .click();
  await p.waitForFunction(
    () =>
      document.querySelector("#screen iframe")?.contentWindow
        ?.instantiationBlocked,
    null,
    { timeout: 30000 },
  );
  await p.locator("#exit").click();
  await p.locator("#library").waitFor({ state: "visible" });
  assert.equal(await p.locator("#screen iframe").count(), 0);
  await p.evaluate(() => (window.holdStartup = false));
  await card("unbound-gba")
    .getByRole("button", { name: "Play", exact: true })
    .click();
  await p.waitForFunction(
    () =>
      /Frames executed: [1-9]/.test(
        document.querySelector("#stats").textContent,
      ),
    null,
    { timeout: 60000 },
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS cancel during download and stalled core startup; immediate library return and subsequent game launch",
  );
} finally {
  await browser.close();
  stop();
}
