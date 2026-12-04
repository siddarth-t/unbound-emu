import { gamecubeProbe } from "./gamecube-probe.mjs";
// Original mini-disc: our apploader requests code and a separate pixel-data
// file through the emulated DVD interface. No Nintendo code/assets are used.
export function gamecubeDiscProbe() {
  const dol = gamecubeProbe(),
    bytes = Buffer.alloc(0x20000 + 640 * 480 * 2);
  const word = (at, value) => bytes.writeUInt32BE(value >>> 0, at);
  bytes.write("UTST00", 0, "ascii");
  word(0x1c, 0xc2339f3d);
  bytes.write("UnboundEMU disc read probe", 0x20, "ascii");
  word(0x420, 0x6000);
  word(0x424, 0x5000);
  word(0x428, 36);
  word(0x42c, 36);
  word(0x5000, 0x01000000);
  word(0x5008, 2);
  word(0x500c, 0);
  word(0x5010, 0x20000);
  word(0x5014, 640 * 480 * 2);
  bytes.write("pixels.yuv\0", 0x5018, "ascii");
  bytes.write("2026/12/03", 0x2440, "ascii");
  word(0x2450, 0x81200000);
  word(0x2454, 0x104);
  const code = (offset, words) =>
    words.forEach((w, i) => word(0x2460 + offset + 4 * i, w));
  // Entry fills the IPL's init/main/close callback pointers.
  code(
    0,
    [
      0x3cc08120, 0x60c70040, 0x90e30000, 0x60c70050, 0x90e40000, 0x60c700c0,
      0x90e50000, 0x4e800020,
    ],
  );
  code(0x40, [0x4e800020]);
  // First callback requests executable bytes at 0x10000 -> RAM 0x80010000.
  code(
    0x50,
    [
      0x3cc08120, 0x80e60100, 0x2c070000, 0x40820034, 0x38e00001, 0x90e60100,
      0x3cc08001, 0x90c30000, 0x38c00100, 0x90c40000, 0x3cc00001, 0x90c50000,
      0x38600001, 0x4e800020,
    ],
  );
  // Second callback requests separate image data -> RAM 0x80100000.
  code(
    0x90,
    [
      0x3cc08010, 0x90c30000, 0x3cc00009, 0x60c66000, 0x90c40000, 0x3cc00002,
      0x90c50000, 0x38600000, 0x4e800020,
    ],
  );
  code(0xc0, [0x3c608001, 0x4e800020]);
  // Conventional DOL metadata, although the apploader performs these reads.
  dol.copy(bytes, 0x6000, 0, 0x100);
  word(0x6000, 0xa000);
  word(0x6048, 0x80010000);
  word(0x60e0, 0x80010000);
  word(0x601c, 0x1a000);
  dol.copy(bytes, 0x10000, 0x100, 0x200);
  dol.copy(bytes, 0x20000, 0x200);
  return bytes;
}
