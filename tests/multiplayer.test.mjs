import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
for (const name of ["settings", "multiplayer"])
  await build({
    entryPoints: ["src/" + name + ".ts"],
    outfile: ".artifacts/" + name + "-multi.mjs",
    bundle: true,
    format: "esm",
    platform: "node",
  });
const { effectiveSettings, cleanSettings, bindingConflicts } = await import(
  "../.artifacts/settings-multi.mjs"
);
const { controllerDefaults, changePlayers, bindingId } = await import(
  "../.artifacts/multiplayer-multi.mjs"
);
test("every supported count has complete conflict-free reset defaults", () => {
  for (const [id, max, buttons] of [
    ["n64", 4, 18],
    ["genesis", 2, 12],
    ["psx", 2, 14],
  ])
    for (let count = 1; count <= max; count++) {
      const d = controllerDefaults(id, count);
      assert.equal(Object.keys(d).length, count * buttons);
      assert.ok(Object.values(d).every(Boolean));
      assert.deepEqual(cleanSettings(d), d);
      assert.deepEqual(
        bindingConflicts(
          effectiveSettings({ ["players." + id]: count, ...d }),
          id,
        ),
        [],
      );
    }
});
test("adding and removing players preserves edits and retained bindings", () => {
  let saved = { "key.n64.a": "KeyT" };
  for (let count = 2; count <= 4; count++) {
    const before = effectiveSettings(saved);
    saved = { ...saved, ...changePlayers("n64", before, count) };
    assert.equal(saved["key.n64.a"], "KeyT");
    for (let p = 0; p < count - 1; p++)
      for (const [key, v] of Object.entries(controllerDefaults("n64", p + 1)))
        if (p === 0 || key.includes(".p" + (p + 1) + "."))
          assert.equal(effectiveSettings(saved)[key], before[key]);
    assert.deepEqual(bindingConflicts(effectiveSettings(saved), "n64"), []);
  }
  const original = effectiveSettings(saved);
  saved = { ...saved, ...changePlayers("n64", original, 1) };
  assert.equal(saved["key.n64.p4.a"], original["key.n64.p4.a"]);
  saved = { ...saved, ...changePlayers("n64", effectiveSettings(saved), 4) };
  assert.deepEqual(effectiveSettings(saved), original);
});
test("count reset is explicit and scoped; inactive players do not conflict", () => {
  const custom = {
    "key.n64.a": "KeyT",
    "players.n64": 2,
    "key.n64.p4.a": "KeyT",
    volume: 0.4,
  };
  assert.deepEqual(bindingConflicts(effectiveSettings(custom), "n64"), []);
  const reset = { ...custom, ...controllerDefaults("n64", 2) };
  assert.notEqual(reset["key.n64.a"], "KeyT");
  assert.equal(reset.volume, 0.4);
  assert.equal(reset["key.n64.p4.a"], "KeyT");
  assert.equal(
    effectiveSettings(custom, { "key.n64.p2.a": "KeyY" })["key.n64.a"],
    "KeyT",
  );
  assert.deepEqual(
    cleanSettings({ "players.gba": 2, "players.genesis": 4, "players.n64": 5 }),
    {},
  );
});
