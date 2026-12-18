function ascii(bytes: Uint8Array, offset: number, length: number) {
  return new TextDecoder().decode(bytes.subarray(offset, offset + length));
}
// ISO and BIN overlap with GameCube and Genesis. Check the primary volume
// descriptor in the data portion of sector 16 before choosing a system.
export function isPSDisc(bytes: Uint8Array) {
  return [
    [2048, 0],
    [2352, 24],
    [2352, 16],
  ].some(([stride, offset]) => {
    const p = 16 * stride + offset;
    return (
      bytes.length >= stride * 20 &&
      bytes.length % stride === 0 &&
      bytes[p] === 1 &&
      ascii(bytes, p + 1, 5) === "CD001" &&
      bytes[p + 6] === 1 &&
      ascii(bytes, p + 8, 11) === "PLAYSTATION"
    );
  });
}
export function validatePSExe(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4096 || ascii(bytes, 0, 8) !== "PS-X EXE")
    throw Error("Expected PlayStation PS-X EXE homebrew.");
  const address = v.getUint32(0x18, true) & 0x1fffffff,
    size = v.getUint32(0x1c, true),
    pc = v.getUint32(0x10, true) & 0x1fffffff;
  if (
    !size ||
    size % 2048 ||
    size + 2048 > bytes.length ||
    address + size > 0x200000 ||
    pc < address ||
    pc >= address + size ||
    pc % 4
  )
    throw Error("Invalid PlayStation program bounds.");
}
