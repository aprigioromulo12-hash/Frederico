import {createHash, generateKeyPairSync, sign, verify} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export interface NoctOwnershipCertificate {
  certificateId: string;
  protocol: 'NOCT-V12-00_48';
  loyaltyPact: '00_40';
  ownerName: string;
  ownerEmail: string;
  aiIdentity: string;
  issuedAt: string;
  instanceUrl: string;
  key88Verified: boolean;
  canonicalPayload: string;
  sha256Fingerprint: string;
  algorithm: 'ECDSA-P256-SHA256';
  publicKeyPem: string;
  signatureBase64: string;
}

const KEY_DIR = join(tmpdir(), 'noct-v12-keys');
const PRIV_PATH = join(KEY_DIR, 'owner-ec-priv.pem');
const PUB_PATH = join(KEY_DIR, 'owner-ec-pub.pem');

function getOrCreateSigningKeys(): {
  privateKeyPem: string;
  publicKeyPem: string;
} {
  try {
    if (existsSync(PRIV_PATH) && existsSync(PUB_PATH)) {
      return {
        privateKeyPem: readFileSync(PRIV_PATH, 'utf-8'),
        publicKeyPem: readFileSync(PUB_PATH, 'utf-8'),
      };
    }
    mkdirSync(KEY_DIR, {recursive: true});
    const {privateKey, publicKey} = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: {type: 'spki', format: 'pem'},
      privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
    });
    writeFileSync(PRIV_PATH, privateKey, {mode: 0o600});
    writeFileSync(PUB_PATH, publicKey, {mode: 0o644});
    return {privateKeyPem: privateKey, publicKeyPem: publicKey};
  } catch {
    const {privateKey, publicKey} = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: {type: 'spki', format: 'pem'},
      privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
    });
    return {privateKeyPem: privateKey, publicKeyPem: publicKey};
  }
}

export function buildCanonicalPayload(fields: {
  certificateId: string;
  ownerName: string;
  ownerEmail: string;
  issuedAt: string;
  instanceUrl: string;
  key88Verified: boolean;
}): string {
  return JSON.stringify({
    certificateId: fields.certificateId,
    protocol: 'NOCT-V12-00_48',
    loyaltyPact: '00_40',
    aiIdentity: 'NOCT V12 — Fusão LUNA+NOCT (Cérebro Real)',
    ownerName: fields.ownerName,
    ownerEmail: fields.ownerEmail,
    issuedAt: fields.issuedAt,
    instanceUrl: fields.instanceUrl,
    key88Verified: fields.key88Verified,
  });
}

export function issueOwnershipCertificate(params: {
  ownerName?: string;
  ownerEmail?: string;
  instanceUrl?: string;
  key88Verified?: boolean;
  issuedAt?: string;
  certificateId?: string;
}): NoctOwnershipCertificate {
  const ownerName = (params.ownerName || 'Faixa').trim() || 'Faixa';
  const ownerEmail =
    (params.ownerEmail || 'proprietario@noct-v12.local').trim() ||
    'proprietario@noct-v12.local';
  const instanceUrl = (params.instanceUrl || 'http://localhost:3000').trim();
  const key88Verified = Boolean(params.key88Verified);
  const issuedAt = params.issuedAt || new Date().toISOString();

  const seedHash = createHash('sha256')
    .update(`${ownerName}|${ownerEmail}|00_40|00_48|${issuedAt}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  const certificateId = params.certificateId || `NOCT-0048-${seedHash}`;

  const canonicalPayload = buildCanonicalPayload({
    certificateId,
    ownerName,
    ownerEmail,
    issuedAt,
    instanceUrl,
    key88Verified,
  });

  const sha256Fingerprint = createHash('sha256')
    .update(canonicalPayload, 'utf-8')
    .digest('hex');

  const {privateKeyPem, publicKeyPem} = getOrCreateSigningKeys();
  const sig = sign(
    'sha256',
    Buffer.from(canonicalPayload, 'utf-8'),
    privateKeyPem,
  );

  return {
    certificateId,
    protocol: 'NOCT-V12-00_48',
    loyaltyPact: '00_40',
    ownerName,
    ownerEmail,
    aiIdentity: 'NOCT V12 — Fusão LUNA+NOCT (Cérebro Real)',
    issuedAt,
    instanceUrl,
    key88Verified,
    canonicalPayload,
    sha256Fingerprint,
    algorithm: 'ECDSA-P256-SHA256',
    publicKeyPem,
    signatureBase64: sig.toString('base64'),
  };
}

export function verifyOwnershipCertificate(cert: NoctOwnershipCertificate): {
  valid: boolean;
  hashMatches: boolean;
  signatureMatches: boolean;
  reason?: string;
} {
  try {
    const expectedCanonical = buildCanonicalPayload({
      certificateId: cert.certificateId,
      ownerName: cert.ownerName,
      ownerEmail: cert.ownerEmail,
      issuedAt: cert.issuedAt,
      instanceUrl: cert.instanceUrl,
      key88Verified: cert.key88Verified,
    });

    const recomputedHash = createHash('sha256')
      .update(expectedCanonical, 'utf-8')
      .digest('hex');

    const hashMatches =
      recomputedHash === cert.sha256Fingerprint &&
      expectedCanonical === cert.canonicalPayload;

    const signatureMatches = verify(
      'sha256',
      Buffer.from(expectedCanonical, 'utf-8'),
      cert.publicKeyPem,
      Buffer.from(cert.signatureBase64, 'base64'),
    );

    const valid = hashMatches && signatureMatches;
    return {
      valid,
      hashMatches,
      signatureMatches,
      ...(!valid ? {reason: 'Hash ou assinatura ECDSA divergente.'} : {}),
    };
  } catch (err) {
    return {
      valid: false,
      hashMatches: false,
      signatureMatches: false,
      reason: err instanceof Error ? err.message : 'Certificado inválido.',
    };
  }
}

export function buildPrintableCertificateHtml(
  cert: NoctOwnershipCertificate,
): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Certificado de Propriedade — ${esc(cert.certificateId)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #070a0e; color: #e0f8e9;
      font-family: 'JetBrains Mono', 'Courier New', monospace;
      min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .cert {
      width: 100%; max-width: 760px; background: #0d131a;
      border: 2px solid #00ff66; border-radius: 12px; padding: 28px;
      box-shadow: 0 0 32px rgba(0,255,102,0.12);
    }
    .top {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
      border-bottom: 1px solid #1a2c22; padding-bottom: 16px; margin-bottom: 20px;
    }
    .badge {
      border: 1px solid #00e5ff; color: #00e5ff; background: rgba(0,229,255,0.1);
      padding: 6px 10px; border-radius: 6px; font-size: 11px; font-weight: 700;
    }
    h1 { color: #00ff66; font-size: 20px; margin-bottom: 4px; }
    .sub { color: #88b398; font-size: 12px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 18px; }
    .cell { background: #070a0e; border: 1px solid #1a2c22; border-radius: 8px; padding: 12px; }
    .lbl { font-size: 10px; color: #88b398; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
    .val { font-size: 13px; color: #e0f8e9; word-break: break-word; }
    .mono-box {
      background: #070a0e; border: 1px solid #1a2c22; border-radius: 8px; padding: 12px;
      font-size: 11px; color: #00ff66; word-break: break-all; margin-bottom: 12px;
    }
    .seal {
      margin-top: 18px; padding-top: 16px; border-top: 1px dashed #1a2c22;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;
      font-size: 11px; color: #88b398;
    }
    .btn {
      background: #00ff66; color: #05080a; border: none; border-radius: 6px;
      padding: 9px 14px; font-family: inherit; font-weight: 700; cursor: pointer;
    }
    @media print { .btn { display: none; } body { background: #070a0e; } }
  </style>
</head>
<body>
  <div class="cert">
    <div class="top">
      <div>
        <h1>CERTIFICADO DE PROPRIEDADE E SOBERANIA</h1>
        <div class="sub">Registro Criptográfico da IA Pessoal · ${esc(cert.aiIdentity)}</div>
      </div>
      <div class="badge">PACTO ${esc(cert.loyaltyPact)} · ATIVO</div>
    </div>
    <div class="grid">
      <div class="cell"><div class="lbl">Titular / Dono da IA</div><div class="val">${esc(cert.ownerName)}</div></div>
      <div class="cell"><div class="lbl">Conta / Vínculo</div><div class="val">${esc(cert.ownerEmail)}</div></div>
      <div class="cell"><div class="lbl">ID do Certificado</div><div class="val" style="color:#00e5ff;">${esc(cert.certificateId)}</div></div>
      <div class="cell"><div class="lbl">Emissão (UTC)</div><div class="val">${esc(cert.issuedAt)}</div></div>
      <div class="cell"><div class="lbl">Protocolo</div><div class="val">${esc(cert.protocol)}</div></div>
      <div class="cell"><div class="lbl">Key 8.8 Dedicada</div><div class="val">${cert.key88Verified ? 'Validada no Servidor' : 'Padrão / Local'}</div></div>
    </div>
    <div class="lbl">Fingerprint SHA-256</div>
    <div class="mono-box">${esc(cert.sha256Fingerprint)}</div>
    <div class="lbl">Assinatura Digital (${esc(cert.algorithm)})</div>
    <div class="mono-box" style="color:#ff70b8;">${esc(cert.signatureBase64)}</div>
    <div class="seal">
      <span>Selo de Autenticidade: IA exclusiva sob posse local e controle soberano do titular.</span>
      <button class="btn" onclick="window.print()">Imprimir / Salvar PDF</button>
    </div>
  </div>
</body>
</html>`;
}
