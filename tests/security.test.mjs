import { psxDisc, psxProgram, psxChd } from "../scripts/psx-probe.mjs";
import { rvzProbe } from "../scripts/rvz-probe.mjs";
import { gamecubeDiscProbe } from "../scripts/gamecube-disc-probe.mjs";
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
const { identify, normalizeRom, hash, readState, stateEnvelope, validateSave } =
  await import("../.artifacts/security.mjs");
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

test("Genesis validates cartridge headers and N64 byte orders share a canonical hash", async () => {
  const md = await readFile(".artifacts/roms/unbound-genesis.md");
  for (const ext of ["md", "gen", "bin"])
    assert.equal(identify("game." + ext, md).id, "genesis");
  const bad = Buffer.from(md);
  bad[0x100] = 0;
  assert.throws(() => identify("game.bin", bad));
  const z64 = await readFile(".artifacts/roms/unbound-n64.z64");
  for (const [ext, xor] of [
    ["z64", 0],
    ["v64", 1],
    ["n64", 3],
  ]) {
    const bytes = Uint8Array.from(z64, (_, i) => z64[i ^ xor]);
    assert.equal(identify("game." + ext, bytes).id, "n64");
    const original = bytes.slice();
    assert.equal(await hash(normalizeRom("n64", bytes)), await hash(z64));
    assert.deepEqual(bytes, original);
  }
  assert.throws(() => identify("bad.n64", new Uint8Array(4096)));
  assert.throws(() => identify("truncated.z64", z64.subarray(0, 4097)));
});

// 3DS and GameCube parsers must reject mislabeled and truncated files before a core runs.
test("3DS and GameCube formats reject invalid headers and DOL section bounds", () => {
  assert.throws(() => identify("bad.3ds", new Uint8Array(512)));
  assert.throws(() => identify("bad.3dsx", new Uint8Array(512)));
  const homebrew = new Uint8Array(512);
  homebrew.set(new TextEncoder().encode("3DSX"));
  assert.equal(identify("probe.3dsx", homebrew).id, "3ds");
  assert.throws(() => identify("bad.dol", new Uint8Array(512)));
  const dol = new Uint8Array(512),
    view = new DataView(dol.buffer);
  view.setUint32(0, 0x100);
  view.setUint32(0x90, 4);
  assert.equal(identify("probe.dol", dol).id, "gamecube");
  view.setUint32(0x90, 513);
  assert.throws(() => identify("truncated.dol", dol));
  assert.throws(() => identify("disc.iso", new Uint8Array(512)));
});

test("GameCube discs validate executable, apploader and filesystem bounds", () => {
  const disc = gamecubeDiscProbe();
  assert.equal(identify("probe.iso", disc).id, "gamecube");
  assert.equal(identify("probe.gcm", disc).id, "gamecube");
  for (const [offset, value] of [
    [0x1c, 0],
    [0x2454, 0xffffffff],
    [0x420, disc.length],
    [0x424, disc.length],
    [0x5008, 0xffffffff],
    [0x5010, disc.length],
  ]) {
    const bad = Buffer.from(disc);
    bad.writeUInt32BE(value, offset);
    assert.throws(() => identify("bad.iso", bad));
  }
});

test("RVZ accepts supported GameCube headers and rejects unsupported/corrupt metadata", () => {
  for (const compressed of [true, false]) {
    const rvz = rvzProbe(gamecubeDiscProbe(), compressed);
    assert.equal(identify("probe.rvz", rvz).id, "gamecube");
    for (const [at, value] of [
      [0, 0],
      [8, 0x02000000],
      [0x48, 2],
      [0x4c, 3],
      [0x54, 0],
      [0xfc, 0xffffffff],
      [0x108, 0xffffffff],
    ]) {
      const bad = Buffer.from(rvz);
      bad.writeUInt32BE(value, at);
      assert.throws(() => identify("bad.rvz", bad));
    }
    assert.throws(() =>
      identify("truncated.rvz", rvz.subarray(0, rvz.length - 1)),
    );
  }
});

test("GB and GBC validate checksum, size and color hardware flag", async () => {
  const { gameboyProbe } = await import("../scripts/gameboy-probe.mjs");
  const mono = gameboyProbe(),
    color = gameboyProbe(true);
  assert.equal(identify("mono.gb", mono).id, "gb");
  assert.equal(identify("color.gbc", color).id, "gbc");
  assert.equal(identify("color.gb", color).id, "gbc");
  assert.throws(() => identify("mono.gbc", mono));
  const bad = Buffer.from(mono);
  bad[0x134] ^= 1;
  assert.throws(() => identify("bad.gb", bad));
  assert.throws(() => identify("short.gb", mono.subarray(0, 32767)));
});

test("PS1 discs share extensions with Genesis and GameCube without stealing their imports", () => {
  for (const [ext, bytes] of [
    ["iso", psxDisc()],
    ["bin", psxDisc(true)],
    ["exe", psxProgram()],
    ["psx", psxProgram()],
  ]) {
    assert.equal(identify("probe." + ext, bytes).id, "psx");
    assert.throws(() =>
      identify("probe." + ext, bytes.subarray(0, bytes.length - 1)),
    );
  }
  const exe = psxProgram();
  exe.writeUInt32LE(0x80200000, 0x18);
  assert.throws(() => identify("probe.exe", exe));
  assert.throws(() => identify("probe.iso", new Uint8Array(2048 * 30)));
});

test("PS1 CHD v5 validates disc geometry, metadata, dependencies and map bounds", () => {
  const good = psxChd();
  assert.equal(identify("probe.chd", good).id, "psx");
  for (const [offset, value] of [
    [0, 0],
    [8, 128],
    [12, 4],
    [32, 4],
    [40, 4],
    [48, 2],
    [56, 0],
    [60, 512],
    [104, 1],
    [124, 10000],
    [Number(good.readBigUInt64BE(48)), 0],
  ]) {
    const bad = Buffer.from(good);
    bad.writeUInt32BE(value, offset);
    assert.throws(() => identify("bad.chd", bad));
  }
  assert.throws(() => identify("bad.chd", good.subarray(0, good.length - 1)));
});

test("PS1 CUE orders selected tracks, sanitizes names and rejects invalid references", async () => {
  await build({
    entryPoints: ["src/core/playstation.ts"],
    outfile: ".artifacts/ps-cue.mjs",
    bundle: true,
    platform: "node",
    format: "esm",
  });
  const { readPSCue } = await import("../.artifacts/ps-cue.mjs");
  const data = new File([psxDisc(true)], "Game Track.bin"),
    audio = new File([Buffer.alloc(2352 * 300)], "Music.bin");
  const cue =
    'FILE "game track.BIN" BINARY\nTRACK 01 MODE2/2352\nINDEX 01 00:00:00\nFILE Music.bin BINARY\nTRACK 02 AUDIO\nPREGAP 00:02:00\nINDEX 01 00:00:00';
  const sheet = (text) => new File([text], "Game.cue");
  const max = data.size + audio.size;
  const result = await readPSCue([audio, sheet(cue), data], max);
  assert.deepEqual(result.tracks, [data, audio]);
  assert.deepEqual(result.layout.sizes, [data.size, audio.size]);
  assert.match(result.layout.text, /FILE "track01.bin" BINARY/);
  assert.doesNotMatch(result.layout.text, /game track|music/i);
  const combined = cue
    .replace("FILE Music.bin BINARY\n", "")
    .replace("PREGAP 00:02:00\nINDEX 01 00:00:00", "INDEX 01 00:03:00");
  assert.equal(
    (await readPSCue([sheet(combined), data], max)).tracks.length,
    1,
  );
  for (const text of [
    cue.replace("Music.bin", "../Music.bin"),
    cue.replace("Music.bin", "missing.bin"),
    cue.replace("TRACK 02", "TRACK 04"),
    cue.replace("00:02:00", "00:02:75"),
    cue.replace("INDEX 01", "INDEX 00"),
    cue.replace("00:00:00", "00:04:00"),
    cue.replace("Music.bin", '"game track.BIN"'),
    "",
  ]) {
    await assert.rejects(readPSCue([data, audio, sheet(text)], max));
  }
  await assert.rejects(readPSCue([data, sheet(cue)], max), /Missing/);
  await assert.rejects(readPSCue([data, audio, sheet(cue)], max - 1));
  await assert.rejects(readPSCue([data, audio, audio, sheet(cue)], max));
  await assert.rejects(readPSCue([data, audio, sheet(cue), sheet(cue)], max));
  await assert.rejects(
    readPSCue(
      [new File([Buffer.alloc(data.size)], data.name), audio, sheet(cue)],
      max,
    ),
  );
});
