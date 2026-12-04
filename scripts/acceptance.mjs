import { chromium, firefox } from "playwright";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
let server;
try {
  await fetch("http://127.0.0.1:4173");
} catch {
  server = spawn(process.execPath, ["scripts/serve.mjs"], { stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1000));
}
const engine =
  process.argv[2] || (process.platform === "win32" ? "msedge" : "chromium");
const browser = await (engine === "firefox" ? firefox : chromium).launch({
  ...(["chrome", "msedge"].includes(engine) ? { channel: engine } : {}),
  headless: true,
});
const results = [];
async function run(url, offline, ids) {
  const context = await browser.newContext({
    offline,
    viewport: { width: 1280, height: 1000 },
  });
  const page = await context.newPage();
  const network = [];
  const errors = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  try {
    const start = performance.now();
    await page.goto(url);
    if (offline) {
      assert.equal(
        await page.locator("link[rel=stylesheet],script[src]").count(),
        0,
      );
      assert.equal(
        await page.evaluate(
          () => getComputedStyle(document.documentElement).backgroundColor,
        ),
        "rgb(14, 12, 18)",
      );
    }
    await page
      .locator("#roms")
      .setInputFiles(
        ids.map((id) => ".artifacts/roms/unbound-" + id + "." + id),
      );
    await page.waitForFunction(
      (n) => document.querySelectorAll(".card").length === n,
      ids.length,
    );
    for (const id of ids) {
      const boot = performance.now();
      await page
        .locator(".card")
        .filter({
          has: page.getByRole("heading", {
            name: "unbound-" + id,
            exact: true,
          }),
        })
        .getByRole("button", { name: "Play", exact: true })
        .click();
      await page.waitForFunction(
        () => document.querySelector("#notice").textContent === "",
        null,
        { timeout: 60000 },
      );
      await page.waitForFunction(
        () =>
          Number(
            document
              .querySelector("#stats")
              .textContent.match(/Frames executed: (\d+)/)?.[1],
          ) > 30,
        null,
        { timeout: 30000 },
      );
      const stats = await page.locator("#stats").textContent();
      await page.locator("#saveState").click();
      await page.waitForFunction(() =>
        document.querySelector("#notice").textContent.startsWith("State saved"),
      );
      await page.locator("#loadState").click();
      await page.waitForFunction(
        () =>
          document.querySelector("#notice").textContent === "State restored",
      );
      if (id === "gba") {
        const download = page.waitForEvent("download");
        await page.locator("#exportSave").click();
        const save = await download;
        const savePath =
          ".artifacts/" + (offline ? "offline" : "web") + "-" + id + ".sav";
        await save.saveAs(savePath);
        assert.ok((await readFile(savePath)).length > 0);
        await page.locator("#saveFile").setInputFiles(savePath);
        await page.waitForFunction(
          () => document.querySelector("#notice").textContent === "",
          null,
          { timeout: 60000 },
        );
        await page.waitForFunction(
          () =>
            Number(
              document
                .querySelector("#stats")
                .textContent.match(/Frames executed: (\d+)/)?.[1],
            ) > 30,
          null,
          { timeout: 30000 },
        );
      }
      await page.screenshot({
        path:
          ".artifacts/" +
          (offline ? "offline" : "web") +
          "-" +
          id +
          "-verified.png",
      });
      await page.locator("#exit").click();
      await page.waitForFunction(
        () => !document.querySelector("#library").hidden,
      );
      results.push({
        mode: offline ? "file-offline" : "web",
        console: id,
        bootAndSaveTestMs: Math.round(performance.now() - boot),
        stats,
        stateRoundTrip: true,
        saveExportAndReimport: id === "gba",
      });
    }
    await page.reload();
    await page.waitForFunction(
      (n) => document.querySelectorAll(".card").length === n,
      ids.length,
    );
    if (offline) assert.equal(network.length, 0);
    assert.deepEqual(errors, []);
    if (!offline) {
      await page.locator("#settings").click();
      for (const box of await page.locator("#exportConsoles input").all())
        await box.setChecked((await box.getAttribute("value")) === "mgba");
      const d = page.waitForEvent("download");
      await page.locator("#downloadHtml").click();
      await (await d).saveAs(".artifacts/selective-gba.html");
      await page.locator("#settings").click();
      for (const box of await page.locator("#exportConsoles input").all())
        await box.setChecked((await box.getAttribute("value")) === "desmume");
      const d2 = page.waitForEvent("download");
      await page.locator("#downloadHtml").click();
      await (await d2).saveAs(".artifacts/selective-nds.html");
    }
    console.log(
      "PASS",
      offline ? "offline" : "web",
      ids.join(","),
      "HTTP requests:",
      network.length,
      "elapsed:",
      Math.round(performance.now() - start),
    );
  } catch (e) {
    await page.screenshot({ path: ".artifacts/acceptance-failure.png" });
    console.error("NOTICE", await page.locator("#notice").textContent());
    throw e;
  } finally {
    await context.close();
  }
}
try {
  await run("http://127.0.0.1:4173", false, ["gba", "nds"]);
  await run(
    pathToFileURL(resolve("dist/UnboundEMU-mgba-desmume.html")).href,
    true,
    ["gba", "nds"],
  );
  await run(
    pathToFileURL(resolve(".artifacts/selective-gba.html")).href,
    true,
    ["gba"],
  );
  await run(
    pathToFileURL(resolve(".artifacts/selective-nds.html")).href,
    true,
    ["nds"],
  );
  await writeFile(
    ".artifacts/acceptance-" + engine + ".json",
    JSON.stringify({ browser: await browser.version(), results }, null, 2),
  );
} finally {
  await browser.close();
  server?.kill();
}
