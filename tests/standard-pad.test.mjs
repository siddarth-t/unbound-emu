import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
await build({
  entryPoints: ["src/core/standard-pad.ts"],
  outfile: ".artifacts/standard-pad-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { readStandardPad } = await import("../.artifacts/standard-pad-test.mjs");

function pad(axes, pressed = []) {
  return {
    axes,
    buttons: Array.from({ length: 16 }, (_, i) => ({
      pressed: pressed.includes(i),
    })),
  };
}
test("3DS ignores stick drift, bounds diagonals and combines duplicate shoulders", () => {
  const idle = readStandardPad(true, pad([0.09, -0.08]));
  assert.deepEqual([idle.circleX, idle.circleY], [0, 0]);
  const full = readStandardPad(true, pad([1, 1], [1, 4, 6, 8, 12]));
  assert.deepEqual([...full.buttons], [1, 512, 4, 64]);
  assert.equal(full.circleX, -full.circleY);
  assert.ok(Math.abs(Math.hypot(full.circleX, full.circleY) - 156) < 1);
});
test("GameCube reads both sticks, D-pad, shoulders and face buttons separately", () => {
  const state = readStandardPad(
    false,
    pad([-0.7, 0.1, 0.8, -0.6], [0, 1, 2, 3, 5, 6, 7, 9, 15]),
  );
  assert.deepEqual(
    state.buttons,
    new Set([2, 19, 16, 4, 6, 5, 7, 11, 9, 10, 8, 15]),
  );
  assert.deepEqual(readStandardPad(false, pad([])).buttons, new Set());
});
