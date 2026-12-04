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

export function validateGameCubeRvz(bytes: Uint8Array) {
  if (bytes.length < 0x124) throw Error("Truncated RVZ header");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = (n: number) => v.getUint32(n);
  const wide = (n: number) => {
    const x = v.getBigUint64(n);
    if (x > BigInt(Number.MAX_SAFE_INTEGER)) throw Error("Invalid RVZ offset");
    return Number(x);
  };
  if (w(0) !== 0x52565a01) throw Error("Invalid RVZ signature");
  if (w(8) > 0x01000000) throw Error("Unsupported RVZ compatibility version");
  const headerSize = w(12),
    isoSize = wide(0x24);
  if (
    headerSize < 0xdc ||
    headerSize > 65536 ||
    0x48 + headerSize > bytes.length ||
    wide(0x2c) !== bytes.length
  )
    throw Error("Invalid RVZ header/file size");
  if (isoSize < 0x4440 || isoSize > 1459978240)
    throw Error("RVZ expanded disc size is outside GameCube limits");
  if (
    w(0x48) !== 1 ||
    w(0x74) !== 0xc2339f3d ||
    w(0x70) === 0x5d1c9ea3 ||
    w(0xd8) !== 0
  )
    throw Error("Only GameCube RVZ discs are supported, not Wii");
  const compression = w(0x4c),
    chunk = w(0x54);
  if (![0, 5].includes(compression))
    throw Error(
      "This RVZ compression is unsupported. Use Zstandard (Zstd) or uncompressed RVZ, or ISO/GCM.",
    );
  if (
    chunk < 32768 ||
    chunk > 32 * 1024 * 1024 ||
    (chunk < 2097152 ? (chunk & (chunk - 1)) !== 0 : chunk % 2097152 !== 0)
  )
    throw Error("Unsupported RVZ block size (32 KiB–32 MiB)");
  for (const [countAt, offsetAt, sizeAt, entrySize] of [
    [0xfc, 0x100, 0x108, 24],
    [0x10c, 0x110, 0x118, 12],
  ]) {
    const count = w(countAt),
      offset = wide(offsetAt),
      size = w(sizeAt);
    if (
      !count ||
      count > 65536 ||
      !size ||
      offset < 0x48 + headerSize ||
      offset + size > bytes.length ||
      (compression === 0 && size !== count * entrySize)
    )
      throw Error("Invalid RVZ metadata bounds");
  }
}
