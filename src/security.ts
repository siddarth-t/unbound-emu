import { validateGameCubeDisc, validateGameCubeRvz } from "./core/disc";
import { isPSDisc, validatePSExe, validatePSChd } from "./core/playstation";
import { consoles, consoleById } from "./registry";
import type { Game } from "./core/types";
export function identify(name: string, bytes: Uint8Array) {
  const ext = name.split(".").pop()?.toLowerCase();
  let c = consoles.find((c) => c.extensions.includes(ext || ""));
  if (ext === "iso" || ext === "bin")
    c = consoleById(
      isPSDisc(bytes) ? "psx" : ext === "iso" ? "gamecube" : "genesis",
    );
  if (!c) throw Error("Choose a supported game file.");
  if (bytes.length < c.screens.length * 192 || bytes.length > c.maxBytes)
    throw Error("ROM size is outside supported limits.");
  if (ext === "chd") validatePSChd(bytes);
  if (ext === "exe" || ext === "psx") validatePSExe(bytes);
  if (c.id === "gb" || c.id === "gbc") {
    if (
      bytes.length < 32768 ||
      bytes[0x104] !== 0xce ||
      bytes[0x105] !== 0xed ||
      bytes[0x106] !== 0x66 ||
      bytes[0x107] !== 0x66
    )
      throw Error("Invalid Game Boy cartridge header.");
    let checksum = 0;
    for (let i = 0x134; i <= 0x14c; i++)
      checksum = (checksum - bytes[i] - 1) & 255;
    if (checksum !== bytes[0x14d])
      throw Error("Game Boy header checksum is invalid.");
    const size = bytes[0x148],
      expected =
        size <= 8
          ? 32768 * 2 ** size
          : (
              { 82: 72 * 16384, 83: 80 * 16384, 84: 96 * 16384 } as Record<
                number,
                number
              >
            )[size];
    if (!expected || bytes.length < expected)
      throw Error("Game Boy ROM is truncated or has an unsupported size.");
    const color = !!(bytes[0x143] & 0x80);
    if (ext === "gbc" && !color)
      throw Error("This is a monochrome cartridge; use the .gb extension.");
    c = consoleById(color ? "gbc" : "gb");
  }
  if (c.id === "gba" && bytes[0xb2] !== 0x96)
    throw Error("Invalid GBA header.");
  if (c.id === "nds") {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (const start of [0x20, 0x30]) {
      const offset = v.getUint32(start, true),
        size = v.getUint32(start + 12, true);
      if (offset < 0x200 || !size || offset + size > bytes.length)
        throw Error("Invalid DS executable bounds.");
    }
  }
  if (c.id === "genesis") {
    if (
      bytes.length < 512 ||
      bytes.length % 2 ||
      new TextDecoder().decode(bytes.subarray(0x100, 0x104)) !== "SEGA"
    )
      throw Error(
        "Invalid Genesis cartridge header. Use a raw .md/.gen/.bin ROM, not an interleaved SMD or disc image.",
      );
  }
  if (c.id === "n64") {
    const signature = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    ).getUint32(0);
    if (
      bytes.length < 4096 ||
      bytes.length % 4 ||
      ![0x80371240, 0x37804012, 0x40123780].includes(signature)
    )
      throw Error("Invalid Nintendo 64 cartridge header.");
  }
  if (c.id === "3ds") {
    const magic = (offset: number) =>
      new TextDecoder().decode(bytes.subarray(offset, offset + 4));
    if (
      !(ext === "3dsx"
        ? magic(0) === "3DSX"
        : ["NCSD", "NCCH"].includes(magic(0x100)))
    )
      throw Error(
        "Invalid 3DS header. Use decrypted 3DS/CCI/CXI or 3DSX homebrew.",
      );
  }
  if (c.id === "gamecube" && ext === "rvz") validateGameCubeRvz(bytes);
  else if (c.id === "gamecube" && ext !== "dol") validateGameCubeDisc(bytes);
  if (c.id === "gamecube" && ext === "dol") {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let sections = 0;
    for (let i = 0; i < 18; i++) {
      const offset = view.getUint32(i * 4),
        size = view.getUint32(0x90 + i * 4);
      if (!size) continue;
      if (offset < 0x100 || offset + size > bytes.length)
        throw Error("Invalid DOL section bounds");
      sections++;
    }
    if (!sections) throw Error("DOL has no executable sections");
  }
  return c;
}
export async function hash(bytes: Uint8Array) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        bytes.buffer instanceof ArrayBuffer
          ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
          : new Uint8Array(bytes),
      ),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function validateSave(data: Uint8Array) {
  if (!data.length || data.length > 16 * 1024 * 1024)
    throw Error("Save must be between 1 byte and 16 MiB.");
}
export function stateEnvelope(game: Game, data: Uint8Array) {
  return {
    format: 1,
    rom: game.id,
    core: consoleById(game.console).core,
    version: consoleById(game.console).version,
    data: Array.from(data),
  };
}
export function readState(game: Game, value: unknown) {
  const s = value as ReturnType<typeof stateEnvelope>;
  const c = consoleById(game.console);
  if (
    !s ||
    s.format !== 1 ||
    s.rom !== game.id ||
    s.core !== c.core ||
    s.version !== c.version ||
    !Array.isArray(s.data) ||
    !s.data.length ||
    s.data.length > 32 * 1024 * 1024 ||
    !s.data.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  )
    throw Error("State does not match this ROM/core version or is invalid.");
  return new Uint8Array(s.data);
}

export function normalizeRom(consoleId: string, bytes: Uint8Array): Uint8Array {
  if (consoleId !== "n64") return bytes;
  const magic = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  ).getUint32(0);
  if (magic === 0x80371240) return bytes;
  const result = new Uint8Array(bytes.length);
  const xor = magic === 0x37804012 ? 1 : 3;
  for (let i = 0; i < bytes.length; i++) result[i] = bytes[i ^ xor];
  return result;
}
