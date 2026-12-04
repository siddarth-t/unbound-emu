// Opt-in large allocation regression; requires several GiB of free memory.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { gamecubeDiscProbe } from "./gamecube-disc-probe.mjs";
import { rvzProbe } from "./rvz-probe.mjs";
const fixture = rvzProbe(gamecubeDiscProbe());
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
    r.end(fixture);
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
  for (const mib of [32, 1024]) {
    const p = await b.newPage();
    p.on("console", (m) => {
      if (m.type() === "error") console.log("CORE", m.text().slice(0, 700));
    });
    await p.goto("http://127.0.0.1:4196");
    await p.waitForFunction(() => window.ready);
    const result = await p.evaluate(async (mib) => {
      const bytes = new Uint8Array(mib * 1024 * 1024);
      bytes.set(new Uint8Array(await (await fetch("/probe")).arrayBuffer()));
      new DataView(bytes.buffer).setBigUint64(0x2c, BigInt(bytes.length));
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
    assert.equal(result.result, "started", result.stack);
    assert.ok(result.after > mib * 1024 * 1024);
    await p.close();
  }
} finally {
  await b.close();
  server.close();
}
