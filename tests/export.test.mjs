import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
await build({
  entryPoints: ["src/export.ts"],
  outfile: ".artifacts/export-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
await build({
  entryPoints: ["src/registry.ts"],
  outfile: ".artifacts/registry-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { renderBundle } = await import("../.artifacts/export-test.mjs");
const { consoles } = await import("../.artifacts/registry-test.mjs");
test("registry has unique ids, known assets and screen metadata", async () => {
  const lock = JSON.parse(await readFile("assets.lock.json", "utf8"));
  assert.equal(new Set(consoles.map((c) => c.id)).size, consoles.length);
  for (const c of consoles) {
    assert.ok(c.screens.every((s) => s.width > 0 && s.height > 0));
    if (c.optionalCore) {
      assert.ok(["panda3ds", "gecko"].includes(c.core));
      assert.equal(c.capabilities.states, c.id === "gamecube");
    } else
      assert.ok(
        lock.assets.some((a) => a.path === "cores/" + c.core + "-wasm.data"),
      );
    assert.equal(c.capabilities.debug, false);
  }
});
test("HTML packaging replaces formatted asset tags and escapes script boundaries", () => {
  const shell =
    '<html><head><link rel="stylesheet" href="./style.css" /></head><body><script src="./app.js"></script></body></html>';
  const result = renderBundle({
    shell,
    css: "body{color:red}",
    app: 'console.log("$&")',
    assets: {},
    lock: { version: "test", assets: [] },
    notices: "</script><script>bad()</script>",
  });
  assert.ok(result.includes("<style>body{color:red}</style>"));
  assert.ok(result.includes('console.log("$&")'));
  assert.ok(!result.includes("<script>bad()"));
  assert.equal((result.match(/<script>/g) || []).length, 1);
  assert.ok(!result.includes("<link rel="));
});
