import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createHash } from "node:crypto";
await build({
  entryPoints: ["src/manual-save.ts"],
  outfile: ".artifacts/manual-save-test.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { encodeBackup, decodeBackup, cardName } = await import(
  "../.artifacts/manual-save-test.mjs"
);
const game = { console: "3ds", id: "abc" };
const files = new Map([
  ["SaveData/one", null],
  ["SaveData/one/main", Uint8Array.of(0, 1, 255)],
  ["SDMC/empty", new Uint8Array()],
  ["FormatInfo/SaveData.format", Uint8Array.of(1)],
]);

test("manual backups round trip and are bound to the exact game", async () => {
  const data = await encodeBackup(game, files);
  assert.deepEqual(await decodeBackup(game, data), files);
  await assert.rejects(decodeBackup({ ...game, id: "different" }, data));
  await assert.rejects(decodeBackup({ ...game, console: "gamecube" }, data));
  await assert.rejects(decodeBackup(game, data.subarray(0, -1)));
  data[data.length - 33] ^= 1;
  await assert.rejects(decodeBackup(game, data));
});
test("empty or incomplete saves cannot be exported", async () => {
  await assert.rejects(encodeBackup(game, new Map()));
  await assert.rejects(
    encodeBackup(
      game,
      new Map([["FormatInfo/SaveData.format", Uint8Array.of(1)]]),
    ),
  );
  for (const size of [1, 2 * 1024 * 1024])
    await assert.rejects(
      encodeBackup(
        { ...game, console: "gamecube" },
        new Map([[cardName, new Uint8Array(size).fill(255)]]),
      ),
    );
});
test("even checksummed inputs cannot escape the save folders or alias files", async () => {
  for (const entries of [
    [["../config.toml", 1]],
    [["SaveData/../config.toml", 1]],
    [["SDMC/__proto__", 1]],
    [["FormatInfo/config.toml", 1]],
    [
      ["SaveData/one", 1],
      ["SaveData/one", 0],
    ],
    [
      ["SaveData/file", 1],
      ["SaveData/file/sub", -1],
    ],
    [["SDMC/a", 2]],
    [["SDMC/a", -2]],
  ]) {
    const header = Buffer.from(
      JSON.stringify({
        format: "UnboundEMU-save-1",
        rom: game.id,
        console: game.console,
        entries,
      }),
    );
    const body = Buffer.concat([Buffer.alloc(4), header, Buffer.of(1)]);
    body.writeUInt32BE(header.length);
    const data = Buffer.concat([
      body,
      createHash("sha256").update(body).digest(),
    ]);
    await assert.rejects(decodeBackup(game, data));
  }
});
