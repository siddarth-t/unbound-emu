import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ensureTestServer } from "./test-server.mjs";
const file = process.argv[2];
if (!file) throw Error("Provide a local GameCube ROM path");
const stop = await ensureTestServer();
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:4173");
  await p.locator("#roms").setInputFiles(file);
  await p
    .getByRole("button", { name: "Play", exact: true })
    .click({ timeout: 120000 });
  await p.waitForFunction(
    () =>
      document
        .querySelector("#notice")
        .textContent.startsWith("Experimental engine started"),
    null,
    { timeout: 120000 },
  );
  const f = p.frames().find((f) => f !== p.mainFrame());
  await f.locator("canvas").click();
  await p.waitForTimeout(30000);
  await p.keyboard.down("KeyX");
  await p.waitForTimeout(600);
  await p.keyboard.up("KeyX");
  await p.waitForTimeout(30000);
  const audio = await f.evaluate(() => ({
    state: unbound.audio.context.state,
    ...unbound.audio.stats,
    failed: !!unbound.failed,
    frames: unbound.frames,
    timings: unbound.timings,
  }));
  console.log(audio);
  assert.ok(audio.scheduled > 0, "PCM must be scheduled for playback");
  assert.equal(audio.failed, false);
  assert.equal(audio.state, "running");
  assert.ok(audio.nonzero > 0, "The game must produce non-silent PCM");
  await p.locator("#volume").fill("0");
  await p.locator("#volume").dispatchEvent("input");
  await p.locator("#pause").click();
  assert.equal(await f.evaluate(() => unbound.paused), true);
  await p.locator("#exit").click();
  await p.waitForFunction(() => !document.querySelector("#screen iframe"));
  assert.equal(p.frames().length, 1);
  console.log(
    "PASS GameCube non-silent audio, gesture unlock, pause and teardown",
  );
} finally {
  await b.close();
  stop();
}
