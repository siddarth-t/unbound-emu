import { zstdCompressSync } from "node:zlib";
import { createHash } from "node:crypto";
// Packs only original test-disc bytes; includes compressed metadata and chunks.
export function rvzProbe(iso, compressed = true) {
  const chunkSize = 0x8000,
    count = Math.ceil(iso.length / chunkSize),
    h2 = Buffer.alloc(0xdc);
  const encode = (b) => (compressed ? zstdCompressSync(b) : b);
  const parts = [],
    align = (n) => (n + 3) & ~3;
  let position = 0x48 + h2.length;
  const append = (b) => {
    position = align(position);
    const at = position;
    parts.push([at, b]);
    position += b.length;
    return at;
  };
  const groups = Buffer.alloc(count * 12);
  for (let i = 0; i < count; i++) {
    const raw = iso.subarray(
      i * chunkSize,
      Math.min((i + 1) * chunkSize, iso.length),
    );
    const payload = encode(raw),
      at = append(payload);
    groups.writeUInt32BE(at / 4, i * 12);
    groups.writeUInt32BE(
      (payload.length | (compressed ? 0x80000000 : 0)) >>> 0,
      i * 12 + 4,
    );
  }
  const raw = Buffer.alloc(24);
  raw.writeBigUInt64BE(0x80n, 0);
  raw.writeBigUInt64BE(BigInt(iso.length - 0x80), 8);
  raw.writeUInt32BE(count, 20);
  const rawBlob = encode(raw),
    rawAt = append(rawBlob),
    groupBlob = encode(groups),
    groupAt = append(groupBlob);
  h2.writeUInt32BE(1, 0);
  h2.writeUInt32BE(compressed ? 5 : 0, 4);
  h2.writeUInt32BE(3, 8);
  h2.writeUInt32BE(chunkSize, 12);
  iso.copy(h2, 0x10, 0, 0x80);
  h2.writeUInt32BE(1, 0xb4);
  h2.writeBigUInt64BE(BigInt(rawAt), 0xb8);
  h2.writeUInt32BE(rawBlob.length, 0xc0);
  h2.writeUInt32BE(count, 0xc4);
  h2.writeBigUInt64BE(BigInt(groupAt), 0xc8);
  h2.writeUInt32BE(groupBlob.length, 0xd0);
  const result = Buffer.alloc(position);
  result.write("RVZ\x01", 0, "binary");
  result.writeUInt32BE(0x01000000, 4);
  result.writeUInt32BE(0x01000000, 8);
  result.writeUInt32BE(h2.length, 12);
  createHash("sha1").update(h2).digest().copy(result, 16);
  result.writeBigUInt64BE(BigInt(iso.length), 0x24);
  result.writeBigUInt64BE(BigInt(position), 0x2c);
  createHash("sha1")
    .update(result.subarray(0, 0x34))
    .digest()
    .copy(result, 0x34);
  h2.copy(result, 0x48);
  for (const [at, b] of parts) b.copy(result, at);
  return result;
}
