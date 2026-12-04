import { hash } from "./security";
export interface Asset {
  path: string;
  url: string;
  bytes: number;
  sha256: string;
}
export interface Bundle {
  assets: Record<string, string>;
  lock: { version: string; assets: Asset[] };
  shell: string;
  app: string;
  css: string;
  notices: string;
}
declare global {
  interface Window {
    UNBOUND_BUNDLE?: Bundle;
  }
}
let lock: Bundle["lock"];
export async function getLock(signal?: AbortSignal) {
  signal?.throwIfAborted();
  return (lock ||=
    window.UNBOUND_BUNDLE?.lock ||
    (await fetch("./assets.lock.json", { signal })
      .catch(() => {
        throw Error(
          "Cannot reach the emulator files. Start the local preview server, or open the exported standalone HTML.",
        );
      })
      .then((r) => {
        if (!r.ok) throw Error("Asset manifest unavailable");
        return r.json();
      })));
}
export function forCores(assets: Asset[], cores: string[]) {
  return assets.filter(
    (a) =>
      !a.path.startsWith("cores/") ||
      cores.some(
        (c) =>
          a.path.startsWith("cores/" + c + "-") ||
          a.path === "cores/reports/" + c + ".json",
      ),
  );
}
export async function assetBytes(asset: Asset, signal?: AbortSignal) {
  signal?.throwIfAborted();
  let bytes: Uint8Array;
  const embedded = window.UNBOUND_BUNDLE?.assets[asset.path];
  if (embedded) {
    bytes = Uint8Array.from(atob(embedded), (c) => c.charCodeAt(0));
  } else {
    const r = await fetch("./vendor/" + asset.path, { signal });
    if (!r.ok) throw Error("Missing local emulator asset: " + asset.path);
    bytes = new Uint8Array(await r.arrayBuffer());
  }
  if (bytes.length !== asset.bytes || (await hash(bytes)) !== asset.sha256)
    throw Error("Emulator asset failed integrity verification: " + asset.path);
  signal?.throwIfAborted();
  return bytes;
}
export function base64(bytes: Uint8Array) {
  let result = "";
  for (let i = 0; i < bytes.length; i += 32768)
    result += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(result);
}
