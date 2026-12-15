import { hash } from "../security";
// Gecko snapshots contain native engine structures. Keep them binary and
// local to the exact WASM build. Never route imported state JSON here.
interface Snapshot {
  rom: string;
  build: string;
  digest: string;
  data: Uint8Array;
}
function checkSnapshot(data: Uint8Array) {
  if (
    !(data instanceof Uint8Array) ||
    data.length < 17 ||
    data.length > 64 * 1024 * 1024 ||
    String.fromCharCode(...data.subarray(0, 4)) !== "GKST" ||
    new DataView(data.buffer, data.byteOffset).getBigUint64(9, true) >
      96n * 1024n * 1024n
  )
    throw Error("Invalid GameCube state.");
}

export async function packSnapshot(
  rom: string,
  build: string,
  data: Uint8Array,
): Promise<Snapshot> {
  checkSnapshot(data);
  return { rom, build, data, digest: await hash(data) };
}
export async function unpackSnapshot(
  rom: string,
  build: string,
  value: unknown,
) {
  const s = value as Snapshot;
  if (!s || s.rom !== rom || !build || s.build !== build)
    throw Error("This state needs the same game and GameCube engine build.");
  checkSnapshot(s.data);
  if ((await hash(s.data)) !== s.digest) throw Error("Damaged GameCube state.");
  return s.data;
}
