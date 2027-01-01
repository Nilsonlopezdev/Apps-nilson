const TEXT_LIMIT = 20 * 1024 * 1024;

const bytesOf = async (file, start, end) => new DataView(await file.slice(start, end).arrayBuffer());

async function inflate(blob) {
  const reader = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(chunks);
    size += value.length;
    if (size > TEXT_LIMIT) {
      await reader.cancel();
      throw new Error('El chat del ZIP es demasiado grande.');
    }
    chunks.push(value);
  }
}

export async function chatFromZip(file) {
  const bad = new Error('No pude leer ese ZIP.');
  const tailStart = Math.max(0, file.size - 65557);
  const tail = await bytesOf(file, tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw bad;
  const dirSize = tail.getUint32(end + 12, true);
  const dirStart = tail.getUint32(end + 16, true);
  if (dirSize > 4 * 1024 * 1024 || dirStart + dirSize > file.size) throw bad;
  const dir = await bytesOf(file, dirStart, dirStart + dirSize);
  const entries = [];
  for (let at = 0; at + 46 <= dir.byteLength && dir.getUint32(at, true) === 0x02014b50;) {
    const nameLength = dir.getUint16(at + 28, true);
    if (at + 46 + nameLength > dir.byteLength) throw bad;
    entries.push({
      name: new TextDecoder().decode(new Uint8Array(dir.buffer, at + 46, nameLength)),
      encrypted: dir.getUint16(at + 8, true) & 1,
      method: dir.getUint16(at + 10, true),
      packed: dir.getUint32(at + 20, true),
      size: dir.getUint32(at + 24, true),
      offset: dir.getUint32(at + 42, true)
    });
    at += 46 + nameLength + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
  }
  const texts = entries.filter(e => /\.txt$/i.test(e.name) && !e.name.startsWith('__MACOSX'));
  const entry = texts.find(e => /chat/i.test(e.name)) || texts.sort((a, b) => b.size - a.size)[0];
  if (!entry) throw new Error('El ZIP no tiene un chat en TXT.');
  if (entry.encrypted || ![0, 8].includes(entry.method) || entry.packed > TEXT_LIMIT || entry.size > TEXT_LIMIT) throw bad;
  const local = await bytesOf(file, entry.offset, entry.offset + 30);
  if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50) throw bad;
  const start = entry.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  const data = file.slice(start, start + entry.packed);
  return (entry.method ? await inflate(data) : data).text();
}
