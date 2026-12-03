import { ensureTestServer } from "./test-server.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const stop = await ensureTestServer();
const offline = process.argv.includes("--offline");
import { chromium } from "playwright";
import assert from "node:assert/strict";
const engine =
  process.argv.slice(2).find((arg) => !arg.startsWith("--")) ||
  (process.platform === "win32" ? "msedge" : "chromium");
const b = await chromium.launch({
  ...(engine === "chromium" ? {} : { channel: engine }),
});
const p = await b.newPage({ offline });
await p.addInitScript(() => {
  const d = Object.getOwnPropertyDescriptor(
    IDBTransaction.prototype,
    "oncomplete",
  );
  Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
    ...d,
    set(fn) {
      const delay =
        window.__delayGameWrites &&
        this.mode === "readwrite" &&
        this.objectStoreNames.contains("games");
      d.set.call(
        this,
        delay
          ? function (e) {
              setTimeout(() => fn.call(this, e), 1800);
            }
          : fn,
      );
    },
  });
});
try {
  await p.goto(
    offline
      ? pathToFileURL(resolve("dist/UnboundEMU-mgba-desmume.html")).href
      : "http://127.0.0.1:4173",
  );
  await p.clock.install();
  await p.locator("#roms").setInputFiles(".artifacts/roms/unbound-gba.gba");
  const play = () =>
    p.getByRole("button", { name: "Play", exact: true }).click();
  const ready = async () => {
    await p.waitForFunction(
      () => document.querySelector("#notice").textContent === "",
    );
    await p.waitForFunction(
      () =>
        !!document
          .querySelector("#screen iframe")
          ?.contentDocument?.querySelector("[data-resume-game]") ||
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 30,
    );
    const frame = p.frames().find((f) => f !== p.mainFrame());
    const prompt = frame.locator("[data-resume-game]");
    if (await prompt.isVisible()) {
      try {
        await prompt.click({ timeout: 2000 });
      } catch {
        /* Auto-resume can remove the prompt mid-click; frame progression below is required. */
      }
    }
    await p.waitForFunction(
      () =>
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 30,
    );
  };
  const time = () =>
    p.evaluate(
      () =>
        new Promise((resolve) => {
          const r = indexedDB.open("unboundemu");
          r.onsuccess = () => {
            const db = r.result,
              q = db.transaction("games").objectStore("games").getAll();
            q.onsuccess = () => {
              resolve(q.result[0].playtime);
              db.close();
            };
          };
        }),
    );
  await play();
  await ready();
  await p.waitForTimeout(1500);
  await p.locator("#exit").click();
  await p.locator("#library").waitFor({ state: "visible" });
  const before = await time();
  assert.ok(before > 0, "Running game earns playtime");
  await p.clock.fastForward(120000);
  assert.equal(await time(), before);
  await p.evaluate(() => (window.__delayGameWrites = true));
  await play();
  await ready();
  await p.waitForTimeout(1100);
  await p.locator("#exit").click();
  await p.locator("#library").waitFor({ state: "visible" });
  const after = await time();
  console.log({ before, after, added: after - before });
  assert.ok(
    after - before < 10,
    "Library idle/startup time must not be credited to gameplay",
  );
  console.log(
    "PASS playtime excludes library idle, delayed startup and exit saves",
  );
} finally {
  await b.close();
  stop();
}
