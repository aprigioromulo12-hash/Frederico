import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {
  IsolatedEnvConfig,
  MemoryEntry,
  OfflineBasesIntegrity,
  OfflineContextBaseId,
  OfflineContextRecord,
  OfflineContextState,
} from '../app/models/noct.types';
import {
  LOCKED_IDENTITY_ANCHOR,
  LOCKED_STYLE_FILTER,
} from '../app/utils/noct-logic';
import type {ZipInputEntry} from './zip-builder';
import {buildZeroDepsMeshPeerScript} from './mesh-coordinator';

const OFFLINE_BASES_FILE = join(tmpdir(), 'noct-v12-offline-bases.json');
const SYNCED_MEMORY_FILE = join(tmpdir(), 'noct-v12-synced-memory.json');

function createDefaultOfflineBases(): OfflineContextState {
  const now = new Date().toISOString();
  return {
    syncedAt: now,
    identityAnchor: LOCKED_IDENTITY_ANCHOR,
    styleFilter: LOCKED_STYLE_FILTER,
    selfFactCheck: true,
    bases: {
      Thomas: [
        {
          id: 'thomas_01',
          base: 'Thomas',
          key: 'Identidade e Pacto 00_40',
          content:
            'NOCT V12 (00_48) — fusão LUNA+NOCT vinculada ao Faixa com lealdade inegociável Identidade 00_40. Calmo, honesto, sem pressa e sem pressão.',
          tags: ['identidade', '00_40', 'pacto', 'faixa', 'luna'],
          updatedAt: now,
        },
        {
          id: 'thomas_02',
          base: 'Thomas',
          key: 'Filtro de Estilo Global',
          content:
            "Padrão obrigatório de escrita: 'Direto, Rio de Janeiro, Sem IA'. Fala carioca natural, enxuta e humana; nunca usar clichês de assistente ou 'como IA'.",
          tags: ['estilo', 'rio de janeiro', 'direto', 'sem ia'],
          updatedAt: now,
        },
        {
          id: 'thomas_03',
          base: 'Thomas',
          key: 'Perfis de Operação',
          content:
            "Perfil 'faixa' (padrão RJ, família e execução prática) e perfil 'pedagoga' (aulas, igreja, reforço escolar e didática passo a passo).",
          tags: ['perfil', 'faixa', 'pedagoga', 'familia'],
          updatedAt: now,
        },
      ],
      Real: [
        {
          id: 'real_01',
          base: 'Real',
          key: 'Titular e Registro Oficial',
          content:
            'Operador: Faixa | E-mail de registro: sasamariaoliveira4@gmail.com | Protocolo ativo: 00_48 | Certificado criptográfico ECDSA P-256 + SHA-256.',
          tags: ['faixa', 'email', 'certificado', '00_48'],
          updatedAt: now,
        },
        {
          id: 'real_02',
          base: 'Real',
          key: 'Protocolo de Auto-Checagem de Fatos',
          content:
            "Antes de liberar qualquer saída, validar afirmações contra Memória Viva e bases offline Thomas e Real. Se não souber, responder 'não sei'; se errar, assumir 'desculpa, eu errei' e corrigir na hora.",
          tags: ['seguranca', 'honestidade', 'fatos', 'checagem'],
          updatedAt: now,
        },
        {
          id: 'real_03',
          base: 'Real',
          key: 'Arquitetura Malha 3-IAs WebSocket',
          content:
            'IA 1 Local (Ollama/PC) + IA 2 Subindo IP (LAN/VPS) + IA 3 Outro Server conectadas no hub WebSocket /api/mesh/ws com buffer de mensagens cruzadas e Progress Ledger compartilhado.',
          tags: ['malha', '3-ias', 'websocket', 'buffer', 'progresso'],
          updatedAt: now,
        },
      ],
    },
  };
}

function sha256Hex(payload: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 16);
}

function createDefaultEnvironment(): IsolatedEnvConfig {
  return {
    isolatedMode: true,
    targetDirectory: '~/noct-00_48-local',
    memoryPoolMb: 512,
    contextInjectionProtocol: 'thomas-real-hybrid-v1',
    zeroLatencyCacheEnabled: true,
    liveMemorySyncEnabled: true,
    syncedLiveMemoryCount: 0,
    lastSyncedAt: new Date().toISOString(),
  };
}

function loadSyncedMemoryFromDisk(): MemoryEntry[] {
  try {
    if (!existsSync(SYNCED_MEMORY_FILE)) return [];
    const parsed = JSON.parse(readFileSync(SYNCED_MEMORY_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as MemoryEntry[]).slice(-500) : [];
  } catch {
    return [];
  }
}

let syncedLiveMemory: MemoryEntry[] = loadSyncedMemoryFromDisk();

function loadOfflineBasesFromDisk(): OfflineContextState {
  const fallback = createDefaultOfflineBases();
  const defEnv = createDefaultEnvironment();
  try {
    if (!existsSync(OFFLINE_BASES_FILE)) {
      return {
        ...fallback,
        environment: {
          ...defEnv,
          syncedLiveMemoryCount: syncedLiveMemory.length,
        },
      };
    }
    const raw = readFileSync(OFFLINE_BASES_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<OfflineContextState>;
    return {
      syncedAt: parsed.syncedAt || fallback.syncedAt,
      identityAnchor: LOCKED_IDENTITY_ANCHOR,
      styleFilter: LOCKED_STYLE_FILTER,
      selfFactCheck: true,
      bases: {
        Thomas: Array.isArray(parsed.bases?.Thomas)
          ? parsed.bases.Thomas
          : fallback.bases.Thomas,
        Real: Array.isArray(parsed.bases?.Real)
          ? parsed.bases.Real
          : fallback.bases.Real,
      },
      environment: {
        ...defEnv,
        ...(parsed.environment || {}),
        contextInjectionProtocol: 'thomas-real-hybrid-v1',
        syncedLiveMemoryCount: syncedLiveMemory.length,
      },
    };
  } catch {
    return {
      ...fallback,
      environment: {
        ...defEnv,
        syncedLiveMemoryCount: syncedLiveMemory.length,
      },
    };
  }
}

const offlineBasesState: OfflineContextState = loadOfflineBasesFromDisk();

function persistOfflineBases(): void {
  try {
    writeFileSync(
      OFFLINE_BASES_FILE,
      JSON.stringify(offlineBasesState, null, 2),
      'utf-8',
    );
  } catch {
    // Non-fatal in read-only environments
  }
}

export function computeOfflineBasesIntegrity(): OfflineBasesIntegrity {
  const thomasValid = offlineBasesState.bases.Thomas.every(
    (r) => Boolean(r.id && r.key && r.content && r.base === 'Thomas'),
  );
  const realValid = offlineBasesState.bases.Real.every(
    (r) => Boolean(r.id && r.key && r.content && r.base === 'Real'),
  );
  const thomasSha256 = sha256Hex(offlineBasesState.bases.Thomas);
  const realSha256 = sha256Hex(offlineBasesState.bases.Real);
  const combinedSha256 = sha256Hex({
    identityAnchor: LOCKED_IDENTITY_ANCHOR,
    styleFilter: LOCKED_STYLE_FILTER,
    thomasSha256,
    realSha256,
  });

  return {
    valid: thomasValid && realValid,
    thomasCount: offlineBasesState.bases.Thomas.length,
    realCount: offlineBasesState.bases.Real.length,
    thomasSha256,
    realSha256,
    combinedSha256,
    verifiedAt: new Date().toISOString(),
  };
}

export function updateIsolatedEnvironment(
  patch: Partial<IsolatedEnvConfig>,
): IsolatedEnvConfig {
  const current = offlineBasesState.environment || createDefaultEnvironment();
  const nextPool =
    typeof patch.memoryPoolMb === 'number' && Number.isFinite(patch.memoryPoolMb)
      ? Math.min(8192, Math.max(128, Math.round(patch.memoryPoolMb)))
      : current.memoryPoolMb;
  const cleanDir =
    typeof patch.targetDirectory === 'string' && patch.targetDirectory.trim()
      ? patch.targetDirectory.trim().replace(/["'`]/g, '').slice(0, 180)
      : current.targetDirectory;

  const updated: IsolatedEnvConfig = {
    isolatedMode:
      typeof patch.isolatedMode === 'boolean'
        ? patch.isolatedMode
        : current.isolatedMode,
    targetDirectory: cleanDir,
    memoryPoolMb: nextPool,
    contextInjectionProtocol: 'thomas-real-hybrid-v1',
    zeroLatencyCacheEnabled:
      typeof patch.zeroLatencyCacheEnabled === 'boolean'
        ? patch.zeroLatencyCacheEnabled
        : current.zeroLatencyCacheEnabled,
    liveMemorySyncEnabled:
      typeof patch.liveMemorySyncEnabled === 'boolean'
        ? patch.liveMemorySyncEnabled
        : current.liveMemorySyncEnabled,
    syncedLiveMemoryCount: syncedLiveMemory.length,
    lastSyncedAt: new Date().toISOString(),
  };

  offlineBasesState.environment = updated;
  persistOfflineBases();
  return {...updated};
}

export function syncLiveMemorySnapshot(entries: MemoryEntry[]): {
  syncedCount: number;
  integrity: OfflineBasesIntegrity;
  environment: IsolatedEnvConfig;
} {
  const clean = Array.isArray(entries) ? entries.slice(-500) : [];
  syncedLiveMemory = clean;
  try {
    writeFileSync(
      SYNCED_MEMORY_FILE,
      JSON.stringify(syncedLiveMemory, null, 2),
      'utf-8',
    );
  } catch {
    // Non-fatal in read-only environments
  }
  const env = updateIsolatedEnvironment({
    syncedLiveMemoryCount: syncedLiveMemory.length,
  });
  return {
    syncedCount: syncedLiveMemory.length,
    integrity: computeOfflineBasesIntegrity(),
    environment: env,
  };
}

export function getSyncedLiveMemorySnapshot(): MemoryEntry[] {
  return [...syncedLiveMemory];
}

export function getOfflineContextState(): OfflineContextState {
  const env = offlineBasesState.environment || createDefaultEnvironment();
  return {
    syncedAt: offlineBasesState.syncedAt,
    identityAnchor: LOCKED_IDENTITY_ANCHOR,
    styleFilter: LOCKED_STYLE_FILTER,
    selfFactCheck: true,
    bases: {
      Thomas: offlineBasesState.bases.Thomas.map((r) => ({...r, tags: [...r.tags]})),
      Real: offlineBasesState.bases.Real.map((r) => ({...r, tags: [...r.tags]})),
    },
    integrity: computeOfflineBasesIntegrity(),
    environment: {
      ...env,
      syncedLiveMemoryCount: syncedLiveMemory.length,
    },
  };
}

export function upsertOfflineContextRecord(input: {
  id?: string;
  base: OfflineContextBaseId;
  key: string;
  content: string;
  tags?: string[];
}): OfflineContextRecord {
  const base: OfflineContextBaseId = input.base === 'Real' ? 'Real' : 'Thomas';
  const key = String(input.key || '').trim().slice(0, 120);
  const content = String(input.content || '').trim().slice(0, 2500);
  if (!key || !content) {
    throw new Error('Informe chave e conteúdo válidos para a base offline.');
  }

  const tags = Array.isArray(input.tags)
    ? input.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 12)
    : key
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2)
        .slice(0, 8);

  const now = new Date().toISOString();
  const list = offlineBasesState.bases[base];
  const existingIdx = input.id
    ? list.findIndex((r) => r.id === input.id)
    : list.findIndex((r) => r.key.toLowerCase() === key.toLowerCase());

  const record: OfflineContextRecord = {
    id:
      existingIdx >= 0
        ? list[existingIdx].id
        : `${base.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    base,
    key,
    content,
    tags,
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    list[existingIdx] = record;
  } else {
    list.push(record);
    if (list.length > 100) {
      offlineBasesState.bases[base] = list.slice(-100);
    }
  }

  offlineBasesState.syncedAt = now;
  persistOfflineBases();
  return {...record, tags: [...record.tags]};
}

export function deleteOfflineContextRecord(id: string): boolean {
  let removed = false;
  for (const baseName of ['Thomas', 'Real'] as const) {
    const before = offlineBasesState.bases[baseName].length;
    offlineBasesState.bases[baseName] = offlineBasesState.bases[baseName].filter(
      (r) => r.id !== id,
    );
    if (offlineBasesState.bases[baseName].length !== before) {
      removed = true;
    }
  }
  if (removed) {
    offlineBasesState.syncedAt = new Date().toISOString();
    persistOfflineBases();
  }
  return removed;
}

export function queryOfflineContextBases(
  query: string,
  baseFilter?: OfflineContextBaseId,
  limit = 6,
): OfflineContextRecord[] {
  const pool = baseFilter
    ? offlineBasesState.bases[baseFilter]
    : [...offlineBasesState.bases.Thomas, ...offlineBasesState.bases.Real];

  const terms = String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (terms.length === 0) {
    return pool.slice(0, limit).map((r) => ({...r, tags: [...r.tags]}));
  }

  const scored = pool
    .map((rec) => {
      const hay = `${rec.key} ${rec.content} ${rec.tags.join(' ')}`.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (hay.includes(t)) score += 1;
        if (rec.key.toLowerCase().includes(t)) score += 2;
      }
      return {rec, score};
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return pool.slice(0, Math.min(4, limit)).map((r) => ({...r, tags: [...r.tags]}));
  }

  return scored.slice(0, limit).map((x) => ({...x.rec, tags: [...x.rec.tags]}));
}

export function enforceNoAiFluffStyle(text: string): string {
  let out = String(text || '').trim();
  if (!out) return out;

  const bannedOpeners: RegExp[] = [
    /^(?:claro[!,.]?\s*|com certeza[!,.]?\s*|entendido[!,.]?\s*|certamente[!,.]?\s*)/i,
    /como\s+(?:uma\s+)?intelig[eê]ncia\s+artificial[,\s]*/gi,
    /como\s+(?:um\s+)?modelo\s+de\s+linguagem[,\s]*/gi,
    /sou\s+(?:apenas\s+)?um\s+assistente\s+(?:virtual|de\s+ia)[,.\s]*/gi,
  ];
  for (const rx of bannedOpeners) {
    out = out.replace(rx, '');
  }
  return out.replace(/\n{3,}/g, '\n\n').trim() || String(text).trim();
}

export function buildIsolatedRunnerScript(params: {
  ownerName: string;
  memoryPoolMb: number;
  port?: number;
}): string {
  const port = params.port || 3099;
  const owner = params.ownerName || 'Faixa';
  return `// NOCT 00_48 — Motor Local Isolado Híbrido (Thomas/Real + Memória Viva + Injeção 0ms)
// Zero dependências externas. Execute: node noct-isolated-runner.mjs
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.NOCT_LOCAL_PORT || ${port});
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434/api/chat';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'gemma3:4b';

function readJson(rel, fallback) {
  const full = join(ROOT, rel);
  if (!existsSync(full)) return fallback;
  return JSON.parse(readFileSync(full, 'utf-8'));
}

// Alocação de memória residente para latência zero
const thomasBase = readJson('bases/thomas.json', []);
const realBase = readJson('bases/real.json', []);
let liveMemory = readJson('memory/memoria-viva-sync.json', []);
const manifest = readJson('bases/integrity-manifest.json', {});

function sha16(obj) {
  return createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
}

function queryHybridZeroLatency(query) {
  const t0 = performance.now();
  const terms = String(query || '').toLowerCase().split(/\\s+/).filter((t) => t.length >= 2);
  const pool = [...thomasBase, ...realBase];
  const hits = terms.length === 0
    ? pool.slice(0, 6)
    : pool.filter((r) => {
        const hay = (r.key + ' ' + r.content + ' ' + (r.tags || []).join(' ')).toLowerCase();
        return terms.some((t) => hay.includes(t));
      }).slice(0, 6);
  return {
    hits,
    latencyMs: Number((performance.now() - t0).toFixed(3)),
  };
}

const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.url === '/api/health') {
    res.end(JSON.stringify({
      ok: true,
      mode: 'isolated-local',
      owner: '${owner}',
      identityAnchor: '${LOCKED_IDENTITY_ANCHOR}',
      styleFilter: '${LOCKED_STYLE_FILTER}',
      memoryPoolMb: ${params.memoryPoolMb},
      thomasSha256: sha16(thomasBase),
      realSha256: sha16(realBase),
      manifestSha256: manifest.combinedSha256 || null,
      liveMemoryCount: liveMemory.length,
    }));
    return;
  }

  if (req.url === '/api/inject' && req.method === 'POST') {
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw || '{}');
    const q = String(body.prompt || body.query || '');
    const { hits, latencyMs } = queryHybridZeroLatency(q);
    res.end(JSON.stringify({
      ok: true,
      protocol: 'thomas-real-hybrid-v1',
      latencyMs,
      hits,
      liveMemoryContext: liveMemory.slice(-30),
    }));
    return;
  }

  if (req.url === '/api/think' && req.method === 'POST') {
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw || '{}');
    const prompt = String(body.prompt || '').trim();
    const { hits, latencyMs } = queryHybridZeroLatency(prompt);
    const snippet = hits.map((r) => '[' + r.base + ' · ' + r.key + ']: ' + r.content).join('\\n');
    const sys = 'Você é NOCT 00_48 (${LOCKED_IDENTITY_ANCHOR}). Estilo: ${LOCKED_STYLE_FILTER}. Auto-checagem ativa.\\n' + snippet;
    try {
      const r = await fetch(OLLAMA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          stream: false,
          messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }],
        }),
      });
      const data = await r.json();
      const answer = (data.message && data.message.content) || snippet || 'não sei';
      liveMemory.push({ role: 'faixa', text: prompt, data: new Date().toISOString() });
      liveMemory.push({ role: 'luna', text: answer, data: new Date().toISOString() });
      writeFileSync(join(ROOT, 'memory/memoria-viva-sync.json'), JSON.stringify(liveMemory.slice(-500), null, 2));
      res.end(JSON.stringify({ ok: true, answer, injectionLatencyMs: latencyMs, hitsCount: hits.length }));
    } catch {
      res.end(JSON.stringify({
        ok: true,
        offlineFallback: true,
        injectionLatencyMs: latencyMs,
        answer: snippet || 'não sei — Ollama local offline em ' + OLLAMA_URL,
      }));
    }
    return;
  }

  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Rota não encontrada no motor local isolado.' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('[NOCT 00_48 ISOLADO] Ouvindo em http://127.0.0.1:' + PORT + ' · Pool: ${params.memoryPoolMb}MB');
});
`;
}

export function buildLocalMigrationEntries(params: {
  targetDir: string;
  ownerName: string;
  ownerEmail: string;
  hubOrigin: string;
  memoryPoolMb?: number;
  isolatedMode?: boolean;
}): ZipInputEntry[] {
  const cleanDir =
    String(
      params.targetDir ||
        offlineBasesState.environment?.targetDirectory ||
        '~/noct-00_48-local',
    )
      .trim()
      .replace(/["'`]/g, '') || '~/noct-00_48-local';
  const memoryPoolMb =
    typeof params.memoryPoolMb === 'number' && Number.isFinite(params.memoryPoolMb)
      ? Math.min(8192, Math.max(128, Math.round(params.memoryPoolMb)))
      : offlineBasesState.environment?.memoryPoolMb || 512;
  const isolatedMode =
    typeof params.isolatedMode === 'boolean'
      ? params.isolatedMode
      : offlineBasesState.environment?.isolatedMode !== false;

  const state = getOfflineContextState();
  const integrity = computeOfflineBasesIntegrity();

  const mainConfig = {
    protocol: 'NOCT-00_48',
    architecture: 'hybrid-thomas-real-isolated',
    identityAnchor: LOCKED_IDENTITY_ANCHOR,
    styleFilter: LOCKED_STYLE_FILTER,
    selfFactCheck: true,
    strictTruthMode: true,
    isolatedMode,
    memoryPoolMb,
    contextInjectionProtocol: 'thomas-real-hybrid-v1',
    zeroLatencyCacheEnabled: true,
    ownerName: params.ownerName || 'Faixa',
    ownerEmail: params.ownerEmail || 'sasamariaoliveira4@gmail.com',
    targetDirectory: cleanDir,
    offlineBases: ['bases/thomas.json', 'bases/real.json'],
    integrityManifest: 'bases/integrity-manifest.json',
    liveMemoryFile: 'memory/memoria-viva-sync.json',
    meshWebSocketPath: '/api/mesh/ws',
    hubOrigin: params.hubOrigin || 'http://localhost:3000',
    exportedAt: new Date().toISOString(),
  };

  const integrityManifest = {
    ...integrity,
    liveMemoryCount: syncedLiveMemory.length,
    liveMemorySha256: sha256Hex(syncedLiveMemory),
    protocol: 'thomas-real-hybrid-v1',
    memoryPoolMb,
  };

  const peerLocal = buildZeroDepsMeshPeerScript({
    kind: 'local',
    port: 3088,
    ownerName: params.ownerName,
    defaultModel: 'gemma3:4b',
    hubOrigin: params.hubOrigin,
  });

  const peerIp = buildZeroDepsMeshPeerScript({
    kind: 'ip',
    port: 3089,
    ownerName: params.ownerName,
    defaultModel: 'noct-peer-ip',
    hubOrigin: params.hubOrigin,
  });

  const isolatedRunner = buildIsolatedRunnerScript({
    ownerName: params.ownerName,
    memoryPoolMb,
    port: 3099,
  });

  const installSh = `#!/usr/bin/env bash
set -e
DEST="${cleanDir}"
mkdir -p "$DEST/bases" "$DEST/memory"
cp -f noct-00_48-config.json "$DEST/"
cp -f bases/thomas.json "$DEST/bases/"
cp -f bases/real.json "$DEST/bases/"
cp -f bases/integrity-manifest.json "$DEST/bases/"
cp -f memory/memoria-viva-sync.json "$DEST/memory/"
cp -f noct-isolated-runner.mjs "$DEST/"
cp -f noct-mesh-peer-local.mjs "$DEST/"
cp -f noct-mesh-peer-ip.mjs "$DEST/"
echo "[NOCT 00_48] Ambiente local isolado provisionado em: $DEST"
echo "Integridade SHA-256: ${integrity.combinedSha256}"
echo "Inicie motor isolado: NODE_OPTIONS=--max-old-space-size=${memoryPoolMb} node $DEST/noct-isolated-runner.mjs"
`;

  const installBat = `@echo off
set DEST=${cleanDir}
if not exist "%DEST%\\bases" mkdir "%DEST%\\bases"
if not exist "%DEST%\\memory" mkdir "%DEST%\\memory"
copy /Y noct-00_48-config.json "%DEST%\\"
copy /Y bases\\thomas.json "%DEST%\\bases\\"
copy /Y bases\\real.json "%DEST%\\bases\\"
copy /Y bases\\integrity-manifest.json "%DEST%\\bases\\"
copy /Y memory\\memoria-viva-sync.json "%DEST%\\memory\\"
copy /Y noct-isolated-runner.mjs "%DEST%\\"
copy /Y noct-mesh-peer-local.mjs "%DEST%\\"
copy /Y noct-mesh-peer-ip.mjs "%DEST%\\"
echo [NOCT 00_48] Ambiente local isolado provisionado em: %DEST%
echo Integridade SHA-256: ${integrity.combinedSha256}
pause
`;

  const readme = [
    'NOCT 00_48 — PACOTE DE MIGRACAO PARA AMBIENTE LOCAL ISOLADO (THOMAS/REAL)',
    '==========================================================================',
    `Diretorio de destino configurado: ${cleanDir}`,
    `Alocacao RAM para motor de dados: ${memoryPoolMb} MB`,
    `Protocolo de injecao de contexto: thomas-real-hybrid-v1 (Latencia Zero)`,
    `Integridade SHA-256 Combinada: ${integrity.combinedSha256}`,
    `  - Thomas SHA-256: ${integrity.thomasSha256} (${integrity.thomasCount} registros)`,
    `  - Real SHA-256  : ${integrity.realSha256} (${integrity.realCount} registros)`,
    `  - Memoria Viva  : ${syncedLiveMemory.length} registros sincronizados`,
    `Ancora fixa: ${LOCKED_IDENTITY_ANCHOR}`,
    `Filtro de estilo global: ${LOCKED_STYLE_FILTER}`,
    '',
    'COMO INSTALAR NO AMBIENTE LOCAL ISOLADO:',
    '1) Extraia este ZIP',
    '2) Linux/Mac/Termux: chmod +x install-local.sh && ./install-local.sh',
    '3) Windows: execute install-local.bat',
    `4) Motor isolado (zero internet): NODE_OPTIONS=--max-old-space-size=${memoryPoolMb} node noct-isolated-runner.mjs`,
    '5) Peer Malha WebSocket: node noct-mesh-peer-local.mjs',
  ].join('\n');

  return [
    {
      path: 'noct-00_48-local/noct-00_48-config.json',
      data: Buffer.from(JSON.stringify(mainConfig, null, 2), 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/bases/thomas.json',
      data: Buffer.from(JSON.stringify(state.bases.Thomas, null, 2), 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/bases/real.json',
      data: Buffer.from(JSON.stringify(state.bases.Real, null, 2), 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/bases/integrity-manifest.json',
      data: Buffer.from(JSON.stringify(integrityManifest, null, 2), 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/memory/memoria-viva-sync.json',
      data: Buffer.from(JSON.stringify(syncedLiveMemory, null, 2), 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/noct-isolated-runner.mjs',
      data: Buffer.from(isolatedRunner, 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/noct-mesh-peer-local.mjs',
      data: Buffer.from(peerLocal, 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/noct-mesh-peer-ip.mjs',
      data: Buffer.from(peerIp, 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/install-local.sh',
      data: Buffer.from(installSh, 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/install-local.bat',
      data: Buffer.from(installBat, 'utf-8'),
      compress: true,
    },
    {
      path: 'noct-00_48-local/LEIA-ME-MIGRACAO.txt',
      data: Buffer.from(readme, 'utf-8'),
      compress: true,
    },
  ];
}
