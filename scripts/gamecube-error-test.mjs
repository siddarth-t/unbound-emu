import { chromium } from "playwright";
import assert from "node:assert/strict";
import { gamecubeDiscProbe } from "./gamecube-disc-probe.mjs";
import { rvzProbe } from "./rvz-probe.mjs";
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const page = await browser.newPage();
  await page.goto(
    "http://127.0.0.1:4173/" +
      (process.argv.includes("--offline")
        ? "UnboundEMU-mgba-desmume-genesis_plus_gx-mupen64plus_next-panda3ds-gecko.html"
        : ""),
  );
  if (process.argv.includes("--offline")) await page.context().setOffline(true);
  const bytes = rvzProbe(gamecubeDiscProbe());
  bytes[Number(bytes.readBigUInt64BE(0x100))] ^= 0xff;
  await page
    .locator("#roms")
    .setInputFiles({
      name: "corrupt-metadata.rvz",
      mimeType: "application/octet-stream",
      buffer: bytes,
    });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(
    () =>
      document
        .querySelector("#notice")
        .textContent.includes("failed to zstd-decode metadata"),
    null,
    { timeout: 60000 },
  );
  await page.locator("#library").waitFor({ state: "visible" });
  const message = await page.locator("#notice").textContent();
  assert.ok(!message.includes("No shader/compiler log"));
  assert.equal(await page.locator("#screen iframe").count(), 0);
  console.log(
    "PASS Rust panic detail displayed and failed GameCube startup returns to library",
  );
} finally {
  await browser.close();
}
