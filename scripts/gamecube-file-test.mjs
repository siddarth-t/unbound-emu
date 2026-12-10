// Opt-in large allocation regression; requires several GiB of free memory.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readFile, stat, mkdir } from "node:fs/promises";

const file = process.argv[2];
if (!file)
  throw Error(
    "Usage: node scripts/gamecube-file-test.mjs <local GameCube RVZ path>",
  );
const errors = [];
const mib = (await stat(file)).size / 1024 / 1024;
await mkdir(".artifacts/engine-lab", { recursive: true });
const server = createServer(async (q, r) => {
  if (q.url === "/") {
    r.setHeader("Content-Type", "text/html");
    r.end(
      '<script type="module">import * as core from "/core.js";window.core=core;window.wasm=await core.default({module_or_path:"/core.wasm"});window.ready=true;</script>',
    );
    return;
  }
  const map = {
    "/core.js": "gecko-loader.js",
    "/core.wasm": "gecko-wasm.data",
  };
  if (q.url === "/probe") {
    createReadStream(file).pipe(r);
    return;
  }
  if (q.url === "/favicon.ico") {
    r.writeHead(204);
    r.end();
    return;
  }
  if (!map[q.url]) {
    r.writeHead(404);
    r.end();
    return;
  }
  r.setHeader(
    "Content-Type",
    q.url.endsWith(".js") ? "text/javascript" : "application/wasm",
  );
  r.end(await readFile("public/vendor/cores/" + map[q.url]));
});
await new Promise((r) => server.listen(4196, "127.0.0.1", r));
const b = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  {
    const p = await b.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => {
      if (m.type() === "error") {
        errors.push(m.text());
        console.log("CORE", m.text().slice(0, 700));
      }
    });
    await p.goto("http://127.0.0.1:4196");
    await p.waitForFunction(() => window.ready);
    const result = await p.evaluate(async (mib) => {
      const bytes = new Uint8Array(await (await fetch("/probe")).arrayBuffer());
      const before = wasm.memory.buffer.byteLength;
      try {
        core.start_emulator(bytes, "large.rvz", undefined);
        return {
          mib,
          before,
          after: wasm.memory.buffer.byteLength,
          result: "started",
        };
      } catch (e) {
        return {
          mib,
          before,
          after: wasm.memory.buffer.byteLength,
          error: String(e),
          stack: e.stack,
        };
      }
    }, mib);
    console.log(result);
    await p.waitForTimeout(60000);
    await p.screenshot({
      path: ".artifacts/engine-lab/gamecube-file-check.png",
    });
    assert.equal(result.result, "started", result.stack);
    assert.ok(result.after > mib * 1024 * 1024);
    assert.deepEqual(
      errors,
      [],
      "Engine failed during the 60-second observation",
    );
    console.log(
      "PASS local RVZ startup and 60 seconds without a reported engine error; gameplay is not asserted",
    );
    await p.close();
  }
} finally {
  await b.close();
  server.close();
}
