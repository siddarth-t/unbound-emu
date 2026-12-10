import { byteBuffer } from "./assets";
import type { Game } from "./core/types";
let db: IDBDatabase;
export async function openStorage() {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("unboundemu", 2);
    r.onupgradeneeded = () => {
      for (const name of ["games", "roms", "saves", "states", "settings"])
        if (!r.result.objectStoreNames.contains(name))
          r.result.createObjectStore(name);
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      resolve(r.result);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () =>
      reject(Error("Close other UnboundEMU tabs to open storage."));
  });
}
export function get<T>(
  store: string,
  key: IDBValidKey,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const r = db.transaction(store).objectStore(store).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function put(
  store: string,
  key: IDBValidKey,
  value: unknown,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || Error("Storage write aborted"));
  });
}
export function list(): Promise<Game[]> {
  return new Promise((resolve, reject) => {
    const r = db.transaction("games").objectStore("games").getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function importGame(game: Game, rom: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["games", "roms"], "readwrite");
    tx.objectStore("games").put(game, game.id);
    // Large typed arrays exceed Chromium's IndexedDB serialized-value limit.
    // Blobs store their payload outside that serialized record.
    const stored =
      rom.byteLength > 64 * 1024 * 1024
        ? new Blob([byteBuffer(rom)], { type: "application/octet-stream" })
        : rom;
    tx.objectStore("roms").put(stored, game.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || Error("Import aborted"));
  });
}
export function remove(game: Game): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      ["games", "roms", "saves", "states", "settings"],
      "readwrite",
    );
    for (const name of ["games", "roms", "saves"])
      tx.objectStore(name).delete(game.id);
    tx.objectStore("settings").delete("game:" + game.id);
    for (let slot = 0; slot <= 9; slot++)
      tx.objectStore("states").delete(game.id + ":" + slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getRom(id: string): Promise<Uint8Array | undefined> {
  const value = await get<Uint8Array | Blob>("roms", id);
  return value instanceof Blob
    ? new Uint8Array(await value.arrayBuffer())
    : value;
}
