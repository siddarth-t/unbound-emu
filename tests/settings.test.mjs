import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
await build({
  entryPoints: ["src/settings.ts"],
  outfile: ".artifacts/settings-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { effectiveSettings, cleanSettings, bindingConflicts } = await import(
  "../.artifacts/settings-test.mjs"
);
test("game overrides inherit unrelated defaults and reset without affecting other games", () => {
  const global = { volume: 0.5, speed: 3 };
  const a = { speed: 6 };
  assert.equal(effectiveSettings(global, a).speed, 6);
  assert.equal(effectiveSettings(global, a).volume, 0.5);
  assert.equal(effectiveSettings(global).speed, 3);
  assert.equal(effectiveSettings({ ...global, volume: 0.8 }, a).volume, 0.8);
  assert.equal(effectiveSettings(global, {}).speed, 3);
});
test("invalid settings are ignored and keyboard conflicts are detected per console", () => {
  assert.deepEqual(
    cleanSettings({
      speed: Infinity,
      volume: 2,
      stateSlot: 10,
      "hotkey.speed": "ControlLeft",
      saveInterval: 0,
      unknown: true,
    }),
    {},
  );
  assert.equal(bindingConflicts(effectiveSettings({})).length, 0);
  assert.ok(
    bindingConflicts(effectiveSettings({ "hotkey.speed": "KeyZ" }), "gba")
      .length,
  );
  assert.equal(
    bindingConflicts(effectiveSettings({ "key.nds.x": "KeyZ" }), "gba").length,
    0,
  );
});

test("shortcuts only reserve keys for supported actions", () => {
  const settings = effectiveSettings({
    "hotkey.speed": "KeyX",
    "hotkey.save": "KeyZ",
  });
  assert.equal(bindingConflicts(settings, "gamecube").length, 1);
  assert.equal(bindingConflicts(settings, "3ds").length, 1);
  assert.equal(bindingConflicts(settings, "gba").length, 2);
});
