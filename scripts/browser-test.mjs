import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("console", (m) => {
  if (m.type() === "error") console.log("BROWSER", m.text().slice(0, 500));
});
page.on("pageerror", (e) => console.log("ERROR", e.message));
try {
  await page.goto("http://127.0.0.1:4173");
  await page
    .locator("#roms")
    .setInputFiles([
      ".artifacts/roms/unbound-gba.gba",
      ".artifacts/roms/unbound-nds.nds",
    ]);
  await page.waitForFunction(
    () => document.querySelectorAll(".card").length === 2,
  );
  for (const name of ["unbound-gba", "unbound-nds"]) {
    await page
      .locator(".card")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("#stats")
          .textContent.includes("Frames executed:"),
      {},
      { timeout: 60000 },
    );
    await page.waitForTimeout(1500);
    console.log(name, await page.locator("#stats").innerText());
    await page.screenshot({ path: ".artifacts/" + name + ".png" });
    const f = page.frames().find((f) => f !== page.mainFrame());
    console.log(
      "CANVAS",
      await f.evaluate(() => {
        const c = document.querySelector("canvas");
        return c ? { w: c.width, h: c.height } : null;
      }),
    );
    await page.getByRole("button", { name: "Save state", exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector("#notice").textContent.startsWith("State saved"),
    );
    await page.getByRole("button", { name: "Load state", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector("#notice").textContent === "State restored",
    );
    console.log("STATE PASS", name);
    if (name === "unbound-gba") {
      const event = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Export save", exact: true })
        .click();
      const d = await event;
      await d.saveAs(".artifacts/probe.sav");
      console.log("SAVE DOWNLOAD", d.suggestedFilename());
    }
    await page.getByRole("button", { name: "Back to library" }).click();
    await page.waitForFunction(
      () => !document.querySelector("#library").hidden,
    );
  }
  await page.reload();
  await page.waitForFunction(
    () => document.querySelectorAll(".card").length === 2,
  );
  console.log("PERSISTENCE PASS");
} catch (e) {
  console.log("FAIL", e.stack);
  console.log("NOTICE", await page.locator("#notice").textContent());
  await page.screenshot({ path: ".artifacts/failure.png" });
  process.exitCode = 1;
} finally {
  await browser.close();
}
