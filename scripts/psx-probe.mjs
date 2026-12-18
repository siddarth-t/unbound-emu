// Original MIPS program. Initialize the GPU and fill a 320x240 display.
export function psxProgram(secondPort = false) {
  const program = Buffer.alloc(4096);
  program.write("PS-X EXE");
  for (const [offset, value] of [
    [0x10, 0x80010000],
    [0x18, 0x80010000],
    [0x1c, 2048],
    [0x30, 0x801fff00],
  ])
    program.writeUInt32LE(value, offset);
  const code = [0x3c081f80]; // t0 = hardware registers
  function gpu(word, port = 0x1810) {
    code.push(
      0x3c090000 | (word >>> 16),
      0x35290000 | (word & 65535),
      0xad090000 | port,
    );
  }
  for (const cmd of [
    0, 0x03000000, 0x05000000, 0x06c60260, 0x07042018, 0x08000001,
  ])
    gpu(cmd, 0x1814);
  gpu(0xe3000000);
  gpu(0xe403bd3f);
  gpu(0xe5000000);
  // BIOS B0 PAD_init and PAD_dr. Red at rest, green on Cross.
  code.push(0x3c042000, 0x3c058002, 0x0c00002c, 0x24090015);
  const loop = code.length;
  code.push(
    0x0c00002c,
    0x24090016,
    0x3c081f80,
    secondPort ? 0x00021402 : 0, // Move port 2's high halfword into the low half.
    0x304a0040,
    0x3c090200,
    0x352900e0,
  );
  // On a pressed button, replace red with green.
  code.push(0x15400003, 0, 0x3c090200, 0x3529e000, 0xad091810);
  gpu(0);
  gpu(0x00f00140);
  code.push(0x3c0a0002, 0x254affff, 0x1540fffe, 0);
  code.push(0x08004000 + loop, 0);
  code.forEach((value, i) => program.writeUInt32LE(value >>> 0, 2048 + 4 * i));
  return program;
}
// Minimal ISO 9660 test disc with SYSTEM.CNF and our own boot executable.
export function psxDisc(raw = false) {
  const iso = Buffer.alloc(2048 * 300);
  const sector = (n) => iso.subarray(2048 * n, 2048 * (n + 1));
  const both = (buf, off, val) => {
    buf.writeUInt32LE(val, off);
    buf.writeUInt32BE(val, off + 4);
  };
  const short = (buf, off, val) => {
    buf.writeUInt16LE(val, off);
    buf.writeUInt16BE(val, off + 2);
  };
  function entry(name, block, len, folder = false) {
    const item = Buffer.alloc((34 + name.length) & ~1);
    item[0] = item.length;
    both(item, 2, block);
    both(item, 10, len);
    item[25] = folder ? 2 : 0;
    short(item, 28, 1);
    item[32] = name.length;
    item.write(name, 33);
    return item;
  }
  const p = sector(16);
  p[0] = 1;
  p.write("CD001", 1);
  p[6] = 1;
  p.write("PLAYSTATION".padEnd(32), 8);
  p.write("UNBOUND".padEnd(32), 40);
  both(p, 80, 300);
  short(p, 120, 1);
  short(p, 124, 1);
  short(p, 128, 2048);
  const start = entry("\0", 20, 2048, true);
  p.set(start, 156);
  sector(17)[0] = 255;
  sector(17).write("CD001", 1);
  sector(17)[6] = 1;
  const cfg =
    "BOOT = cdrom:\\TEST_000.00;1\r\nTCB = 4\r\nEVENT = 10\r\nSTACK = 801fff00\r\n";
  sector(20).set(
    Buffer.concat([
      start,
      entry("\x01", 20, 2048, true),
      entry("SYSTEM.CNF;1", 21, cfg.length),
      entry("TEST_000.00;1", 22, 4096),
    ]),
  );
  sector(21).write(cfg);
  iso.set(psxProgram(), 22 * 2048);
  if (!raw) return iso;
  const bin = Buffer.alloc(2352 * 300);
  const bcd = (n) => Math.floor(n / 10) * 16 + (n % 10);
  for (let i = 0; i < 300; i++) {
    const off = i * 2352;
    bin.fill(255, off + 1, off + 11);
    bin.set(
      [
        0,
        bcd(Math.floor((i + 150) / 75)),
        bcd(i % 75),
        2,
        0,
        0,
        8,
        0,
        0,
        0,
        8,
        0,
      ],
      off + 12,
    );
    bin.set(sector(i), off + 24);
  }
  return bin;
}

// Uncompressed CHD v5 with one raw CD track and empty subchannels.
export function psxChd() {
  const bin = psxDisc(true),
    unit = 2448,
    hunk = 8 * unit,
    frames = bin.length / 2352;
  const count = Math.ceil(frames / 8),
    meta = 124 + 4 * count;
  const chd = Buffer.alloc((count + 1) * hunk);
  chd.write("MComprHD");
  chd.writeUInt32BE(124, 8);
  chd.writeUInt32BE(5, 12);
  chd.writeBigUInt64BE(BigInt(frames * unit), 32);
  chd.writeBigUInt64BE(124n, 40);
  chd.writeBigUInt64BE(BigInt(meta), 48);
  chd.writeUInt32BE(hunk, 56);
  chd.writeUInt32BE(unit, 60);
  for (let i = 0; i < count; i++) chd.writeUInt32BE(i + 1, 124 + 4 * i);
  chd.write("CHT2", meta);
  const text =
    "TRACK:1 TYPE:MODE2_RAW SUBTYPE:NONE FRAMES:" +
    frames +
    " PREGAP:0 PGTYPE:MODE1 PGSUB:NONE POSTGAP:0\0";
  chd.writeUInt32BE(text.length, meta + 4);
  chd.write(text, meta + 16);
  for (let i = 0; i < frames; i++)
    chd.set(bin.subarray(i * 2352, (i + 1) * 2352), hunk + i * unit);
  return chd;
}
