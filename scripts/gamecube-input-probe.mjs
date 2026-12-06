import { gamecubeProbe } from "./gamecube-probe.mjs";
// Original PPC probe reads C-stick X from SI and fills the framebuffer.
export function gamecubeInputProbe() {
  const b = gamecubeProbe();
  const code = Array.from({ length: 12 }, (_, i) =>
    b.readUInt32BE(0x100 + i * 4),
  );
  const labels = {},
    fix = [];
  const emit = (...v) => code.push(...v);
  const label = (n) => (labels[n] = code.length);
  const branch = (op, to) => {
    fix.push([code.length, op, to]);
    emit(0);
  };
  emit(0x38800080, 0x90836430, 0x3cc08015, 0x38c6b280);
  label("loop");
  emit(
    0x80a36408,
    ((21 << 26) | (5 << 21) | (5 << 16) | (8 << 11) | (24 << 6) | (31 << 1)) >>>
      0,
    0x2c050080,
  );
  branch(0x41820000, "neutral");
  branch(0x41800000, "left");
  emit(0x3c80525a, 0x608452f0);
  branch(0x48000000, "store");
  label("left");
  emit(0x3c809122, 0x60849136);
  branch(0x48000000, "store");
  label("neutral");
  emit(0x3c8029f0, 0x6084296e);
  label("store");
  emit(0x3cc08010, 0x3ce00002, 0x60e75800);
  label("fill");
  emit(0x90860000, 0x38c60004, 0x38e7ffff, 0x2c070000);
  branch(0x40820000, "fill");
  branch(0x48000000, "loop");
  for (const [i, op, to] of fix)
    code[i] =
      (op |
        (((labels[to] - i) * 4) & (op === 0x48000000 ? 0x3fffffc : 0xfffc))) >>>
      0;
  b.writeUInt32BE(code.length * 4, 0x90);
  code.forEach((v, i) => b.writeUInt32BE(v, 0x100 + i * 4));
  return b;
}
