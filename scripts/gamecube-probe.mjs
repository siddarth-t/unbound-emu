// Original framebuffer test program, contains no game or firmware data.
export function gamecubeProbe() {
  const code = [
    0x3c60cc00, 0x3c800010, 0x9083201c, 0x90832024, 0x38802800, 0xb0832048,
    0x38800001, 0xb0832002, 0x38800f06, 0xb0832000, 0x388001ad, 0x90832004,
    0x48000000,
  ];
  const bytes = Buffer.alloc(0x200 + 640 * 480 * 2);
  for (const [offset, value] of [
    [0, 0x100],
    [0x48, 0x80003100],
    [0x90, code.length * 4],
    [0xe0, 0x80003100],
    [0x1c, 0x200],
    [0x64, 0x80100000],
    [0xac, 640 * 480 * 2],
  ])
    bytes.writeUInt32BE(value, offset);
  code.forEach((word, i) => bytes.writeUInt32BE(word, 0x100 + i * 4));
  for (let i = 0; i < 640 * 480 * 2; i += 4)
    bytes.writeUInt32BE(i < 640 * 240 * 2 ? 0x525a52f0 : 0x29f0296e, 0x200 + i);

  return bytes;
}
