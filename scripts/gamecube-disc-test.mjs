import { rvzProbe } from "./rvz-probe.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { gamecubeDiscProbe } from "./gamecube-disc-probe.mjs";
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const page = await browser.newPage({
      viewport: { width: 1200, height: 950 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    "http://127.0.0.1:4173/" +
      (process.argv.includes("--offline")
        ? "UnboundEMU-mgba-desmume-genesis_plus_gx-mupen64plus_next-panda3ds-gecko.html"
        : ""),
  );
  if (process.argv.includes("--offline")) await page.context().setOffline(true);
  for (const green of [false, true]) {
    let bytes = gamecubeDiscProbe();
    const name = process.argv.includes("--rvz")
      ? green
        ? "green.rvz"
        : "red-blue.rvz"
      : green
        ? "green.gcm"
        : "red-blue.iso";
    if (green)
      for (let i = 0x20000; i < bytes.length; i += 4)
        bytes.writeUInt32BE(0x91229136, i);
    if (process.argv.includes("--rvz")) bytes = rvzProbe(bytes, !green);
    await page.locator("#roms").setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: bytes,
    });
    const card = page.locator(".card").filter({
      has: page.getByRole("heading", {
        name: name.split(".")[0],
        exact: true,
      }),
    });
    await card.getByRole("button", { name: "Play", exact: true }).click();
    await page
      .locator('#screen iframe[aria-busy="false"]')
      .waitFor({ timeout: 70000 });
    const frame = page.frames().find((f) => f !== page.mainFrame());
    await frame.waitForFunction(() => unbound.frames > 25);
    await frame.locator("canvas").focus();
    await page.keyboard.press("F2");
    await page.getByText("State saved in slot 0").waitFor();
    await page.keyboard.press("F4");
    await page.getByText("State restored").waitFor();
    await frame.waitForFunction(
      (n) => unbound.frames > n + 5,
      await frame.evaluate(() => unbound.frames),
    );
    const png = await frame.locator("canvas").screenshot();
    const colors = await page.evaluate(async (b64) => {
      const i = new Image();
      i.src = "data:image/png;base64," + b64;
      await i.decode();
      const c = document.createElement("canvas");
      c.width = i.width;
      c.height = i.height;
      const x = c.getContext("2d");
      x.drawImage(i, 0, 0);
      return [0.25, 0.75].map((y) =>
        Array.from(x.getImageData(c.width / 2, c.height * y, 1, 1).data),
      );
    }, png.toString("base64"));
    if (green)
      assert.ok(colors.every((c) => c[1] > 150 && c[0] < 80 && c[2] < 80));
    else {
      assert.ok(colors[0][0] > 150 && colors[0][2] < 80);
      assert.ok(colors[1][2] > 150 && colors[1][0] < 80);
    }
    await page.locator("#exit").click();
    await page.waitForFunction(() => !document.querySelector("#screen iframe"));
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS " +
      (process.argv.includes("--rvz") ? "RVZ Zstd/uncompressed" : "ISO/GCM") +
      " import, disc boot and separate file reads with changed pixel data" +
      (process.argv.includes("--offline") ? " offline" : ""),
  );
} finally {
  await browser.close();
}
