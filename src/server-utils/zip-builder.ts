import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {deflateRawSync} from 'node:zlib';

export interface ZipInputEntry {
  path: string;
  data: Uint8Array;
  compress?: boolean;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): {dosTime: number; dosDate: number} {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return {dosTime, dosDate};
}

export function createZipArchive(
  entries: ZipInputEntry[],
  now = new Date(),
): Buffer {
  const {dosTime, dosDate} = toDosTimeDate(now);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const normalizedPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(normalizedPath, 'utf-8');
    const rawBuf = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data);
    const checksum = crc32(rawBuf);

    const shouldCompress = entry.compress !== false && rawBuf.length > 64;
    let payloadBuf = rawBuf;
    let method = 0; // store

    if (shouldCompress) {
      const deflated = deflateRawSync(rawBuf, {level: 6});
      if (deflated.length < rawBuf.length) {
        payloadBuf = deflated;
        method = 8; // deflate
      }
    }

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payloadBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, payloadBuf);

    // Central Directory File Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payloadBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payloadBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.angular',
  '.git',
  '.playwright-cli',
  '.aistudio',
  'dist',
  'out-tsc',
  'coverage',
  '.vscode',
]);

export function isExcludedBundlePath(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return true;
  const parts = norm.split('/');
  for (const part of parts) {
    if (EXCLUDED_DIRS.has(part)) return true;
  }
  const baseName = parts[parts.length - 1] ?? '';
  if (
    baseName === '.env' ||
    (baseName.startsWith('.env.') && baseName !== '.env.example') ||
    baseName.endsWith('.log')
  ) {
    return true;
  }
  return false;
}

export function collectProjectBundleEntries(
  projectRoot: string,
  maxBytesPerFile = 5 * 1024 * 1024,
): ZipInputEntry[] {
  const entries: ZipInputEntry[] = [];

  const walk = (dir: string): void => {
    const items = readdirSync(dir);
    for (const item of items) {
      const fullPath = join(dir, item);
      const rel = relative(projectRoot, fullPath).replace(/\\/g, '/');
      if (isExcludedBundlePath(rel)) continue;

      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (stat.isFile() && stat.size <= maxBytesPerFile) {
        const data = readFileSync(fullPath);
        const alreadyCompressed = /\.(png|jpg|jpeg|webp|woff2?|zip|gz)$/i.test(
          item,
        );
        entries.push({
          path: `noct-v12/${rel}`,
          data,
          compress: !alreadyCompressed,
        });
      }
    }
  };

  walk(projectRoot);
  return entries;
}
