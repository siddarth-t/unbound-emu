import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { ensureTestServer } from "./test-server.mjs";
const stop = await ensureTestServer();
const engine = process.argv.includes("--chromium")
  ? "chromium"
  : process.platform === "win32"
    ? "msedge"
    : "chromium";
const b = await chromium.launch({
  ...(engine === "chromium" ? {} : { channel: engine }),
  args: ["--enable-unsafe-swiftshader"],
});
const offline = process.argv.includes("--offline");
const single = process.argv
  .find((arg) => arg.startsWith("--console="))
  ?.split("=")[1];
const ids = single ? [single] : ["genesis", "n64"];
if (ids.some((id) => !["genesis", "n64"].includes(id)))
  throw Error("Unknown test console");
const coreNames = { genesis: "genesis_plus_gx", n64: "mupen64plus_next" };
const context = await b.newContext({
  offline,
  viewport: { width: 1100, height: 900 },
});
const p = await context.newPage();
const errors = [],
  network = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("request", (r) => {
  if (/^https?:/.test(r.url())) network.push(r.url());
});
p.on("dialog", (d) => d.accept());
try {
  await p.goto(
    offline
      ? pathToFileURL(
          resolve(
            "dist/UnboundEMU-" +
              ids.map((id) => coreNames[id]).join("-") +
              ".html",
          ),
        ).href
      : "http://127.0.0.1:4173",
  );
  await p
    .locator("#roms")
    .setInputFiles(
      ids.map(
        (id) =>
          ".artifacts/roms/unbound-" + id + (id === "genesis" ? ".md" : ".z64"),
      ),
    );
  for (const id of ids) {
    await p
      .locator(".card")
      .filter({
        has: p.getByRole("heading", { name: "unbound-" + id, exact: true }),
      })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await p.waitForFunction(
      () => document.querySelector("#notice").textContent === "",
      null,
      { timeout: 60000 },
    );
    const f = p.frames().find((f) => f !== p.mainFrame());
    const prompt = f.locator("[data-resume-game]");
    if (await prompt.isVisible()) await prompt.click();
    await p.waitForFunction(
      () =>
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 30,
      null,
      { timeout: 60000 },
    );
    await f.locator("canvas").click();
    if (id === "n64") {
      const color = async () => {
        await p.waitForTimeout(250);
        const png = await f.locator("canvas").screenshot();
        return p.evaluate(
          (data) =>
            new Promise((resolve) => {
              const image = new Image();
              image.onload = () => {
                const canvas = document.createElement("canvas");
                canvas.width = image.width;
                canvas.height = image.height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(image, 0, 0);
                resolve([
                  ...ctx.getImageData(image.width / 2, image.height / 2, 1, 1)
                    .data,
                ]);
              };
              image.src = "data:image/png;base64," + data;
            }),
          png.toString("base64"),
        );
      };
      assert.deepEqual(await color(), [0, 248, 0, 255]);
      await p.keyboard.down("KeyZ");
      assert.deepEqual(await color(), [248, 0, 0, 255]);
      await p.keyboard.up("KeyZ");
      await p.keyboard.down("KeyW");
      assert.deepEqual(await color(), [0, 0, 248, 255]);
      await p.keyboard.up("KeyW");
      assert.deepEqual(await color(), [0, 248, 0, 255]);
    } else {
      await p.keyboard.down("KeyZ");
      await p.waitForTimeout(100);
      const d = p.waitForEvent("download");
      await p.locator("#exportSave").evaluate((el) => el.click());
      await (await d).saveAs(".artifacts/genesis-input.sav");
      assert.equal((await readFile(".artifacts/genesis-input.sav"))[3] & 16, 0);
      await p.keyboard.up("KeyZ");
    }
    await p.locator("#slot").selectOption("9");
    await p.locator("#saveState").click();
    await p.waitForFunction(() =>
      document.querySelector("#notice").textContent.startsWith("State saved"),
    );
    await p.locator("#loadState").click();
    await p.waitForFunction(
      () => document.querySelector("#notice").textContent === "State restored",
    );
    const download = p.waitForEvent("download");
    await p.locator("#exportSave").click();
    const file = await download;
    const savePath = ".artifacts/" + id + "-save.sav";
    await file.saveAs(savePath);
    const bytes = await readFile(savePath);
    assert.ok(bytes.length > 0);
    if (id === "genesis") {
      assert.equal(bytes[1], 42);
      assert.equal(bytes[3] & 16, 16);
    }
    console.log(id, "save bytes", bytes.length, "first", bytes[0]);
    await p.locator("#saveFile").setInputFiles(savePath);
    await p.waitForFunction(
      () => document.querySelector("#notice").textContent === "",
      null,
      { timeout: 60000 },
    );
    await p.waitForFunction(
      () =>
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 30,
      null,
      { timeout: 60000 },
    );
    await p.screenshot({
      path:
        ".artifacts/" +
        id +
        "-" +
        (offline ? "offline" : "web") +
        "-verified.png",
    });
    await p.locator("#exit").click();
    await p.locator("#library").waitFor({ state: "visible" });
    console.log("PASS", id, "boot, state slot 9, save export/import");
  }
  await p.reload();
  await p.waitForFunction(
    (n) => document.querySelectorAll(".card").length === n,
    ids.length,
  );
  assert.deepEqual(errors, []);
  if (offline) assert.equal(network.length, 0);
  console.log(
    "PASS",
    offline ? "offline" : "web",
    ids.join(" and ") + " library; HTTP requests",
    network.length,
  );
} catch (e) {
  console.log("NOTICE", await p.locator("#notice").textContent());
  console.log("ERRORS", errors);
  throw e;
} finally {
  await b.close();
  stop();
}
