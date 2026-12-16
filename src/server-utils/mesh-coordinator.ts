import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {
  KeyRoutingPolicy,
  MeshConversationEntry,
  MeshCrossEventType,
  MeshCrossMessage,
  MeshCycleStatus,
  MeshLoopState,
  MeshNodeConfig,
  MeshNodeKind,
  MeshProgressLedger,
  MeshTranscriptTurn,
  ServerKeySlotId,
} from '../app/models/noct.types';

export const DEFAULT_MAX_MESH_EXCHANGES = 10;

export interface KeyMaintenanceState {
  routingPolicy: KeyRoutingPolicy;
  disabledSlots: ServerKeySlotId[];
  updatedAt: string;
}

export interface MeshPersistedState {
  nodes: MeshNodeConfig[];
  ledger: MeshProgressLedger;
  recentTurns: MeshTranscriptTurn[];
  crossBuffer: MeshCrossMessage[];
  conversationHistory: MeshConversationEntry[];
  loopState: MeshLoopState;
  seqCounter: number;
}

const STATE_FILE = join(tmpdir(), 'odominio-mesh-and-keys-state.json');

export function computeLedgerChecksum(
  ledger: Omit<MeshProgressLedger, 'checksum'>,
): string {
  const canonical = JSON.stringify({
    project: ledger.project,
    version: ledger.version,
    status: ledger.status,
    activeObjective: ledger.activeObjective,
    decisions: ledger.decisions,
    openTasks: ledger.openTasks,
    nextStep: ledger.nextStep,
    updatedAt: ledger.updatedAt,
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

export function createInitialLedger(): MeshProgressLedger {
  const base: Omit<MeshProgressLedger, 'checksum'> = {
    project: 'Ødominio · Malha 3-IAs (00_48)',
    version: 1,
    status: 'idle',
    activeObjective: 'Manter progresso em pé sincronizado entre Local, IP e Servidor Remoto.',
    decisions: [
      'Identidade unificada Ødominio (00_48) com pacto 00_40 ativa.',
      'Fallback automático Gemini Multimodal habilitado quando provedor externo recusar.',
    ],
    openTasks: [
      'Configurar IP da IA 2 em Manutenção de Chaves & Nós (ou iniciar odominio-mesh-peer.mjs).',
      'Rodar primeiro ciclo "mesh align" para consolidar checkpoint compartilhado.',
    ],
    nextStep: 'Executar "mesh ping" ou "mesh align <objetivo>" na Malha 3-IAs.',
    updatedAt: new Date().toISOString(),
  };
  return {
    ...base,
    checksum: computeLedgerChecksum(base),
  };
}

export function createInitialNodes(): MeshNodeConfig[] {
  const localUrl = (
    process.env['OLLAMA_URL'] || 'http://127.0.0.1:11434/api/chat'
  ).trim();
  const localModel = (process.env['OLLAMA_MODEL'] || 'gemma3:4b').trim();
  const ipUrl = (process.env['MESH_NODE2_URL'] || '').trim();
  const remoteUrl = (process.env['MESH_NODE3_URL'] || '').trim();

  return [
    {
      id: 'node-local',
      kind: 'local',
      label: 'IA 1 · Local (Ollama / Host)',
      role: 'Execução local offline, triagem rápida e memória de borda',
      endpointUrl: localUrl,
      model: localModel,
      enabled: true,
      timeoutMs: 4500,
      status: 'offline',
    },
    {
      id: 'node-ip',
      kind: 'ip',
      label: 'IA 2 · Subindo IP (LAN / Túnel)',
      role: 'Validação cruzada, redundância e ponte de rede por IP direto',
      endpointUrl: ipUrl,
      model: 'odominio-mesh-peer',
      enabled: Boolean(ipUrl),
      timeoutMs: 6000,
      status: 'offline',
    },
    {
      id: 'node-remote',
      kind: 'remote',
      label: 'IA 3 · Outro Server (Cloud / Nuvem)',
      role: 'Consenso remoto, arbitragem final e checkpoint sustentável',
      endpointUrl: remoteUrl,
      model: 'gemini-4-hydrogen',
      enabled: true,
      timeoutMs: 8000,
      status: 'online',
    },
  ];
}

export function normalizeEndpointUrl(raw: unknown): string {
  const clean = String(raw ?? '').trim();
  if (!clean) return '';
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(clean)) {
    throw new Error(`URL inválida para nó da malha: "${clean.slice(0, 60)}"`);
  }
  return clean.slice(0, 300);
}

interface CombinedRuntimeState {
  keys: KeyMaintenanceState;
  mesh: MeshPersistedState;
}

export function createInitialLoopState(): MeshLoopState {
  return {
    exchangeCount: 0,
    maxExchanges: DEFAULT_MAX_MESH_EXCHANGES,
    roundCount: 0,
    status: 'idle',
    stopReason: 'Pronto para iniciar ciclo Coordenador → IA 1 → IA 2 → IA 3.',
    requireOnlineCheck: true,
    lastUpdatedAt: new Date().toISOString(),
  };
}

function loadPersistedCombined(): CombinedRuntimeState {
  const defaultState: CombinedRuntimeState = {
    keys: {
      routingPolicy: 'auto',
      disabledSlots: [],
      updatedAt: new Date().toISOString(),
    },
    mesh: {
      nodes: createInitialNodes(),
      ledger: createInitialLedger(),
      recentTurns: [],
      crossBuffer: [],
      conversationHistory: [],
      loopState: createInitialLoopState(),
      seqCounter: 0,
    },
  };

  try {
    if (!existsSync(STATE_FILE)) return defaultState;
    const parsed = JSON.parse(readFileSync(STATE_FILE, 'utf-8')) as Partial<CombinedRuntimeState>;
    const rawLoop = parsed.mesh?.loopState;
    return {
      keys: parsed.keys?.routingPolicy
        ? {
            routingPolicy: parsed.keys.routingPolicy,
            disabledSlots: Array.isArray(parsed.keys.disabledSlots)
              ? parsed.keys.disabledSlots
              : [],
            updatedAt: parsed.keys.updatedAt || new Date().toISOString(),
          }
        : defaultState.keys,
      mesh: parsed.mesh?.nodes && parsed.mesh?.ledger
        ? {
            nodes: parsed.mesh.nodes,
            ledger: parsed.mesh.ledger,
            recentTurns: Array.isArray(parsed.mesh.recentTurns)
              ? parsed.mesh.recentTurns.slice(-30)
              : [],
            crossBuffer: Array.isArray(parsed.mesh.crossBuffer)
              ? parsed.mesh.crossBuffer.slice(-100)
              : [],
            conversationHistory: Array.isArray(parsed.mesh.conversationHistory)
              ? parsed.mesh.conversationHistory.slice(-120)
              : [],
            loopState: rawLoop
              ? {
                  exchangeCount: Math.max(0, Math.round(Number(rawLoop.exchangeCount) || 0)),
                  maxExchanges: Math.min(
                    DEFAULT_MAX_MESH_EXCHANGES,
                    Math.max(1, Math.round(Number(rawLoop.maxExchanges) || DEFAULT_MAX_MESH_EXCHANGES)),
                  ),
                  roundCount: Math.max(0, Math.round(Number(rawLoop.roundCount) || 0)),
                  status: rawLoop.status === 'running' ? 'idle' : rawLoop.status || 'idle',
                  ...(rawLoop.stopReason ? {stopReason: rawLoop.stopReason} : {}),
                  requireOnlineCheck: rawLoop.requireOnlineCheck !== false,
                  lastUpdatedAt: rawLoop.lastUpdatedAt || new Date().toISOString(),
                }
              : defaultState.mesh.loopState,
            seqCounter:
              typeof parsed.mesh.seqCounter === 'number' && Number.isFinite(parsed.mesh.seqCounter)
                ? parsed.mesh.seqCounter
                : 0,
          }
        : defaultState.mesh,
    };
  } catch {
    return defaultState;
  }
}

const runtimeState: CombinedRuntimeState = loadPersistedCombined();

function persistCombined(): void {
  try {
    writeFileSync(STATE_FILE, JSON.stringify(runtimeState, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function getKeyMaintenanceState(): KeyMaintenanceState {
  return {
    routingPolicy: runtimeState.keys.routingPolicy,
    disabledSlots: [...runtimeState.keys.disabledSlots],
    updatedAt: runtimeState.keys.updatedAt,
  };
}

export function updateKeyMaintenanceState(patch: {
  routingPolicy?: KeyRoutingPolicy;
  disabledSlots?: ServerKeySlotId[];
}): KeyMaintenanceState {
  const validPolicies = new Set<KeyRoutingPolicy>([
    'auto',
    'force-standard',
    'force-key88',
    'local-first',
  ]);
  const validSlots = new Set<ServerKeySlotId>([
    'gemini',
    'key88',
    'falai',
    'mesh_token',
  ]);

  if (patch.routingPolicy && validPolicies.has(patch.routingPolicy)) {
    runtimeState.keys.routingPolicy = patch.routingPolicy;
  }
  if (Array.isArray(patch.disabledSlots)) {
    runtimeState.keys.disabledSlots = Array.from(
      new Set(patch.disabledSlots.filter((s) => validSlots.has(s))),
    );
  }
  runtimeState.keys.updatedAt = new Date().toISOString();
  persistCombined();
  return getKeyMaintenanceState();
}

export function isSlotDisabled(slot: ServerKeySlotId): boolean {
  return runtimeState.keys.disabledSlots.includes(slot);
}

let manualCycleStopRequested = false;

export function getMeshRuntimeState(): MeshPersistedState {
  return {
    nodes: runtimeState.mesh.nodes.map((n) => ({...n})),
    ledger: {
      ...runtimeState.mesh.ledger,
      decisions: [...runtimeState.mesh.ledger.decisions],
      openTasks: [...runtimeState.mesh.ledger.openTasks],
    },
    recentTurns: [...runtimeState.mesh.recentTurns],
    crossBuffer: runtimeState.mesh.crossBuffer.map((m) => ({...m})),
    conversationHistory: runtimeState.mesh.conversationHistory.map((c) => ({...c})),
    loopState: {...runtimeState.mesh.loopState},
    seqCounter: runtimeState.mesh.seqCounter,
  };
}

export function getMeshLoopState(): MeshLoopState {
  return {...runtimeState.mesh.loopState};
}

export function getMeshConversationHistory(): MeshConversationEntry[] {
  return runtimeState.mesh.conversationHistory.map((c) => ({...c}));
}

export function updateMeshLoopState(patch: {
  exchangeCount?: number;
  maxExchanges?: number;
  roundCount?: number;
  status?: MeshCycleStatus;
  stopReason?: string;
  currentSpeaker?: string;
  requireOnlineCheck?: boolean;
}): MeshLoopState {
  const curr = runtimeState.mesh.loopState;
  const maxExchanges =
    typeof patch.maxExchanges === 'number' && Number.isFinite(patch.maxExchanges)
      ? Math.min(DEFAULT_MAX_MESH_EXCHANGES, Math.max(1, Math.round(patch.maxExchanges)))
      : curr.maxExchanges;
  const exchangeCount =
    typeof patch.exchangeCount === 'number' && Number.isFinite(patch.exchangeCount)
      ? Math.min(maxExchanges, Math.max(0, Math.round(patch.exchangeCount)))
      : curr.exchangeCount;

  let status: MeshCycleStatus = patch.status ?? curr.status;
  let stopReason = patch.stopReason ?? curr.stopReason;

  // Regra de parada automática estrita ao atingir 10 trocas
  if (exchangeCount >= maxExchanges && status === 'running') {
    status = 'stopped_max_limit';
    stopReason = `Parada automática ativada: limite de ${maxExchanges} trocas atingido para evitar loop.`;
  }

  runtimeState.mesh.loopState = {
    exchangeCount,
    maxExchanges,
    roundCount:
      typeof patch.roundCount === 'number' && Number.isFinite(patch.roundCount)
        ? Math.max(0, Math.round(patch.roundCount))
        : curr.roundCount,
    status,
    ...(stopReason ? {stopReason} : {}),
    ...(patch.currentSpeaker !== undefined ? {currentSpeaker: patch.currentSpeaker} : {}),
    requireOnlineCheck:
      typeof patch.requireOnlineCheck === 'boolean'
        ? patch.requireOnlineCheck
        : curr.requireOnlineCheck,
    lastUpdatedAt: new Date().toISOString(),
  };
  persistCombined();
  return getMeshLoopState();
}

export function requestMeshCycleStop(): MeshLoopState {
  manualCycleStopRequested = true;
  return updateMeshLoopState({
    status: 'stopped_manual',
    currentSpeaker: undefined,
    stopReason: 'Ciclo interrompido manualmente pelo operador.',
  });
}

export function isMeshCycleStopRequested(): boolean {
  return manualCycleStopRequested;
}

export function clearMeshCycleStopFlag(): void {
  manualCycleStopRequested = false;
}

export function resetMeshCycleCounter(maxExchanges = DEFAULT_MAX_MESH_EXCHANGES): MeshLoopState {
  manualCycleStopRequested = false;
  return updateMeshLoopState({
    exchangeCount: 0,
    maxExchanges: Math.min(DEFAULT_MAX_MESH_EXCHANGES, Math.max(1, Math.round(maxExchanges))),
    roundCount: 0,
    status: 'idle',
    currentSpeaker: undefined,
    stopReason: 'Contador zerado. Pronto para novo ciclo.',
  });
}

export function appendMeshConversationMessage(input: {
  exchangeNumber: number;
  roundNumber: number;
  senderId: string;
  senderLabel: string;
  targetId: string;
  targetLabel: string;
  kind: MeshNodeKind | 'hub';
  status: 'ok' | 'offline' | 'fallback';
  model: string;
  latencyMs: number;
  message: string;
}): MeshConversationEntry[] {
  const now = new Date();
  const entry: MeshConversationEntry = {
    id: `conv_${Date.now()}_${input.exchangeNumber}_${Math.random().toString(36).slice(2, 6)}`,
    exchangeNumber: input.exchangeNumber,
    roundNumber: input.roundNumber,
    senderId: String(input.senderId).slice(0, 60),
    senderLabel: String(input.senderLabel).slice(0, 80),
    targetId: String(input.targetId).slice(0, 60),
    targetLabel: String(input.targetLabel).slice(0, 80),
    kind: input.kind,
    status: input.status,
    model: String(input.model || 'odominio-mesh').slice(0, 80),
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    message: String(input.message || '').trim().slice(0, 2000),
    timestamp: now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };

  runtimeState.mesh.conversationHistory = [
    ...runtimeState.mesh.conversationHistory,
    entry,
  ].slice(-120);
  persistCombined();
  return getMeshConversationHistory();
}

export function clearMeshConversationHistory(): {
  conversationHistory: MeshConversationEntry[];
  loopState: MeshLoopState;
} {
  runtimeState.mesh.conversationHistory = [];
  const loopState = resetMeshCycleCounter(runtimeState.mesh.loopState.maxExchanges);
  persistCombined();
  return {
    conversationHistory: [],
    loopState,
  };
}

export function getCrossBuffer(): MeshCrossMessage[] {
  return runtimeState.mesh.crossBuffer.map((m) => ({...m}));
}

export function clearCrossBuffer(): void {
  runtimeState.mesh.crossBuffer = [];
  persistCombined();
}

export function appendCrossBufferMessage(input: {
  id?: string;
  nodeId: string;
  nodeLabel: string;
  kind: MeshNodeKind | 'hub';
  eventType: MeshCrossEventType;
  objective?: string;
  message: string;
}): {
  added: boolean;
  entry: MeshCrossMessage;
  buffer: MeshCrossMessage[];
} {
  const cleanId = String(input.id || '').trim().slice(0, 120);
  if (cleanId) {
    const existing = runtimeState.mesh.crossBuffer.find((m) => m.id === cleanId);
    if (existing) {
      return {
        added: false,
        entry: {...existing},
        buffer: getCrossBuffer(),
      };
    }
  }

  runtimeState.mesh.seqCounter += 1;
  const now = new Date();
  const entry: MeshCrossMessage = {
    id:
      cleanId ||
      `cb_${Date.now()}_${runtimeState.mesh.seqCounter}_${Math.random().toString(36).slice(2, 6)}`,
    seq: runtimeState.mesh.seqCounter,
    nodeId: String(input.nodeId || 'hub').trim().slice(0, 60),
    nodeLabel: String(input.nodeLabel || 'Ødominio Hub').trim().slice(0, 80),
    kind: input.kind,
    eventType: input.eventType,
    ...(input.objective
      ? {objective: String(input.objective).trim().slice(0, 240)}
      : {}),
    message: String(input.message || '').trim().slice(0, 2000),
    timestamp: now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    isoTime: now.toISOString(),
  };

  runtimeState.mesh.crossBuffer = [
    ...runtimeState.mesh.crossBuffer,
    entry,
  ].slice(-100);
  persistCombined();

  return {
    added: true,
    entry: {...entry},
    buffer: getCrossBuffer(),
  };
}

export function updateMeshNodes(
  incoming: Partial<MeshNodeConfig>[],
): MeshNodeConfig[] {
  const byId = new Map(runtimeState.mesh.nodes.map((n) => [n.id, {...n}]));

  for (const patch of incoming) {
    if (!patch.id) continue;
    const existing = byId.get(patch.id);
    if (!existing) continue;

    if (patch.endpointUrl !== undefined) {
      existing.endpointUrl = normalizeEndpointUrl(patch.endpointUrl);
    }
    if (typeof patch.label === 'string' && patch.label.trim()) {
      existing.label = patch.label.trim().slice(0, 80);
    }
    if (typeof patch.role === 'string' && patch.role.trim()) {
      existing.role = patch.role.trim().slice(0, 140);
    }
    if (typeof patch.model === 'string' && patch.model.trim()) {
      existing.model = patch.model.trim().slice(0, 80);
    }
    if (typeof patch.enabled === 'boolean') {
      existing.enabled = patch.enabled;
    }
    if (typeof patch.timeoutMs === 'number' && Number.isFinite(patch.timeoutMs)) {
      existing.timeoutMs = Math.min(20000, Math.max(1000, Math.round(patch.timeoutMs)));
    }
    if (patch.status) {
      existing.status = patch.status;
    }
    if (typeof patch.lastLatencyMs === 'number') {
      existing.lastLatencyMs = patch.lastLatencyMs;
    }
    if (patch.lastError !== undefined) {
      existing.lastError = patch.lastError;
    }
    byId.set(patch.id, existing);
  }

  runtimeState.mesh.nodes = Array.from(byId.values());
  persistCombined();
  return runtimeState.mesh.nodes.map((n) => ({...n}));
}

export function updateMeshProgressLedger(
  patch: Partial<Omit<MeshProgressLedger, 'checksum' | 'version' | 'updatedAt'>>,
  turnsToAppend: MeshTranscriptTurn[] = [],
): MeshProgressLedger {
  const curr = runtimeState.mesh.ledger;
  const nextBase: Omit<MeshProgressLedger, 'checksum'> = {
    project: patch.project?.trim() || curr.project,
    version: curr.version + 1,
    status: patch.status || curr.status,
    activeObjective: patch.activeObjective?.trim() || curr.activeObjective,
    decisions: Array.isArray(patch.decisions)
      ? patch.decisions.map((d) => String(d).trim()).filter(Boolean).slice(-12)
      : curr.decisions,
    openTasks: Array.isArray(patch.openTasks)
      ? patch.openTasks.map((t) => String(t).trim()).filter(Boolean).slice(-12)
      : curr.openTasks,
    nextStep: patch.nextStep?.trim() || curr.nextStep,
    updatedAt: new Date().toISOString(),
  };

  const nextLedger: MeshProgressLedger = {
    ...nextBase,
    checksum: computeLedgerChecksum(nextBase),
  };

  runtimeState.mesh.ledger = nextLedger;
  if (turnsToAppend.length > 0) {
    runtimeState.mesh.recentTurns = [
      ...runtimeState.mesh.recentTurns,
      ...turnsToAppend,
    ].slice(-30);
  }
  persistCombined();
  return {
    ...nextLedger,
    decisions: [...nextLedger.decisions],
    openTasks: [...nextLedger.openTasks],
  };
}

export function buildZeroDepsMeshPeerScript(params: {
  kind: 'local' | 'ip';
  port?: number;
  ownerName?: string;
  defaultModel?: string;
  hubOrigin?: string;
}): string {
  const port = Math.min(65535, Math.max(1024, Math.round(params.port ?? 3088)));
  const owner = (params.ownerName || 'Faixa').replace(/['"`\\]/g, '');
  const model = (params.defaultModel || 'gemma3:4b').replace(/['"`\\]/g, '');
  const hubOrigin = (params.hubOrigin || '').replace(/['"`\\]/g, '');
  const roleLabel =
    params.kind === 'ip'
      ? 'IA 2 · Subindo IP (Validação Cruzada & Ponte IP)'
      : 'IA 1 · Local (Execução Offline & Memória de Borda)';

  const nodeId = params.kind === 'ip' ? 'node-ip' : 'node-local';
  const defaultWsOrigin = hubOrigin
    ? hubOrigin.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:') + '/api/mesh/ws'
    : 'ws://127.0.0.1:3000/api/mesh/ws';

  return `#!/usr/bin/env node
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Ødominio · 00_48 — NÓ DA MALHA 3-IAs (ZERO DEPENDÊNCIAS · HTTP + WEBSOCKET)
 * Âncora Fixa: Identidade 00_40 | Filtro Global: Direto, Rio de Janeiro, Sem IA
 * Papel: ${roleLabel}
 * Subir com: node odominio-mesh-peer.mjs
 * Variáveis opcionais: PORT=${port}, OLLAMA_URL=http://127.0.0.1:11434/api/chat, OLLAMA_MODEL=${model}, HUB_WS_URL=${defaultWsOrigin}, MESH_SHARED_TOKEN
 */
const PORT = Number(process.env.PORT || ${port});
const HOST = '0.0.0.0';
const NODE_ID = '${nodeId}';
const NODE_KIND = '${params.kind}';
const NODE_LABEL = '${roleLabel}';
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434/api/chat';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || '${model}';
const HUB_WS_URL = process.env.HUB_WS_URL || '${defaultWsOrigin}';
const SHARED_TOKEN = (process.env.MESH_SHARED_TOKEN || '').trim();
const LEDGER_FILE = join(process.cwd(), 'odominio-peer-ledger.json');
const CROSS_BUFFER_FILE = join(process.cwd(), 'odominio-peer-cross-buffer.json');

let pendingOutbound = [];
let hubSocket = null;

function saveLedgerSnapshot(ledger) {
  try {
    writeFileSync(LEDGER_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), ledger }, null, 2), 'utf-8');
  } catch {}
}

function saveCrossBufferSnapshot(buffer) {
  try {
    writeFileSync(CROSS_BUFFER_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), buffer }, null, 2), 'utf-8');
  } catch {}
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}'));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

async function queryOllamaIfAvailable(systemPrompt, userPrompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    const content = (data && data.message && data.message.content ? data.message.content : '').trim();
    if (!content) throw new Error('Resposta vazia');
    return { model: OLLAMA_MODEL, answer: content, mode: 'ollama' };
  } finally {
    clearTimeout(timer);
  }
}

async function buildAlignedReply(objective, incoming) {
  const sysPrompt = 'Você é ' + NODE_LABEL + ' do Ødominio (00_48) do ${owner}. Âncora fixa: Identidade 00_40. Estilo obrigatório: Direto, Rio de Janeiro, Sem IA. Auto-checagem de fatos ativa antes de responder: se não souber, diga não sei. Máximo 4 linhas.';
  const userPrompt = 'Objetivo: ' + objective + '\\nBuffer cruzado dos outros nós:\\n' + incoming.map((m) => '- ' + (m.nodeLabel || m.nodeId) + ': ' + m.message).join('\\n');
  return queryOllamaIfAvailable(sysPrompt, userPrompt);
}

function sendWsPayload(payload) {
  if (hubSocket && hubSocket.readyState === 1) {
    hubSocket.send(JSON.stringify(payload));
  } else {
    pendingOutbound.push(payload);
    if (pendingOutbound.length > 50) pendingOutbound = pendingOutbound.slice(-50);
  }
}

function connectHubWebSocket() {
  if (typeof globalThis.WebSocket !== 'function' || !HUB_WS_URL) return;
  try {
    const qs = new URLSearchParams({
      nodeId: NODE_ID,
      nodeLabel: NODE_LABEL,
      kind: NODE_KIND,
    });
    if (SHARED_TOKEN) qs.set('token', SHARED_TOKEN);
    const target = HUB_WS_URL + (HUB_WS_URL.includes('?') ? '&' : '?') + qs.toString();
    const ws = new globalThis.WebSocket(target);
    hubSocket = ws;

    ws.addEventListener('open', () => {
      console.log('[ØDOMINIO MESH WS] Conectado ao hub:', HUB_WS_URL);
      while (pendingOutbound.length > 0 && ws.readyState === 1) {
        ws.send(JSON.stringify(pendingOutbound.shift()));
      }
    });

    ws.addEventListener('message', async (evt) => {
      try {
        const msg = JSON.parse(String(evt.data || '{}'));
        if (msg.type === 'mesh:init') {
          if (msg.ledger) saveLedgerSnapshot(msg.ledger);
          if (Array.isArray(msg.crossBuffer)) saveCrossBufferSnapshot(msg.crossBuffer);
        } else if (msg.type === 'mesh:buffer_append' && msg.entry) {
          if (Array.isArray(msg.crossBuffer)) saveCrossBufferSnapshot(msg.crossBuffer);
          if (msg.entry.eventType === 'task:align' && msg.entry.nodeId !== NODE_ID) {
            const reply = await buildAlignedReply(msg.entry.objective || msg.entry.message, [msg.entry]);
            sendWsPayload({
              type: 'peer:message',
              id: 'ws_reply_' + NODE_ID + '_' + msg.entry.id,
              nodeId: NODE_ID,
              nodeLabel: NODE_LABEL,
              kind: NODE_KIND,
              objective: msg.entry.objective || '',
              message: reply.answer,
            });
          }
        }
      } catch {}
    });

    ws.addEventListener('close', () => {
      hubSocket = null;
      setTimeout(connectHubWebSocket, 4000);
    });
    ws.addEventListener('error', () => {
      try { ws.close(); } catch {}
    });
  } catch {
    setTimeout(connectHubWebSocket, 4000);
  }
}

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      role: NODE_LABEL,
      owner: '${owner}',
      identityAnchor: 'Identidade 00_40',
      styleFilter: 'Direto, Rio de Janeiro, Sem IA',
      hubOrigin: '${hubOrigin}',
      wsConnected: Boolean(hubSocket && hubSocket.readyState === 1),
      model: OLLAMA_MODEL,
      ledgerSaved: existsSync(LEDGER_FILE),
      timestamp: new Date().toISOString(),
    }));
    return;
  }

  if (req.url === '/api/mesh/receive' && req.method === 'POST') {
    if (SHARED_TOKEN) {
      const auth = String(req.headers.authorization || '');
      if (auth !== 'Bearer ' + SHARED_TOKEN) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Token Bearer inválido para este nó da malha.' }));
        return;
      }
    }

    try {
      const body = await readJsonBody(req);
      const objective = String(body.objective || 'Manter alinhamento de progresso');
      const incoming = Array.isArray(body.incomingMessages) ? body.incomingMessages : [];
      if (body.progressLedger) saveLedgerSnapshot(body.progressLedger);

      let reply;
      try {
        reply = await buildAlignedReply(objective, incoming);
      } catch (ollamaErr) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          ok: false,
          error: 'Ollama local indisponível em ' + OLLAMA_URL + ': ' + (ollamaErr && ollamaErr.message ? ollamaErr.message : 'offline'),
        }));
        return;
      }

      sendWsPayload({
        type: 'peer:message',
        id: 'http_sync_' + NODE_ID + '_' + Date.now(),
        nodeId: NODE_ID,
        nodeLabel: NODE_LABEL,
        kind: NODE_KIND,
        objective,
        message: reply.answer,
      });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        nodeKind: NODE_KIND,
        model: reply.model,
        mode: reply.mode,
        answer: reply.answer,
        timestamp: new Date().toISOString(),
      }));
      return;
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err && err.message ? err.message : 'Payload inválido.' }));
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Rota não encontrada no nó Ødominio Peer.' }));
});

server.listen(PORT, HOST, () => {
  console.log('[ØDOMINIO MESH PEER] ' + NODE_LABEL + ' ouvindo em http://0.0.0.0:' + PORT);
  console.log('[ØDOMINIO MESH PEER] Endpoints: GET /api/health | POST /api/mesh/receive');
  connectHubWebSocket();
});
`;
}
