import { consoles, consoleById } from "./registry";
import type { Game } from "./core/types";
export function identify(name: string, bytes: Uint8Array) {
  const ext = name.split(".").pop()?.toLowerCase();
  const c = consoles.find((c) => c.extensions.includes(ext || ""));
  if (!c) throw Error("Import an uncompressed .gba or .nds file.");
  if (bytes.length < c.screens.length * 192 || bytes.length > c.maxBytes)
    throw Error("ROM size is outside supported limits.");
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
  return c;
}
export async function hash(bytes: Uint8Array) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)),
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
