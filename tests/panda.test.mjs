import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
await build({
  entryPoints: ["src/core/panda.ts"],
  outfile: ".artifacts/panda-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { createPandaClock } = await import("../.artifacts/panda-test.mjs");
test("3DS pacing follows fractional speed on 60 and 120 Hz displays without catch-up bursts", () => {
  for (const rate of [60, 120]) {
    for (const speed of [1, 1.5, 2, 3.5, 8]) {
      const clock = createPandaClock();
      let frames = 0;
      const step = () => frames++;
      clock.step(0, speed, step);
      frames = 0;
      for (let i = 1; i <= rate; i++)
        clock.step((i * 1000) / rate, speed, step);
      assert.equal(frames, 60 * speed);
      frames = 0;
      clock.step(30000, speed, step);
      assert.ok(frames <= Math.ceil(speed));
      clock.reset();
      frames = 0;
      clock.step(60000, 1, step);
      assert.equal(frames, 1);
    }
  }
});
