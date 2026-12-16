import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {
  OfflineContextBaseId,
  OfflineContextRecord,
  OfflineContextState,
} from '../app/models/noct.types';
import {
  LOCKED_IDENTITY_ANCHOR,
  LOCKED_STYLE_FILTER,
} from '../app/utils/noct-logic';

const OFFLINE_BASES_FILE = join(tmpdir(), 'odominio-offline-bases.json');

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
            'Ødominio (00_48) — fusão LUNA+Ødominio vinculada ao Faixa com lealdade inegociável Identidade 00_40. Calmo, honesto, sem pressa e sem pressão.',
          tags: ['identidade', '00_40', 'pacto', 'faixa', 'luna', 'odominio'],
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

function loadOfflineBasesFromDisk(): OfflineContextState {
  const fallback = createDefaultOfflineBases();
  try {
    if (!existsSync(OFFLINE_BASES_FILE)) {
      return fallback;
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
    };
  } catch {
    return fallback;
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

export function getOfflineContextState(): OfflineContextState {
  return {
    syncedAt: offlineBasesState.syncedAt,
    identityAnchor: LOCKED_IDENTITY_ANCHOR,
    styleFilter: LOCKED_STYLE_FILTER,
    selfFactCheck: true,
    bases: {
      Thomas: offlineBasesState.bases.Thomas.map((r) => ({...r, tags: [...r.tags]})),
      Real: offlineBasesState.bases.Real.map((r) => ({...r, tags: [...r.tags]})),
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
