import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { ensureTestServer } from "./test-server.mjs";
import { psxDisc, psxProgram } from "./psx-probe.mjs";
const offline = process.argv.includes("--offline");
const stop = offline ? () => {} : await ensureTestServer();
const b = await chromium.launch({
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  args: ["--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ offline });
const failures = [];
p.on("pageerror", (e) => failures.push(e.message));
p.on("request", (r) => {
  if (offline && /^https?:/.test(r.url())) failures.push(r.url());
});
p.on("dialog", (d) => d.accept());
async function ready() {
  await p.waitForFunction(
    () => document.querySelector("#stats").textContent.includes("pcsx_rearmed"),
    null,
    { timeout: 50000 },
  );
  const frame = p.frames()[1],
    button = frame.locator("[data-resume-game]");
  if (await button.isVisible()) await button.click();
  await p.waitForFunction(
    () =>
      Number(
        document
          .querySelector("#stats")
          .textContent.match(/Frames executed: (\d+)/)?.[1],
      ) > 30,
  );
  const canvas = frame.locator("canvas").first();
  await canvas.click();
  return canvas;
}
async function checkColor(canvas, channel) {
  for (let i = 0; i < 10; i++) {
    const png = await canvas.screenshot();
    const rgb = await p.evaluate(async (data) => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(img, 0, 0, 2, 2);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    }, png.toString("base64"));
    if (rgb[channel] > 120 && rgb[1 - channel] < 40) return;
  }
  throw Error("PS1 test image did not reach color channel " + channel);
}
async function card() {
  const event = p.waitForEvent("download", { timeout: 8000 });
  await p.locator("#exportSave").click();
  const bytes = await readFile(await (await event).path());
  assert.equal(bytes.length, 131072);
  assert.equal(bytes.toString("ascii", 0, 2), "MC");
  return bytes;
}
const file = (name, buffer) => ({
  name,
  buffer,
  mimeType: "application/octet-stream",
});
try {
  await p.goto(
    offline
      ? pathToFileURL("dist/UnboundEMU-pcsx_rearmed.html").href
      : "http://127.0.0.1:4173",
  );
  const files = [
    file("Data.iso", psxDisc()),
    file("Raw.bin", psxDisc(true)),
    file("Homebrew.exe", psxProgram()),
  ];
  await p.locator("#roms").setInputFiles(files);
  await p.waitForFunction(
    () => document.querySelectorAll(".card").length === 3,
  );
  async function play(name) {
    await p
      .locator(".card")
      .filter({ has: p.getByRole("heading", { name, exact: true }) })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    return ready();
  }
  async function exit() {
    await p.locator("#exit").click();
    await p.locator("#library").waitFor({ state: "visible" });
  }
  for (const name of ["Data", "Raw", "Homebrew"]) {
    const canvas = await play(name);
    await checkColor(canvas, 0);
    await p.keyboard.down("KeyZ");
    await checkColor(canvas, 1);
    await p.keyboard.up("KeyZ");
    if (name === "Data") {
      await p.locator("#slot").selectOption("9");
      await p.locator("#saveState").click();
      await p.locator("#notice").filter({ hasText: "State saved" }).waitFor();
      await p.locator("#loadState").click();
      await p
        .locator("#notice")
        .filter({ hasText: "State restored" })
        .waitFor();
      const bytes = await card();
      // Put a recognizable marker into an unused card data block.
      bytes[8192] = 42;
      await p.locator("#saveFile").setInputFiles(file("card.sav", bytes));
      await p.locator("#screen iframe").first().waitFor();
      await ready();
      assert.equal((await card())[8192], 42);
      await exit();
      await p.reload();
      await play(name);
      assert.equal((await card())[8192], 42);
    }
    await exit();
    console.log("PASS PS1", name, offline ? "offline" : "web");
  }
  assert.deepEqual(failures, []);
} catch (e) {
  console.error("PS1", await p.locator("#notice").textContent(), failures);
  throw e;
} finally {
  await b.close();
  stop();
}
