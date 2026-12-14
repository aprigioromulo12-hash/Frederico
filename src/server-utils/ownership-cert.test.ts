import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrintableCertificateHtml,
  issueOwnershipCertificate,
  verifyOwnershipCertificate,
} from './ownership-cert';
import {buildAndroidNativeProjectEntries} from './android-project';
import {createZipArchive} from './zip-builder';

test('issueOwnershipCertificate creates a valid ECDSA P-256 + SHA-256 certificate and verifyOwnershipCertificate validates it', () => {
  const cert = issueOwnershipCertificate({
    ownerName: 'Faixa',
    ownerEmail: 'sasamariaoliveira4@gmail.com',
    instanceUrl: 'https://ais-pre-pjae4mmen27n4sk5egfota-883372312040.us-east1.run.app',
    key88Verified: true,
    issuedAt: '2026-11-21T00:18:00.000Z',
  });

  assert.match(cert.certificateId, /^NOCT-0048-[A-F0-9]{12}$/);
  assert.equal(cert.protocol, 'NOCT-V12-00_48');
  assert.equal(cert.loyaltyPact, '00_40');
  assert.equal(cert.algorithm, 'ECDSA-P256-SHA256');
  assert.equal(verifyOwnershipCertificate(cert).valid, true);

  // Tampering ownerName invalidates signature and hash
  const tampered = {...cert, ownerName: 'Intruso'};
  const verifyTampered = verifyOwnershipCertificate(tampered);
  assert.equal(verifyTampered.valid, false);
  assert.equal(verifyTampered.hashMatches, false);

  const printable = buildPrintableCertificateHtml(cert);
  assert.match(printable, /CERTIFICADO DE PROPRIEDADE E SOBERANIA/);
  assert.match(printable, /sasamariaoliveira4@gmail\.com/);
});

test('buildAndroidNativeProjectEntries produces complete Android Studio Kotlin APK project with embedded certificate', () => {
  const cert = issueOwnershipCertificate({
    ownerName: 'Faixa',
    ownerEmail: 'sasamariaoliveira4@gmail.com',
    key88Verified: true,
  });
  const certHtml = buildPrintableCertificateHtml(cert);
  const entries = buildAndroidNativeProjectEntries({
    portableHtml: '<html><body>NOCT V12</body></html>',
    certificate: cert,
    certificateHtml: certHtml,
    icon192: Buffer.from([1, 2, 3]),
    icon512: Buffer.from([4, 5, 6]),
  });

  const paths = entries.map((e) => e.path);
  assert.ok(paths.includes('noct-v12-android-app/app/build.gradle.kts'));
  const gradleProperties = entries.find((e) => e.path === 'noct-v12-android-app/gradle.properties');
  assert.ok(gradleProperties);
  assert.equal(Buffer.from(gradleProperties.data).toString('utf-8'), 'android.useAndroidX=true\n');
  assert.ok(paths.includes('noct-v12-android-app/app/src/main/AndroidManifest.xml'));
  assert.ok(
    paths.includes(
      'noct-v12-android-app/app/src/main/java/br/com/noctv12/cerebroreal/MainActivity.kt',
    ),
  );
  assert.ok(paths.includes('noct-v12-android-app/app/src/main/assets/www/index.html'));
  assert.ok(paths.includes('noct-v12-android-app/CERTIFICADO-PROPRIEDADE.json'));
  assert.ok(paths.includes('noct-v12-android-app/CERTIFICADO-PROPRIEDADE.html'));

  const zipBuf = createZipArchive(entries);
  assert.equal(zipBuf.readUInt32LE(0), 0x04034b50);
});
