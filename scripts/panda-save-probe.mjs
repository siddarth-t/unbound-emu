// Original ARM homebrew for the pinned Panda3DS FS service. Open /p,
// format a new SaveData archive if necessary and increment a boot counter.
export function pandaSaveProbe() {
  const code = [],
    literals = [];
  const emit = (...words) => code.push(...words);
  const literal = (reg, value) => {
    literals.push([code.length, reg, value]);
    emit(0);
  };
  const request = (handle, words) => {
    words.forEach((word, i) => {
      if (typeof word === "number") literal(1, word);
      else emit(word === "path" ? 0xe1a01005 : 0xe1a01006);
      emit(0xe5841000 + i * 4); // str r1, [r4, #offset]
    });
    if (handle === "fs") literal(0, 0xffff8015);
    else emit(0xe1a00008);
    emit(0xef000032); // SendSyncRequest
  };
  const open = () =>
    request("fs", [0x08030204, 0, 4, 1, 1, 4, 6, 7, 0, 0, "path", 0, "path"]);
  // IPC buffer at TLS+0x80, UTF-16 filename and four-byte counter.
  emit(0xee1d4f70, 0xe2844080, 0xe2845050, 0xe2846060);
  literal(1, 0x0070002f);
  emit(0xe5851000, 0xe3a01000, 0xe5851004, 0xe5861000);
  open();
  emit(0xe5941004, 0xe3510000);
  const existing = code.length;
  emit(0);
  request("fs", [0x080f0180, 512, 4, 8, 4, 8, 0]);
  open();
  emit(0xe594800c);
  const fresh = code.length;
  emit(0);
  code[existing] = 0x0a000000 + (code.length - existing - 2);
  emit(0xe594800c);
  request("file", [0x080200c2, 0, 0, 4, 0, "data"]);
  code[fresh] = 0xea000000 + (code.length - fresh - 2);
  emit(0xe5961000, 0xe2811001, 0xe5861000);
  request("file", [0x08030102, 0, 0, 4, 1, 0, "data"]);
  request("file", [0x08080000]);
  emit(0xeafffffe);
  for (const [at, reg, value] of literals) {
    code[at] = 0xe59f0000 + (reg << 12) + 4 * (code.length - at - 2);
    emit(value);
  }
  const bytes = Buffer.alloc(56 + 4096);
  bytes.write("3DSX");
  bytes.writeUInt16LE(32, 4);
  bytes.writeUInt16LE(8, 6);
  bytes.writeUInt32LE(4096, 16);
  code.forEach((v, i) => bytes.writeUInt32LE(v >>> 0, 56 + 4 * i));
  return bytes;
}
