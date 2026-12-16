import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inflateRawSync} from 'node:zlib';
import {
  collectProjectBundleEntries,
  crc32,
  createZipArchive,
  isExcludedBundlePath,
} from './zip-builder';
import {buildPortableHtmlApp} from './portable-app';

test('crc32 and createZipArchive produce a valid PKZIP stream with readable deflated content', () => {
  const hello = Buffer.from('Ødominio - 00_48 Cérebro Real!'.repeat(12), 'utf-8');
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);

  const archive = createZipArchive([
    {path: 'odominio/README.txt', data: hello, compress: true},
    {path: 'odominio/tiny.txt', data: Buffer.from('ok'), compress: false},
  ]);

  // Verify Local File Header signature PK\x03\x04 and End of Central Directory signature PK\x05\x06
  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  const eocdOffset = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocdOffset > 0);
  assert.equal(archive.readUInt16LE(eocdOffset + 8), 2);
  assert.equal(archive.readUInt16LE(eocdOffset + 10), 2);

  // Extract first entry payload and confirm round-trip decompression
  const method = archive.readUInt16LE(8);
  const compSize = archive.readUInt32LE(18);
  const nameLen = archive.readUInt16LE(26);
  const extraLen = archive.readUInt16LE(28);
  const dataStart = 30 + nameLen + extraLen;
  const payload = archive.subarray(dataStart, dataStart + compSize);
  const restored = method === 8 ? inflateRawSync(payload) : payload;
  assert.equal(restored.toString('utf-8'), hello.toString('utf-8'));
});

test('isExcludedBundlePath blocks secrets and build directories', () => {
  assert.equal(isExcludedBundlePath('.env'), true);
  assert.equal(isExcludedBundlePath('.env.local'), true);
  assert.equal(isExcludedBundlePath('.env.example'), false);
  assert.equal(isExcludedBundlePath('node_modules/express/index.js'), true);
  assert.equal(isExcludedBundlePath('.git/config'), true);
  assert.equal(isExcludedBundlePath('dist/app/server/server.mjs'), true);
  assert.equal(isExcludedBundlePath('public/manifest.json'), false);
  assert.equal(isExcludedBundlePath('src/server.ts'), false);
});

test('collectProjectBundleEntries includes manifest/src and skips .env', () => {
  const dir = mkdtempSync(join(tmpdir(), 'odominio-zip-'));
  try {
    writeFileSync(join(dir, 'package.json'), '{"name":"odominio"}');
    writeFileSync(join(dir, '.env'), 'SECRET=123');
    writeFileSync(join(dir, '.env.example'), 'GEMINI_API_KEY=');
    const entries = collectProjectBundleEntries(dir);
    const paths = entries.map((e) => e.path);
    assert.ok(paths.includes('odominio/package.json'));
    assert.ok(paths.includes('odominio/.env.example'));
    assert.equal(paths.some((p) => p.endsWith('/.env')), false);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

test('buildPortableHtmlApp generates standalone offline HTML without API key fields', () => {
  const html = buildPortableHtmlApp('https://example.run.app');
  assert.match(html, /Ødominio — App Mobile \+ Terminal \+ Certificado 00_48/);
  assert.match(html, /Ødominio-SH/);
  assert.match(html, /!ajuda/);
  assert.match(html, /https:\/\/example\.run\.app/);
  assert.equal(/GEMINI_KEY|FAL_KEY|type="password"/i.test(html), false);
});
