import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
await build({
  entryPoints: ["src/assets.ts"],
  outfile: ".artifacts/assets-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { decodeBase64, byteBuffer } = await import(
  "../.artifacts/assets-test.mjs"
);
test("embedded bytes round-trip through native and fallback decoders", () => {
  const bytes = Uint8Array.from({ length: 65539 }, (_, i) => i % 256);
  const encoded = Buffer.from(bytes).toString("base64");
  assert.deepEqual(decodeBase64(encoded), bytes);
  const original = Uint8Array.fromBase64;
  try {
    Uint8Array.fromBase64 = undefined;
    assert.deepEqual(decodeBase64(encoded), bytes);
    assert.equal(decodeBase64("").length, 0);
  } finally {
    Uint8Array.fromBase64 = original;
  }
});
test("Blob input reuses whole buffers but never exposes neighboring view bytes", () => {
  const bytes = new Uint8Array([7, 8, 9, 10]);
  assert.equal(byteBuffer(bytes), bytes.buffer);
  assert.deepEqual(
    new Uint8Array(byteBuffer(bytes.subarray(1, 3))),
    new Uint8Array([8, 9]),
  );
});
