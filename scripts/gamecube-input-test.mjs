import { chromium } from "playwright";
import assert from "node:assert/strict";
import { gamecubeInputProbe } from "./gamecube-input-probe.mjs";
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 950 } });
  await p.goto(
    "http://127.0.0.1:4173/" +
      (process.argv.includes("--offline")
        ? "UnboundEMU-mgba-desmume-genesis_plus_gx-mupen64plus_next-panda3ds-gecko.html"
        : ""),
  );
  if (process.argv.includes("--offline")) await p.context().setOffline(true);
  await p.locator("#roms").setInputFiles({
    name: "controller.dol",
    mimeType: "application/octet-stream",
    buffer: gamecubeInputProbe(),
  });
  await p.getByRole("button", { name: "Play", exact: true }).click();
  await p
    .locator('#screen iframe[aria-busy="false"]')
    .waitFor({ timeout: 70000 });
  const f = p.frames().find((f) => f !== p.mainFrame());
  await f.waitForFunction(() => unbound.frames > 30);
  const canvas = f.locator("canvas");
  await canvas.click();
  async function pixel() {
    await p.waitForTimeout(150);
    return p.evaluate(
      async (s) => {
        const im = new Image();
        im.src = "data:image/png;base64," + s;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = im.width;
        c.height = im.height;
        const x = c.getContext("2d");
        x.drawImage(im, 0, 0);
        return [...x.getImageData(c.width / 2, c.height / 2, 1, 1).data];
      },
      (await canvas.screenshot()).toString("base64"),
    );
  }
  const red = (c) => assert.ok(c[0] > 150 && c[2] < 90, JSON.stringify(c)),
    blue = (c) => assert.ok(c[2] > 150 && c[0] < 90, JSON.stringify(c));
  console.log("neutral", await pixel());
  blue(await pixel());
  await p.keyboard.down("KeyH");
  console.log("right", await pixel());
  red(await pixel());
  await p.keyboard.down("KeyF");
  blue(await pixel());
  await p.keyboard.up("KeyF");
  red(await pixel());
  await p.keyboard.up("KeyH");
  blue(await pixel());
  await p.evaluate(() => {
    window.pads = [
      { connected: true, mapping: "standard", axes: [0, 0, 1, 0], buttons: [] },
    ];
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => window.pads,
    });
  });
  red(await pixel());
  await p.keyboard.down("KeyH");
  await p.evaluate(() => (window.pads = []));
  red(await pixel());
  await p.keyboard.up("KeyH");
  blue(await pixel());
  await p.evaluate(() => {
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await p.keyboard.down("KeyH");
  red(await pixel());
  await p.keyboard.up("KeyH");
  blue(await pixel());
  await p.locator("#reset").click();
  await p
    .locator('#screen iframe[aria-busy="false"]')
    .waitFor({ timeout: 70000 });
  await p.locator("#exit").click();
  console.log(
    "PASS GameCube native C-stick SI reads, gamepad disconnect, keyboard fallback and restart",
  );
} finally {
  await b.close();
}
