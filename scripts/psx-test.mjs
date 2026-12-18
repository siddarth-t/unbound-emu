import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { ensureTestServer } from "./test-server.mjs";
import { psxDisc, psxProgram, psxChd } from "./psx-probe.mjs";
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
  await p.locator("#settings").click();
  const psBox = p.locator('#exportConsoles input[value="pcsx_rearmed"]');
  await psBox.waitFor();
  assert.equal(
    await psBox.evaluate((el) => el.labels[0].textContent),
    "PlayStation 1",
  );
  assert.equal(await psBox.isChecked(), offline);
  await p.locator("#closeExport").click();
  await p.locator("#appSettings").click();
  for (const name of ["Keymapping", "PlayStation 1", "Add Player"])
    await p.getByRole("button", { name, exact: true }).click();
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  const files = [
    file("Second.exe", psxProgram(true)),
    file("Audio.bin", Buffer.alloc(2352 * 300)),
    file(
      "Multi.cue",
      Buffer.from(
        'FILE "Track One.bin" BINARY\n TRACK 01 MODE2/2352\n INDEX 01 00:00:00\nFILE "Audio.bin" BINARY\n TRACK 02 AUDIO\n INDEX 00 00:00:00\n INDEX 01 00:02:00\n',
      ),
    ),
    file("Track One.bin", psxDisc(true)),
    file("Compact.chd", psxChd()),
    file("Data.iso", psxDisc()),
    file("Raw.bin", psxDisc(true)),
    file("Homebrew.exe", psxProgram()),
  ];
  await p.locator("#roms").setInputFiles(files);
  await p.waitForFunction(
    () => document.querySelectorAll(".card").length === 6,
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
  const cases = ["Second", "Compact", "Multi", "Data", "Raw", "Homebrew"];
  if (process.argv.includes("--large")) {
    // Exercise Blob storage and the full mount path at CD size without storing a fixture.
    await p.evaluate((base64) => {
      const head = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const padding = new Blob([new Uint8Array(1024 * 1024)]);
      const file = new File([head, ...Array(600).fill(padding)], "Large.iso");
      const transfer = new DataTransfer();
      transfer.items.add(file);
      document.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer }));
    }, psxDisc().toString("base64"));
    await p
      .getByRole("heading", { name: "Large", exact: true })
      .waitFor({ timeout: 90000 });
    cases.unshift("Large");
  }
  for (const name of cases) {
    const canvas = await play(name);
    assert.ok(await p.locator("#resourceWarning").isVisible());
    await checkColor(canvas, 0);
    const key = name === "Second" ? "KeyJ" : "KeyZ";
    await p.keyboard.down(key);
    await checkColor(canvas, 1);
    await p.keyboard.up(key);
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
      const oldFrame = p.frames()[1];
      const detached = p.waitForEvent("framedetached", (f) => f === oldFrame);
      await p.locator("#saveFile").setInputFiles(file("card.sav", bytes));
      await detached;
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
