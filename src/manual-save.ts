import type { Game } from "./core/types";
import { hash } from "./security";

// Manual, ROM-bound backups. Keep payloads binary, including empty files
// and directories, instead of expanding card images into JSON arrays.
const maxData = 32 * 1024 * 1024;
const maxHeader = 1024 * 1024;
const maxEntries = 2048;
export const maxBackupBytes = maxData + maxHeader + 4 + 32;
export type SaveFiles = Map<string, Uint8Array | null>;
const root = "/libsdl/Alber/game/";
const directories = ["SaveData", "SDMC", "FormatInfo"];
const formatPath = "FormatInfo/SaveData.format";
export const cardName = "SlotA.raw";

interface PandaFS {
  readdir(path: string): string[];
  lstat(path: string): { mode: number; size: number };
  isDir(mode: number): boolean;
  isFile(mode: number): boolean;
  readFile(path: string): Uint8Array;
  mkdirTree(path: string): void;
  writeFile(path: string, data: Uint8Array): void;
}

function checkPath(name: string) {
  const parts = name.split("/");
  if (
    name.length > 512 ||
    parts.length > 20 ||
    parts.some(
      (part) =>
        !part ||
        part === "." ||
        part === ".." ||
        part.length > 255 ||
        /[\\:\x00-\x1f]/.test(part) ||
        part in Object.prototype,
    ) ||
    (!["SaveData", "SDMC"].includes(parts[0]) && name !== formatPath) ||
    parts.length < 2
  )
    throw Error("Invalid 3DS save path.");
}

export function collectPandaSave(fs: PandaFS): SaveFiles {
  const files: SaveFiles = new Map();
  let total = 0;
  function visit(dir: string) {
    for (const entry of fs.readdir(root + dir)) {
      if (entry === "." || entry === "..") continue;
      const path = dir + "/" + entry;
      if (dir === "FormatInfo" && path !== formatPath) continue;
      checkPath(path);
      const info = fs.lstat(root + path);
      if (files.size >= maxEntries) throw Error("Too many 3DS save files.");
      if (fs.isDir(info.mode)) {
        files.set(path, null);
        visit(path);
      } else if (fs.isFile(info.mode)) {
        total += info.size;
        if (total > maxData)
          throw Error("3DS saves over 32 MiB are unsupported.");
        files.set(path, fs.readFile(root + path));
      }
    }
  }
  for (const dir of directories) visit(dir);
  return files;
}

export function installPandaSave(fs: PandaFS, files: SaveFiles) {
  for (const [name, bytes] of files) {
    checkPath(name);
    const path = root + name;
    fs.mkdirTree(bytes === null ? path : path.slice(0, path.lastIndexOf("/")));
    if (bytes !== null) fs.writeFile(path, bytes);
  }
}

function validateFiles(game: Game, files: SaveFiles) {
  if (game.console === "gamecube") {
    const card = files.get(cardName);
    if (files.size !== 1 || !card || card.length !== 2 * 1024 * 1024)
      throw Error("Invalid Slot A card.");
    if (card.every((b) => b === 255))
      throw Error("The card is empty. Save in the game first.");
  } else if (game.console === "3ds") {
    let hasData = false;
    for (const [name, data] of files) {
      checkPath(name);
      if (name === formatPath && data === null)
        throw Error("Invalid 3DS format record.");
      if (name !== formatPath && data?.length) hasData = true;
      const parts = name.split("/");
      while (parts.length > 2) {
        parts.pop();
        const parent = parts.join("/");
        if (files.get(parent) !== null) throw Error("Invalid save directory.");
      }
    }
    if (!hasData) throw Error("No save data yet. Save in the game first.");
  } else throw Error("Unsupported save type.");
}

export async function encodeBackup(game: Game, files: SaveFiles) {
  validateFiles(game, files);
  const entries = Array.from(files, ([name, bytes]) => [
    name,
    bytes?.length ?? -1,
  ]);
  const header = new TextEncoder().encode(
    JSON.stringify({
      format: "UnboundEMU-save-1",
      rom: game.id,
      console: game.console,
      entries,
    }),
  );
  let length = 4 + header.length;
  for (const data of files.values()) length += data?.length ?? 0;
  if (
    files.size > maxEntries ||
    header.length > maxHeader ||
    length > maxData + 4 + header.length
  )
    throw Error("Save is too large.");
  const out = new Uint8Array(length + 32);
  new DataView(out.buffer).setUint32(0, header.length);
  out.set(header, 4);
  let offset = 4 + header.length;
  for (const bytes of files.values())
    if (bytes) {
      out.set(bytes, offset);
      offset += bytes.length;
    }
  out.set(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", out.subarray(0, length)),
    ),
    length,
  );
  return out;
}

export async function decodeBackup(
  game: Game,
  bytes: Uint8Array,
): Promise<SaveFiles> {
  const invalid = () => Error("Choose a valid UnboundEMU save for this game.");
  if (bytes.length < 37 || bytes.length > maxBackupBytes) throw invalid();
  const payload = bytes.subarray(0, -32);
  const offset =
    4 + new DataView(payload.buffer, payload.byteOffset).getUint32(0);
  if (
    offset > maxHeader + 4 ||
    offset > payload.length ||
    payload.length - offset > maxData
  )
    throw invalid();
  const checksum = Array.from(bytes.subarray(-32), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if ((await hash(payload)) !== checksum) throw invalid();
  let header;
  try {
    header = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        payload.subarray(4, offset),
      ),
    );
  } catch {
    throw invalid();
  }
  if (
    header?.format !== "UnboundEMU-save-1" ||
    header.rom !== game.id ||
    header.console !== game.console ||
    !Array.isArray(header.entries) ||
    header.entries.length > maxEntries
  )
    throw invalid();
  const files: SaveFiles = new Map();
  let at = offset;
  for (const entry of header.entries) {
    if (!Array.isArray(entry) || entry.length !== 2) throw invalid();
    const [name, size] = entry;
    if (
      typeof name !== "string" ||
      files.has(name) ||
      !Number.isSafeInteger(size) ||
      size < -1 ||
      size > payload.length - at
    )
      throw invalid();
    files.set(name, size === -1 ? null : payload.subarray(at, at + size));
    if (size > 0) at += size;
  }
  if (at !== payload.length) throw invalid();
  validateFiles(game, files);
  return files;
}
