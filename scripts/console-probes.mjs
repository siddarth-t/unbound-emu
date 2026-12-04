import { mkdir, writeFile } from "node:fs/promises";
await mkdir(".artifacts/roms", { recursive: true });
// Original cartridge probes; no vendor bootcode or game assets.
const md = Buffer.alloc(32768);
md.writeUInt32BE(0x00ffff00, 0);
md.writeUInt32BE(0x200, 4);
md.write("SEGA MEGA DRIVE ", 0x100);
md.write("UNBOUND HARDWARE PROBE", 0x120);
md.write("UNBOUND HARDWARE PROBE", 0x150);
md.write("GM 00000000-00", 0x180);
md.write("J6", 0x190);
md.writeUInt32BE(md.length - 1, 0x1a4);
md.writeUInt32BE(0xff0000, 0x1a8);
md.writeUInt32BE(0xffffff, 0x1ac);
md.write("RA", 0x1b0);
md.writeUInt16BE(0xf820, 0x1b2);
md.writeUInt32BE(0x200001, 0x1b4);
md.writeUInt32BE(0x20ffff, 0x1b8);
md.write("U", 0x1f0);
let pos = 0x200;
const w = (x) => {
    md.writeUInt16BE(x, pos);
    pos += 2;
  },
  l = (x) => {
    md.writeUInt32BE(x >>> 0, pos);
    pos += 4;
  };
const word = (addr, value) => {
    w(0x33fc);
    w(value);
    l(addr);
  },
  long = (addr, value) => {
    w(0x23fc);
    l(value);
    l(addr);
  },
  byte = (addr, value) => {
    w(0x13fc);
    w(value);
    l(addr);
  };
w(0x46fc);
w(0x2700);
long(0xa14000, 0x53454741);
word(0xc00004, 0x8004);
word(0xc00004, 0x8144);
word(0xc00004, 0x8700);
word(0xc00004, 0x8f02);
long(0xc00004, 0xc0000000);
word(0xc00000, 0x00e0);
byte(0xa130f1, 1);
byte(0x200001, 42);
byte(0xa10009, 0x40);
const inputLoop = pos;
byte(0xa10003, 0);
w(0x1039);
l(0xa10003);
w(0x13c0);
l(0x200003);
byte(0xa10003, 0x40);
w(0x1039);
l(0xa10003);
w(0x13c0);
l(0x200005);
w(0x6000);
w((inputLoop - pos) & 65535);
let checksum = 0;
for (let i = 0x200; i < md.length; i += 2)
  checksum = (checksum + md.readUInt16BE(i)) & 65535;
md.writeUInt16BE(checksum, 0x18e);
await writeFile(".artifacts/roms/unbound-genesis.md", md);
const n64 = Buffer.alloc(0x20000);
n64.writeUInt32BE(0x80371240, 0);
n64.writeUInt32BE(0xf, 4);
n64.writeUInt32BE(0x80000400, 8);
n64.write("UNBOUND TEST", 0x20);
n64[0x3e] = 0x45;
function code(start) {
  let pc = start;
  const words = [];
  const emit = (n) => {
    words.push(n >>> 0);
    pc += 4;
  };
  const li = (r, n) => {
    emit(0x3c000000 | (r << 16) | (n >>> 16));
    emit(0x34000000 | (r << 21) | (r << 16) | (n & 65535));
  };
  const sw = (r, b, o = 0) =>
    emit(0xac000000 | (b << 21) | (r << 16) | (o & 65535));
  const sh = (r, b, o = 0) =>
    emit(0xa4000000 | (b << 21) | (r << 16) | (o & 65535));
  const add = (r, b, n) =>
    emit(0x24000000 | (b << 21) | (r << 16) | (n & 65535));
  const bne = (r, s, target) =>
    emit(
      0x14000000 | (r << 21) | (s << 16) | (((target - pc - 4) / 4) & 65535),
    );
  return {
    emit,
    li,
    sw,
    sh,
    add,
    bne,
    get pc() {
      return pc;
    },
    write(offset) {
      words.forEach((v, i) => n64.writeUInt32BE(v, offset + i * 4));
    },
  };
}
// Emulators enter IPL3 at SP memory. Copy the original payload to RDRAM.
const boot = code(0xa4000040);
boot.li(8, 0xb0001000);
boot.li(9, 0xa0000400);
boot.li(10, 0xb0002000);
let loop = boot.pc;
boot.emit(0x8d0b0000);
boot.sw(11, 9);
boot.add(8, 8, 4);
boot.add(9, 9, 4);
boot.bne(8, 10, loop);
boot.emit(0);
boot.li(8, 0xa0000400);
boot.emit(0x01000008);
boot.emit(0);
boot.write(0x40);
const main = code(0xa0000400);
main.li(8, 0xa0100000);
main.li(9, 320 * 240);
main.li(10, 0x07c1);
loop = main.pc;
main.sh(10, 8);
main.add(8, 8, 2);
main.add(9, 9, -1);
main.bne(9, 0, loop);
main.emit(0);
main.li(8, 0xa4400000);
for (const [o, v] of [
  [0, 0x3202],
  [4, 0x100000],
  [8, 320],
  [12, 2],
  [20, 0x03e52239],
  [24, 525],
  [28, 3093],
  [32, 0x0c150c15],
  [36, 0x006c02ec],
  [40, 0x002501ff],
  [44, 0x000e0204],
  [48, 0x200],
  [52, 0x400],
]) {
  main.li(9, v);
  main.sw(9, 8, o);
}
// Read controller 1 through SI/PIF, displaying A and stick input as colors.
const poll = main.pc;
main.li(8, 0xa0200000);
for (let i = 0; i < 64; i += 4) main.sw(0, 8, i);
main.li(9, 0xff010401);
main.sw(9, 8, 0);
main.li(9, 0xfe000000);
main.sw(9, 8, 8);
main.li(9, 1);
main.sw(9, 8, 60);
main.li(10, 0xa4800000);
main.li(11, 0x200000);
main.sw(11, 10, 0);
main.li(11, 0x1fc007c0);
main.sw(11, 10, 16);
let busy = main.pc;
main.emit(0x8d4c0018);
main.emit(0x318c0003);
main.bne(12, 0, busy);
main.emit(0);
main.sw(0, 10, 24);
main.li(11, 0x200000);
main.sw(11, 10, 0);
main.li(11, 0x1fc007c0);
main.sw(11, 10, 4);
busy = main.pc;
main.emit(0x8d4c0018);
main.emit(0x318c0003);
main.bne(12, 0, busy);
main.emit(0);
main.sw(0, 10, 24);
main.emit(0x91090004);
main.emit(0x31290080);
main.li(10, 0x07c1);
main.emit(0x11200003);
main.emit(0);
main.li(10, 0xf801);
main.emit(0x91090007);
main.emit(0x11200003);
main.emit(0);
main.li(10, 0x003f);
main.li(8, 0xa0100000);
main.li(9, 320 * 240);
const paint = main.pc;
main.sh(10, 8);
main.add(8, 8, 2);
main.add(9, 9, -1);
main.bne(9, 0, paint);
main.emit(0);
main.bne(8, 0, poll);
main.emit(0);
main.write(0x1000);
await writeFile(".artifacts/roms/unbound-n64.z64", n64);
console.log("Generated original Genesis and N64 framebuffer probes");
