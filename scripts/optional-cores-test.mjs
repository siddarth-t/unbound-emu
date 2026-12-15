import { gamecubeProbe } from "./gamecube-probe.mjs";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
await mkdir(".artifacts/engine-lab", { recursive: true });
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
const p = await b.newPage({ viewport: { width: 1200, height: 950 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  const offline = process.argv.includes("--offline");
  if (offline) {
    await p.goto(
      "http://127.0.0.1:4173/UnboundEMU-mgba-desmume-genesis_plus_gx-mupen64plus_next-panda3ds-gecko.html",
    );
    await p.context().setOffline(true);
  } else await p.goto("http://127.0.0.1:4173");
  await p.locator("#settings").click();
  await p.locator("#exportDialog").waitFor();
  const labels = await p.locator("#exportConsoles label").allTextContents();
  assert.deepEqual(
    labels.filter((label) => label.includes("High resource use")),
    [
      "Nintendo 3DS · High resource use",
      "Nintendo GameCube · High resource use",
    ],
  );
  await p.locator("#closeExport").click();
  const bytes = gamecubeProbe();
  await p.locator("#roms").setInputFiles({
    name: "probe.dol",
    mimeType: "application/octet-stream",
    buffer: bytes,
  });
  const badge = p.locator(".card .resource-badge");
  await badge.waitFor();
  assert.equal(await badge.textContent(), "High resource use");
  await p.getByRole("button", { name: "Play", exact: true }).click();
  await p
    .locator('#screen iframe[aria-busy="false"]')
    .waitFor({ timeout: 70000 });
  assert.equal(
    await p.locator("#system").textContent(),
    "Nintendo GameCube · High resource use",
  );
  assert.match(
    await p.locator("#resourceWarning").textContent(),
    /Progress is lost/,
  );
  let f = p.frames().find((f) => f !== p.mainFrame());
  await f.waitForFunction(() => window.unbound.frames > 20);
  assert.equal(await p.locator("#saveState").isDisabled(), true);
  assert.ok(await p.locator("#speedControls").isHidden());
  assert.ok(await p.locator("#saveControls").isHidden());
  await p.locator("#gameSettings").click();
  await p.getByRole("button", { name: "Audio", exact: true }).click();
  assert.ok(await p.locator("#setting-volume").isVisible());
  assert.ok(await p.locator("#setting-muted").isVisible());
  assert.equal(await p.locator("#setting-muteFast").count(), 0);
  await p.locator("#closeSettings").click();
  await p.screenshot({ path: ".artifacts/engine-lab/integrated-gamecube.png" });
  await p.locator("#pause").click();
  const paused = await f.evaluate(() => unbound.frames);
  await p.waitForTimeout(300);
  assert.equal(await f.evaluate(() => unbound.frames), paused);
  await p.locator("#pause").click();
  await f.waitForFunction((n) => unbound.frames > n, paused);
  await p.locator("#exit").click();
  await p.waitForFunction(() => !document.querySelector("#screen iframe"));
  assert.equal(p.frames().length, 1);
  const root = process.env.UNBOUND_PANDA_ROOT;
  {
    // Minimal 3DSX with one ARM branch to itself. No game data required.
    const idle = Buffer.alloc(56 + 4096);
    idle.write("3DSX");
    idle.writeUInt16LE(32, 4);
    idle.writeUInt16LE(8, 6);
    idle.writeUInt32LE(4096, 16);
    idle.writeUInt32LE(0xeafffffe, 56);
    const title = root ? "ctr-hello" : "idle";
    await p
      .locator("#roms")
      .setInputFiles(
        root
          ? root + "/run/ctr-hello.3dsx"
          : {
              name: "idle.3dsx",
              mimeType: "application/octet-stream",
              buffer: idle,
            },
      );
    const gameCard = p.locator(".card").filter({
      has: p.getByRole("heading", { name: title, exact: true }),
    });
    await gameCard
      .getByRole("button", { name: "Game settings", exact: true })
      .click();
    await p.getByRole("button", { name: "Display", exact: true }).click();
    await p
      .getByRole("checkbox", {
        name: "Use global: 3DS shader compatibility mode",
        exact: true,
      })
      .uncheck();
    await p.locator('[id="setting-softwareVertex"]').check();
    await p
      .getByRole("checkbox", {
        name: "Use global: 3DS screen layout",
        exact: true,
      })
      .uncheck();
    await p.locator("#setting-threeDsLayout").selectOption("horizontal");
    await p.locator("#saveSettings").click();
    await p.waitForFunction(
      () => !document.querySelector("#settingsDialog").open,
    );
    await p
      .locator(".card")
      .filter({
        has: p.getByRole("heading", { name: title, exact: true }),
      })
      .getByRole("button", { name: "Play", exact: true })
      .click();
    await p
      .locator('#screen iframe[aria-busy="false"]')
      .waitFor({ timeout: 70000 });
    f = p.frames().find((f) => f !== p.mainFrame());
    assert.equal(
      await p.locator("#system").textContent(),
      "Nintendo 3DS · High resource use",
    );
    await f.waitForFunction(() => unbound.frames > 120);
    assert.ok(await p.locator("#speedToggle").isEnabled());
    assert.ok(await p.locator("#volume").isEnabled());
    await f.waitForFunction(() => !!unbound.audio);
    const level = () => f.evaluate(() => unbound.audio.output.gain.value);
    assert.ok(Math.abs((await level()) - 0.7) < 0.001);
    await p.keyboard.press("m");
    assert.equal(await level(), 0);
    await p.keyboard.press("m");
    assert.ok((await level()) > 0);
    await p.locator("#gameSettings").click();
    await p.getByRole("button", { name: "Audio", exact: true }).click();
    await p
      .getByRole("checkbox", { name: "Use global: Mute during fast-forward" })
      .uncheck();
    await p.locator("#setting-muteFast").check();
    await p.locator("#saveSettings").click();
    await p.locator("#settingsDialog").waitFor({ state: "hidden" });
    await f.locator("canvas").focus();
    await p.keyboard.press("Space");
    await f.waitForFunction(() => unbound.speed === 2);
    assert.equal(await level(), 0);
    await p.keyboard.press("Space");
    await f.waitForFunction(() => unbound.speed === 1);
    assert.ok((await level()) > 0);
    assert.equal(await f.evaluate(() => unbound.softwareVertex), true);
    assert.match(
      await f.evaluate(() =>
        unbound.module.FS.readFile("/libsdl/Alber/config.toml", {
          encoding: "utf8",
        }),
      ),
      /AccelerateShaders = false/,
    );
    assert.equal(await f.evaluate(() => unbound.rom), null);
    assert.equal(
      await f.evaluate(() => unbound.romBufferShared),
      true,
      "MEMFS takes ownership without a second ROM copy",
    );
    assert.equal(
      await f.evaluate(() => {
        const M = unbound.module,
          original = M._web_layout;
        let calls = 0;
        M._web_layout = (...args) => {
          calls++;
          return original(...args);
        };
        unbound.applyLayout("horizontal");
        unbound.applyLayout("horizontal");
        M._web_layout = original;
        return calls;
      }),
      0,
      "Unchanged layout does not reset the canvas",
    );
    assert.deepEqual(
      await f.locator("canvas").evaluate((c) => [c.width, c.height]),
      [720, 240],
    );
    const touchPoint = await f.evaluate(() => {
      const M = unbound.module,
        fn = M._web_touch;
      window.touchLog = [];
      M._web_touch = (...a) => {
        touchLog.push(a);
        return fn(...a);
      };
      const c = document.querySelector("canvas"),
        r = c.getBoundingClientRect(),
        b = [0, 1, 2, 3].map((i) => M._web_layout_rect(i));
      return {
        x: ((b[0] + b[2] / 2) * r.width) / c.width,
        y: ((b[1] + b[3] / 2) * r.height) / c.height,
      };
    });
    await f.locator("canvas").click({ position: touchPoint });
    assert.ok(
      await f.evaluate(() =>
        touchLog.some(
          ([x, y, d]) =>
            d === 1 && Math.abs(x - 160) < 3 && Math.abs(y - 120) < 3,
        ),
      ),
    );
    assert.equal(await f.evaluate(() => touchLog.at(-1)[2]), 0);
    // A real canvas click unlocks miniaudio after browser autoplay suspension.
    await f.locator("canvas").click();
    await p.waitForTimeout(300);
    assert.equal(
      await f.evaluate(() => unbound.paused),
      false,
      "audio unlock must not stop the engine",
    );
    await p.screenshot({ path: ".artifacts/engine-lab/integrated-3ds.png" });
    await p.locator("#pause").click();
    assert.equal(await level(), 0);
    const n = await f.evaluate(() => unbound.frames);
    await p.waitForTimeout(300);
    assert.equal(await f.evaluate(() => unbound.frames), n);
    const shaderLog = await f.evaluate(() => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      const shader = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(
        shader,
        "#version 300 es\nthis is deliberately invalid GLSL",
      );
      gl.compileShader(shader);
      gl.deleteShader(shader);
      unbound.fail("Shader diagnostic test");
      return unbound.shaderError;
    });
    assert.ok(shaderLog && shaderLog.length > 0);
    assert.ok((await f.locator("#status").textContent()).includes(shaderLog));
    await p.waitForFunction(() => document.querySelector("#pause").disabled);
    assert.equal(await p.locator("#reset").isEnabled(), true);
    const previousFrame = f;
    const detached = p.waitForEvent("framedetached", {
      predicate: (frame) => frame === previousFrame,
    });
    await p.locator("#reset").click();
    await detached;
    await p
      .locator('#screen iframe[aria-busy="false"]')
      .waitFor({ timeout: 70000 });
    f = p.frames().find((frame) => frame !== p.mainFrame());
    await f.waitForFunction(() => unbound.frames > 20);
    assert.equal(await f.evaluate(() => !!unbound.failed), false);
    assert.deepEqual(
      await f.locator("canvas").evaluate((c) => [c.width, c.height]),
      [720, 240],
    );
    await p.locator("#exit").click();
    await p.waitForFunction(() => !document.querySelector("#screen iframe"));
    assert.equal(p.frames().length, 1);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS optional console imports, launch, pause/resume, disabled features and exit cleanup",
  );
} finally {
  await b.close();
}
