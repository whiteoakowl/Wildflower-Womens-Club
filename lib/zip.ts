/** A plain ZIP file, built in the browser. Nothing is squeezed, because PDFs and pictures already are. */
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files: { name: string; data: Uint8Array }[], when = new Date()): Blob {
  const parts: BlobPart[] = [], index: Uint8Array[] = []; let at = 0; const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), day = (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const head = (n: number, f: (v: DataView) => void, name: Uint8Array) => { const b = new Uint8Array(n + name.length); f(new DataView(b.buffer)); b.set(name, n); return b; };
  for (const { name, data } of files) {
    const path = new TextEncoder().encode(name), crc = crc32(data), shared = (v: DataView, o: number) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, day, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, path.length, true); };
    const local = head(30, (v) => { v.setUint32(0, 0x04034b50, true); shared(v, 4); }, path), start = at; parts.push(local as BlobPart, data as BlobPart); at += local.length + data.length;
    index.push(head(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); shared(v, 6); v.setUint32(42, start, true); }, path));
  }
  const size = index.reduce((n, b) => n + b.length, 0), end = head(22, (v) => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); }, new Uint8Array());
  return new Blob([...parts, ...index, end] as BlobPart[], { type: 'application/zip' });
}
