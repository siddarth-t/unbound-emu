import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
await build({
  entryPoints: ["src/core/gamecube-state.ts"],
  outfile: ".artifacts/gamecube-state-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { packSnapshot, unpackSnapshot } = await import(
  "../.artifacts/gamecube-state-test.mjs"
);
test("GameCube slots retain compact binary data and verify the game, build, size and checksum", async () => {
  const data = new Uint8Array(24);
  data.set(new TextEncoder().encode("GKST"));
  const view = new DataView(data.buffer);
  view.setBigUint64(9, 55647047n, true);
  const snapshot = await packSnapshot("a", "build1", data);
  assert.deepEqual(
    await unpackSnapshot("a", "build1", structuredClone(snapshot)),
    data,
  );
  await assert.rejects(unpackSnapshot("b", "build1", snapshot));
  await assert.rejects(unpackSnapshot("a", "build2", snapshot));
  await assert.rejects(
    unpackSnapshot("a", "build1", { ...snapshot, data: [...data] }),
  );
  data[20] = 255;
  await assert.rejects(unpackSnapshot("a", "build1", snapshot), /Damaged/);
  view.setBigUint64(9, 512n * 1024n * 1024n, true);
  await assert.rejects(packSnapshot("a", "build1", data), /Invalid/);
});
