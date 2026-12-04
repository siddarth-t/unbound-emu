// Validate offsets before passing a disc image to the native WASM parser.
export function validateGameCubeDisc(bytes: Uint8Array) {
  if (bytes.length < 0x4440) throw Error("Truncated GameCube disc header");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (offset: number) => v.getUint32(offset);
  if (word(0x1c) !== 0xc2339f3d || word(0x18) === 0x5d1c9ea3)
    throw Error(
      "Only raw GameCube ISO/GCM discs are supported; Wii and compressed images are not supported",
    );
  const within = (offset: number, size: number) =>
    offset >= 0 && size >= 0 && offset + size <= bytes.length;
  const appSize = word(0x2454) + word(0x2458);
  const entry = word(0x2450);
  if (
    !appSize ||
    appSize > 0x100000 ||
    !within(0x2460, appSize) ||
    entry < 0x81200000 ||
    entry >= 0x81200000 + appSize
  )
    throw Error("Invalid GameCube apploader bounds");
  const dol = word(0x420);
  if (dol < 0x2440 || !within(dol, 0x100))
    throw Error("Invalid disc executable offset");
  for (let i = 0; i < 18; i++) {
    const offset = word(dol + i * 4),
      size = word(dol + 0x90 + i * 4);
    if (size && (offset < 0x100 || !within(dol + offset, size)))
      throw Error("Disc executable section exceeds image bounds");
  }
  const fst = word(0x424),
    size = word(0x428);
  if (fst < 0x2440 || size < 12 || !within(fst, size))
    throw Error("Invalid disc filesystem bounds");
  const count = word(fst + 8);
  if (
    bytes[fst] !== 1 ||
    word(fst + 4) !== 0 ||
    !count ||
    count > 65536 ||
    count * 12 > size
  )
    throw Error("Invalid disc filesystem table");
  const names = bytes.subarray(fst + count * 12, fst + size);
  const parents = [count];
  for (let i = 1; i < count; i++) {
    while (parents.length && i >= parents[parents.length - 1]) parents.pop();
    const at = fst + i * 12,
      kind = bytes[at],
      name = word(at) & 0xffffff;
    if (name >= names.length || names.indexOf(0, name) < 0)
      throw Error("Invalid disc filename bounds");
    const offset = word(at + 4),
      length = word(at + 8);
    if (kind === 0) {
      if (!within(offset, length))
        throw Error("Disc file exceeds image bounds");
    } else if (kind === 1) {
      if (
        length <= i ||
        length > parents[parents.length - 1] ||
        offset >= i ||
        parents.length >= 64
      )
        throw Error("Invalid disc directory tree");
      parents.push(length);
    } else throw Error("Invalid disc entry type");
  }
}
