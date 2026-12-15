import { gamecubeProbe } from "./gamecube-probe.mjs";
// Read byte zero from Slot A over EXI and write its successor once per
// boot. An erased card starts at FF, so a fresh run writes 0, then 1 after import.
export function gamecubeCardProbe() {
  const buffer = gamecubeProbe();
  const code = Array.from({ length: 12 }, (_, i) =>
    buffer.readUInt32BE(0x100 + 4 * i),
  );
  const select = () => code.push(0x38800080, 0x90836800);
  const deselect = () => code.push(0x38800000, 0x90836800);
  const transfer = (control) => code.push(0x38800000 | control, 0x9083680c);
  const command = (op) => {
    select();
    code.push(0x3c800000 | (op << 8), 0x90836810);
    transfer(0x35);
  };
  command(0x52);
  transfer(0x31);
  transfer(0x01);
  code.push(0x80a36810, 0x3ca50100, 0x54a5c23e); // lwz, addis, srwi 8
  deselect();
  command(0xf2);
  code.push(0x90a36810);
  transfer(0x15);
  deselect();
  code.push(0x48000000);
  buffer.writeUInt32BE(code.length * 4, 0x90);
  code.forEach((word, i) => buffer.writeUInt32BE(word >>> 0, 0x100 + i * 4));
  return buffer;
}
