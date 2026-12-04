import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ensureTestServer } from "./test-server.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const stop = await ensureTestServer();
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  const p = await b.newPage();
  await p.addInitScript(() => {
    Object.defineProperty(window, "EJS_GameManager", {
      configurable: true,
      set(C) {
        Object.defineProperty(window, "EJS_GameManager", {
          value: class extends C {
            constructor(...a) {
              super(...a);
              window.testManager = this;
            }
            setVariable(k, v) {
              (window.testVariables ??= []).push([k, v]);
              return super.setVariable(k, v);
            }
          },
          writable: true,
          configurable: true,
        });
      },
    });
  });
  await p.goto(
    process.argv.includes("--offline")
      ? pathToFileURL(
          resolve(
            "dist/UnboundEMU-mgba-desmume-genesis_plus_gx-mupen64plus_next-panda3ds-gecko.html",
          ),
        ).href
      : "http://127.0.0.1:4173",
  );
  if (process.argv.includes("--offline")) await p.context().setOffline(true);
  await p.locator("#appSettings").click();
  await p.getByRole("button", { name: "Performance", exact: true }).click();
  for (const [id, value] of [
    ["gbaFrameskip", "auto"],
    ["dsFrameskip", "1"],
    ["genesisFrameskip", "auto"],
    ["n64Resolution", "320x240"],
  ])
    await p.locator("#setting-" + id).selectOption(value);
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  for (const [id, ext, key, value] of [
    ["gba", "gba", "mgba_frameskip", "auto"],
    ["nds", "nds", "desmume_frameskip", "1"],
    ["genesis", "md", "genesis_plus_gx_frameskip", "auto"],
    ["n64", "z64", "mupen64plus-43screensize", "320x240"],
  ]) {
    await p
      .locator("#roms")
      .setInputFiles(".artifacts/roms/unbound-" + id + "." + ext);
    await p
      .locator(".card")
      .filter({
        has: p.getByRole("heading", { name: "unbound-" + id, exact: true }),
      })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await p.waitForFunction(
      () =>
        document
          .querySelector("#screen iframe")
          ?.contentDocument?.querySelector("button[data-resume-game]") ||
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 20,
      null,
      { timeout: 60000 },
    );
    const resume = p
      .frameLocator("#screen iframe")
      .locator("button[data-resume-game]");
    if (await resume.isVisible()) await resume.click();
    await p.waitForFunction(
      () =>
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 20,
      null,
      { timeout: 60000 },
    );
    const f = p.frames().find((f) => f !== p.mainFrame());
    assert.equal(
      await f.evaluate(
        (key) => testManager.EJS.config.defaultOptions[key],
        key,
      ),
      value,
    );
    if (id !== "n64")
      assert.ok(
        await f.evaluate(
          ([k, v]) => testVariables.some((x) => x[0] === k && x[1] === v),
          [key, value],
        ),
      );
    else {
      const dimensions = await f.evaluate(() => ({
        width: testManager.getVideoDimensions("width"),
        height: testManager.getVideoDimensions("height"),
      }));
      assert.equal(dimensions.width, 320);
      assert.equal(dimensions.height, 240);
    }
    if (id === "nds") {
      await p.locator("#gameSettings").click();
      await p.getByRole("button", { name: "Performance", exact: true }).click();
      await p
        .getByRole("checkbox", {
          name: "Use global: DS frameskip",
          exact: true,
        })
        .uncheck();
      await p.locator("#setting-dsFrameskip").selectOption("2");
      await p.locator("#saveSettings").click();
      await p.waitForFunction(
        () => !document.querySelector("#settingsDialog").open,
      );
      assert.ok(
        await f.evaluate(() =>
          testVariables.some(
            (x) => x[0] === "desmume_frameskip" && x[1] === "2",
          ),
        ),
      );
    }
    await p.locator("#exit").click();
    await p.waitForFunction(
      () =>
        !document.querySelector("#library").hidden &&
        !document.querySelector("#screen iframe"),
    );
    console.log("PASS", id, "performance option and core execution");
  }
} finally {
  await b.close();
  await stop();
}
