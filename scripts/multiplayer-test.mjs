import { chromium } from "playwright";
import assert from "node:assert/strict";
import { ensureTestServer } from "./test-server.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const stop = await ensureTestServer(),
  b = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
try {
  const p = await b.newPage();
  await p.addInitScript(() => {
    Object.defineProperty(window, "EJS_GameManager", {
      configurable: true,
      set(C) {
        Object.defineProperty(window, "EJS_GameManager", {
          configurable: true,
          writable: true,
          value: class extends C {
            simulateInput(...args) {
              (window.testInputs ??= []).push(args);
              return super.simulateInput(...args);
            }
          },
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
  await p.getByRole("button", { name: "Keymapping", exact: true }).click();
  await p.getByRole("button", { name: "Nintendo 64", exact: true }).click();
  await p.locator('[id="setting-key.n64.a"]').click();
  await p.keyboard.press("KeyT");
  for (let i = 2; i <= 4; i++)
    await p.getByRole("button", { name: "Add Player", exact: true }).click();
  assert.equal(
    await p
      .getByRole("button", { name: "Add Player", exact: true })
      .isDisabled(),
    true,
  );
  await p.getByRole("button", { name: "Player 1", exact: true }).click();
  assert.equal(await p.locator('[id="setting-key.n64.a"]').textContent(), "T");
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  // Save/reopen, remove/re-add, and count-specific reset preserve custom keys until explicit reset.
  await p.locator("#appSettings").click();
  await p.getByRole("button", { name: "Keymapping", exact: true }).click();
  await p.getByRole("button", { name: "Nintendo 64", exact: true }).click();
  await p.getByRole("button", { name: "Player 4", exact: true }).click();
  const p4 = await p.locator('[id="setting-key.n64.p4.a"]').textContent();
  await p
    .getByRole("button", { name: "Remove last player", exact: true })
    .click();
  await p.getByRole("button", { name: "Add Player", exact: true }).click();
  assert.equal(
    await p.locator('[id="setting-key.n64.p4.a"]').textContent(),
    p4,
  );
  await p
    .getByRole("button", { name: "Reset controls for 4 players", exact: true })
    .click();
  await p.getByRole("button", { name: "Player 1", exact: true }).click();
  assert.equal(await p.locator('[id="setting-key.n64.a"]').textContent(), "Z");
  await p.locator('[id="setting-key.n64.a"]').click();
  await p.keyboard.press("KeyT"); // T belongs to another reset player: conflict must be reported.
  await p.locator("#saveSettings").click();
  assert.ok(
    (await p.locator("#settingsError").textContent()).includes(
      "assigned to both",
    ),
  );
  await p
    .getByRole("button", { name: "Reset controls for 4 players", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Sega Genesis / Mega Drive", exact: true })
    .click();
  await p.getByRole("button", { name: "Add Player", exact: true }).click();
  assert.equal(
    await p
      .getByRole("button", { name: "Add Player", exact: true })
      .isDisabled(),
    true,
  );
  await p
    .getByRole("button", { name: "Game Boy Advance", exact: true })
    .click();
  assert.equal(
    await p.getByRole("button", { name: "Add Player", exact: true }).count(),
    0,
  );
  await p.locator("#saveSettings").click();
  await p.waitForFunction(
    () => !document.querySelector("#settingsDialog").open,
  );
  const saved = await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("unboundemu");
        r.onsuccess = () => {
          const db = r.result,
            q = db
              .transaction("settings")
              .objectStore("settings")
              .get("global");
          q.onsuccess = () => {
            resolve(q.result);
            db.close();
          };
          q.onerror = () => reject(q.error);
        };
      }),
  );
  for (const [id, ext, count, input] of [
    ["n64", "z64", 4, 0],
    ["genesis", "md", 2, 1],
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
    const f = p.frames().find((f) => f !== p.mainFrame());
    const resume = f.locator("button[data-resume-game]");
    if (await resume.isVisible()) await resume.click();
    await p.waitForFunction(
      () =>
        Number(
          document
            .querySelector("#stats")
            .textContent.match(/Frames executed: (\d+)/)?.[1],
        ) > 20,
    );
    await f.locator("canvas").click();
    await f.evaluate(() => (testInputs = []));
    const keys = Array.from(
      { length: count },
      (_, i) => saved["key." + id + "." + (i ? "p" + (i + 1) + "." : "") + "a"],
    );
    for (const key of keys) await p.keyboard.down(key);
    let calls = await f.evaluate(() => testInputs);
    for (let i = 0; i < count; i++)
      assert.ok(
        calls.some((c) => c[0] === i && c[1] === input && c[2] === 1),
        JSON.stringify(calls),
      );
    await p.keyboard.up(keys[0]);
    calls = await f.evaluate(() => testInputs);
    assert.ok(calls.some((c) => c[0] === 0 && c[1] === input && c[2] === 0));
    for (let i = 1; i < count; i++)
      assert.ok(!calls.some((c) => c[0] === i && c[1] === input && c[2] === 0));
    await p.evaluate(() => window.dispatchEvent(new Event("blur")));
    calls = await f.evaluate(() => testInputs);
    for (let i = 1; i < count; i++)
      assert.ok(calls.some((c) => c[0] === i && c[1] === input && c[2] === 0));
    for (const key of keys) await p.keyboard.up(key);
    await p.locator("#exit").click();
    await p.waitForFunction(
      () =>
        !document.querySelector("#library").hidden &&
        !document.querySelector("#screen iframe"),
    );
    console.log(
      "PASS",
      id,
      count,
      "independent native controller ports and releases",
    );
  }
  console.log(
    "PASS player tabs, preservation, reset, collision detection and persistence",
  );
} finally {
  await b.close();
  await stop();
}
