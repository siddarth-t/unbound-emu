import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir, readFile } from "node:fs/promises";
await mkdir(".artifacts", { recursive: true });
await build({
  entryPoints: ["src/security.ts"],
  outfile: ".artifacts/security.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { identify, hash, readState, stateEnvelope, validateSave } = await import(
  "../.artifacts/security.mjs"
);
test("rejects invalid ROM sizes, formats and executable bounds", () => {
  assert.throws(() => identify("bad.exe", new Uint8Array(512)));
  assert.throws(() => identify("bad.gba", new Uint8Array(512)));
  assert.throws(() => identify("bad.nds", new Uint8Array(512)));
});
test("recognizes original hardware probes", async () => {
  for (const id of ["gba", "nds"])
    assert.equal(
      identify(
        "probe." + id,
        await readFile(".artifacts/roms/unbound-" + id + "." + id),
      ).id,
      id,
    );
});
test("states bind to ROM and core version", () => {
  const game = { id: "abc", console: "gba" };
  const state = stateEnvelope(game, new Uint8Array([1, 2, 3]));
  assert.deepEqual([...readState(game, state)], [1, 2, 3]);
  assert.throws(() => readState({ ...game, id: "other" }, state));
  assert.throws(() => readState(game, { ...state, version: "different" }));
  assert.throws(() => readState(game, { ...state, data: [256] }));
});
test("save bounds and content hashes", async () => {
  assert.throws(() => validateSave(new Uint8Array()));
  assert.throws(() => validateSave(new Uint8Array(16 * 1024 * 1024 + 1)));
  assert.equal(
    await hash(new Uint8Array()),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  );
});
