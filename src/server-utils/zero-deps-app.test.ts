import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {
  buildPrintableCertificateHtml,
  issueOwnershipCertificate,
} from './ownership-cert';
import {
  buildZeroDepsServerEntries,
  buildZeroDepsStandaloneHtml,
} from './zero-deps-app';
import {createZipArchive} from './zip-builder';

test('buildZeroDepsStandaloneHtml has zero external CDN dependencies, zero key inputs, and verifiable ECDSA signature via WebCrypto', async () => {
  const cert = issueOwnershipCertificate({
    ownerName: 'Faixa',
    ownerEmail: 'sasamariaoliveira4@gmail.com',
    instanceUrl: 'https://example.run.app',
    key88Verified: true,
  });

  const html = buildZeroDepsStandaloneHtml({
    appName: 'Ødominio',
    serverOrigin: 'https://example.run.app',
    ownerName: 'Faixa',
    ownerEmail: 'sasamariaoliveira4@gmail.com',
    certificate: cert,
  });

  // Zero external scripts, stylesheets, or font CDNs
  assert.equal(/<script\s+src=/i.test(html), false);
  assert.equal(/<link[^>]+href="https?:/i.test(html), false);
  assert.equal(/fonts\.googleapis\.com|unpkg\.com|cdn\.jsdelivr/i.test(html), false);
  // Zero password / API key inputs
  assert.equal(/type="password"|GEMINI_API_KEY|FAL_KEY/i.test(html), false);
  // Embedded interactive terminal + certificate + WebCrypto verification
  assert.match(html, /Ødominio-SH/);
  assert.match(html, /crypto\.subtle\.verify/);
  assert.match(html, new RegExp(cert.certificateId));

  // Verify the embedded certificate using Node WebCrypto subtle.verify (simulating browser P1363)
  const der = Buffer.from(cert.signatureBase64, 'base64');
  let offset = 2;
  if (der[1] & 0x80) offset = 2 + (der[1] & 0x7f);
  const rLen = der[offset + 1];
  const rBytes = der.subarray(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  const sLen = der[offset + 1];
  const sBytes = der.subarray(offset + 2, offset + 2 + sLen);
  const rawSig = new Uint8Array(64);
  const rTrim = rBytes.length > 32 ? rBytes.subarray(rBytes.length - 32) : rBytes;
  const sTrim = sBytes.length > 32 ? sBytes.subarray(sBytes.length - 32) : sBytes;
  rawSig.set(rTrim, 32 - rTrim.length);
  rawSig.set(sTrim, 64 - sTrim.length);

  const pemB64 = cert.publicKeyPem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const spki = Buffer.from(pemB64, 'base64');
  const subtleKey = await webcrypto.subtle.importKey(
    'spki',
    spki,
    {name: 'ECDSA', namedCurve: 'P-256'},
    false,
    ['verify'],
  );
  const valid = await webcrypto.subtle.verify(
    {name: 'ECDSA', hash: 'SHA-256'},
    subtleKey,
    rawSig,
    Buffer.from(cert.canonicalPayload, 'utf-8'),
  );
  assert.equal(valid, true);
});

test('buildZeroDepsServerEntries produces valid ZIP with zero npm dependencies', () => {
  const cert = issueOwnershipCertificate({
    ownerName: 'Faixa',
    ownerEmail: 'sasamariaoliveira4@gmail.com',
    instanceUrl: 'https://example.run.app',
    key88Verified: true,
  });
  const html = buildZeroDepsStandaloneHtml({
    certificate: cert,
    serverOrigin: 'https://example.run.app',
  });
  const entries = buildZeroDepsServerEntries({
    standaloneHtml: html,
    certificate: cert,
    certificateHtml: buildPrintableCertificateHtml(cert),
    manifestJson: '{"name":"Ødominio"}',
    serviceWorkerJs: '// sw',
    icons: [{name: 'icon.svg', data: Buffer.from('<svg></svg>')}],
  });

  const paths = entries.map((e) => e.path);
  assert.ok(paths.includes('odominio-zero-deps/package.json'));
  assert.ok(paths.includes('odominio-zero-deps/server.mjs'));
  assert.ok(paths.includes('odominio-zero-deps/public/index.html'));
  assert.ok(paths.includes('odominio-zero-deps/CERTIFICADO-PROPRIEDADE.json'));

  const pkgEntry = entries.find((e) => e.path === 'odominio-zero-deps/package.json');
  assert.ok(pkgEntry);
  const pkg = JSON.parse(Buffer.from(pkgEntry.data).toString('utf-8')) as {
    dependencies: Record<string, string>;
  };
  assert.deepEqual(pkg.dependencies, {});

  const archive = createZipArchive(entries);
  assert.equal(archive.readUInt32LE(0), 0x04034b50);
});
