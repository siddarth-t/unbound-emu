import { mkdir, writeFile } from "node:fs/promises";
await mkdir(".artifacts/roms", { recursive: true });
// Original ARM hardware probes. No commercial code, logos, BIOS or firmware.
function program(base, nds = false) {
  const words = [],
    literals = [],
    fix = [];
  const emit = (w) => words.push(w >>> 0);
  const ldr = (reg, value) => {
    fix.push([words.length, reg, literals.length]);
    literals.push(value);
    emit(0);
  };
  ldr(0, 0x04000000);
  ldr(1, nds ? 0x00020000 : 0x0403);
  emit(0xe5801000);
  if (nds) {
    ldr(0, 0x04000240);
    emit(0xe3a01080);
    emit(0xe5c01000);
    ldr(0, 0x04000304);
    ldr(1, 0x820f);
    emit(0xe1c010b0);
  }
  ldr(0, nds ? 0x06800000 : 0x06000000);
  ldr(1, 0x03e0);
  ldr(2, nds ? 256 * 192 : 240 * 160);
  const loop = words.length;
  emit(0xe0c010b2);
  emit(0xe2522001);
  emit(0x1a000000 | ((loop - words.length - 2) & 0xffffff));
  if (!nds) {
    ldr(0, 0x0e000000);
    emit(0xe3a0102a);
    emit(0xe5c01000);
  }
  if (!nds) {
    const inputLoop = words.length;
    ldr(0, 0x04000130);
    emit(0xe1d010b0);
    ldr(2, 0x0e000001);
    emit(0xe5c21000);
    emit(0xea000000 | ((inputLoop - words.length - 2) & 0xffffff));
  } else emit(0xeafffffe);
  for (const [i, reg, lit] of fix) {
    const target = words.length + lit;
    words[i] = (0xe59f0000 | (reg << 12) | ((target - i - 2) * 4)) >>> 0;
  }
  words.push(...literals);
  const b = Buffer.alloc(words.length * 4);
  words.forEach((w, i) => b.writeUInt32LE(w >>> 0, i * 4));
  return b;
}
const gba = Buffer.alloc(32768);
gba.writeUInt32LE(0xea00002e, 0);
gba.write("UNBOUND TEST", 0xa0);
gba.write("UBTE", 0xac);
gba.write("00", 0xb0);
gba[0xb2] = 0x96;
let sum = 0;
for (let i = 0xa0; i <= 0xbc; i++) sum += gba[i];
gba[0xbd] = (-sum - 0x19) & 255;
program(0x080000c0).copy(gba, 0xc0);
gba.write("SRAM_V113", 0x1000);
await writeFile(".artifacts/roms/unbound-gba.gba", gba);
const nds = Buffer.alloc(0x10000);
nds.write("UNBOUND TEST");
nds.write("UBTE", 12);
nds.write("00", 16);
nds.writeUInt32LE(0x200, 0x20);
nds.writeUInt32LE(0x02000000, 0x24);
nds.writeUInt32LE(0x02000000, 0x28);
const code = program(0x02000000, true);
nds.writeUInt32LE(code.length, 0x2c);
code.copy(nds, 0x200);
nds.writeUInt32LE(0x1000, 0x30);
nds.writeUInt32LE(0x03800000, 0x34);
nds.writeUInt32LE(0x03800000, 0x38);
nds.writeUInt32LE(4, 0x3c);
nds.writeUInt32LE(0xeafffffe, 0x1000);
nds.writeUInt32LE(nds.length, 0x80);
nds.writeUInt32LE(0x200, 0x84);
await writeFile(".artifacts/roms/unbound-nds.nds", nds);
console.log("Generated original GBA and NDS framebuffer probes");

await import("./console-probes.mjs");
