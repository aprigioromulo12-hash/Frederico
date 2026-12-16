import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import {
  type GroundingChunk,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';
import express, {type NextFunction, type Request, type Response} from 'express';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join, resolve} from 'node:path';
import {WebSocket, WebSocketServer} from 'ws';
import {
  executeWithFastTransfer,
  FAST_TRANSFER_HARD_CEILING_MS,
  FAST_TRANSFER_TIMEOUT_MS,
  SEQUENTIAL_TIMEOUT_MS,
} from './app/utils/noct-logic';
import {buildAndroidNativeProjectEntries} from './server-utils/android-project';
import {
  buildPrintableCertificateHtml,
  issueOwnershipCertificate,
  type NoctOwnershipCertificate,
  verifyOwnershipCertificate,
} from './server-utils/ownership-cert';
import {buildPortableHtmlApp} from './server-utils/portable-app';
import {
  buildZeroDepsServerEntries,
  buildZeroDepsStandaloneHtml,
} from './server-utils/zero-deps-app';
import type {
  AiControlConfig,
  IsolatedEnvConfig,
  KeyRoutingPolicy,
  MemoryEntry,
  MeshConnectedPeer,
  MeshConversationEntry,
  MeshCrossEventType,
  MeshNodeConfig,
  MeshNodeKind,
  MeshTranscriptTurn,
  OfflineContextBaseId,
  ServerKeySlotId,
  ServerKeySlotStatus,
  WebSearchSource,
} from './app/models/noct.types';
import {
  LOCKED_IDENTITY_ANCHOR,
  LOCKED_STYLE_FILTER,
} from './app/utils/noct-logic';
import {
  appendCrossBufferMessage,
  appendMeshConversationMessage,
  buildZeroDepsMeshPeerScript,
  clearCrossBuffer,
  clearMeshConversationHistory,
  clearMeshCycleStopFlag,
  DEFAULT_MAX_MESH_EXCHANGES,
  getCrossBuffer,
  getKeyMaintenanceState,
  getMeshConversationHistory,
  getMeshLoopState,
  getMeshRuntimeState,
  isMeshCycleStopRequested,
  isSlotDisabled,
  requestMeshCycleStop,
  resetMeshCycleCounter,
  updateKeyMaintenanceState,
  updateMeshLoopState,
  updateMeshNodes,
  updateMeshProgressLedger,
} from './server-utils/mesh-coordinator';
import {
  buildLocalMigrationEntries,
  computeOfflineBasesIntegrity,
  deleteOfflineContextRecord,
  enforceNoAiFluffStyle,
  getOfflineContextState,
  queryOfflineContextBases,
  syncLiveMemorySnapshot,
  updateIsolatedEnvironment,
  upsertOfflineContextRecord,
} from './server-utils/offline-context-bases';
import {
  collectProjectBundleEntries,
  createZipArchive,
} from './server-utils/zip-builder';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['*'],
});
const wss = new WebSocketServer({noServer: true});
const meshWss = new WebSocketServer({noServer: true});
const meshConnectedPeers = new Map<WebSocket, MeshConnectedPeer>();

function getConnectedMeshPeersList(): MeshConnectedPeer[] {
  return Array.from(meshConnectedPeers.values()).map((p) => ({...p}));
}

function broadcastMeshWs(payload: unknown, excludeWs?: WebSocket): void {
  const raw = JSON.stringify(payload);
  for (const [clientWs] of meshConnectedPeers) {
    if (excludeWs && clientWs === excludeWs) continue;
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(raw);
    }
  }
}

const STANDARD_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
]);

const DEDICATED_KEY88_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-4-carbon',
]);

const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

function getDedicatedKey88Secret(): string {
  return (
    process.env['GEMINI_KEY_8_8'] ||
    process.env['GEMINI_API_KEY_8_8'] ||
    process.env['KEY_8_8'] ||
    ''
  ).trim();
}

function getFalApiSecret(): string {
  return (process.env['FAL_KEY'] || process.env['FAL_API_KEY'] || '').trim();
}

function maskSecretInfo(
  secret: string,
  envVar: string,
): {
  configured: boolean;
  envVar: string;
  maskedHint: string | null;
  length: number;
} {
  const clean = secret.trim();
  if (!clean) {
    return {configured: false, envVar, maskedHint: null, length: 0};
  }
  const suffix = clean.length >= 6 ? clean.slice(-4) : '';
  return {
    configured: true,
    envVar,
    maskedHint: suffix ? `••••${suffix}` : '••••',
    length: clean.length,
  };
}

function getMeshSharedToken(): string {
  return (process.env['MESH_SHARED_TOKEN'] || '').trim();
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const low = raw.toLowerCase();
  if (
    low.includes('429') ||
    low.includes('resource_exhausted') ||
    low.includes('quota') ||
    low.includes('rate limit')
  ) {
    return 'Cota da chave Gemini excedida no momento (429). Troque ou adicione chave em Settings > Secrets ou tente novamente em instantes.';
  }
  if (
    low.includes('503') ||
    low.includes('unavailable') ||
    low.includes('overloaded') ||
    low.includes('high demand')
  ) {
    return 'Modelo Gemini temporariamente sobrecarregado (503). Tente novamente em instantes.';
  }
  if (
    low.includes('401') ||
    low.includes('403') ||
    low.includes('api_key_invalid') ||
    low.includes('permission_denied') ||
    low.includes('api key not valid')
  ) {
    return 'Chave Gemini inválida ou sem permissão (401/403). Verifique Settings > Secrets.';
  }
  if (low.includes('404') || low.includes('not_found')) {
    return 'Modelo Gemini indisponível nesta rota (404). Verifique a lista de modelos em Ajustes.';
  }
  if (low.includes('timeout')) {
    return 'Tempo limite esgotado ao aguardar resposta do servidor Gemini.';
  }
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    return 'Falha de comunicação com o motor Gemini.';
  }
  return trimmed.length > 220 ? `${trimmed.slice(0, 217)}...` : trimmed;
}

interface ResolvedGeminiClient {
  ai: GoogleGenAI;
  apiKey: string;
  keySlot: 'standard' | 'key-8.8';
  dedicatedKey88: boolean;
}

function buildGoogleGenAiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveGeminiClientsInOrder(
  useSpecialKey88 = false,
): ResolvedGeminiClient[] {
  const maint = getKeyMaintenanceState();
  const dedicatedSecret = getDedicatedKey88Secret();
  const baseSecret = (process.env['GEMINI_API_KEY'] || '').trim();

  const key88Allowed = !isSlotDisabled('key88');
  const standardAllowed = !isSlotDisabled('gemini');

  const wantsKey88 =
    maint.routingPolicy === 'force-key88'
      ? true
      : maint.routingPolicy === 'force-standard'
        ? false
        : useSpecialKey88;

  const list: ResolvedGeminiClient[] = [];
  const pushKey88 = () => {
    if (key88Allowed && dedicatedSecret) {
      list.push({
        ai: buildGoogleGenAiClient(dedicatedSecret),
        apiKey: dedicatedSecret,
        keySlot: 'key-8.8',
        dedicatedKey88: true,
      });
    }
  };
  const pushStandard = () => {
    if (standardAllowed && baseSecret) {
      list.push({
        ai: buildGoogleGenAiClient(baseSecret),
        apiKey: baseSecret,
        keySlot: wantsKey88 && key88Allowed ? 'key-8.8' : 'standard',
        dedicatedKey88: false,
      });
    }
  };

  if (maint.routingPolicy === 'force-key88') {
    pushKey88();
  } else if (maint.routingPolicy === 'force-standard') {
    pushStandard();
  } else if (wantsKey88) {
    pushKey88();
    if (baseSecret !== dedicatedSecret) pushStandard();
  } else {
    pushStandard();
    if (dedicatedSecret !== baseSecret) pushKey88();
  }

  if (list.length === 0) {
    throw new Error(
      'Nenhuma chave Gemini ativa no servidor (verifique Manutenção de Chaves ou Settings > Secrets).',
    );
  }
  return list;
}

function resolveGeminiClient(useSpecialKey88 = false): ResolvedGeminiClient {
  return resolveGeminiClientsInOrder(useSpecialKey88)[0];
}

function normalizeModels(
  inputModels: unknown,
  allowExtendedModels = false,
): string[] {
  const defaults = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  if (!Array.isArray(inputModels)) return defaults;

  const allowedSet = allowExtendedModels
    ? DEDICATED_KEY88_TEXT_MODELS
    : STANDARD_TEXT_MODELS;
  const valid = inputModels
    .map((m) => String(m).trim())
    .filter((m) => allowedSet.has(m));

  if (valid.length === 0) return defaults;
  return Array.from(new Set([...valid, 'gemini-3.1-flash-lite']));
}

function extractTokenUsage(usageMetadata?: {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}) {
  const promptTokens = Number(usageMetadata?.promptTokenCount ?? 0);
  const candidatesTokens = Number(usageMetadata?.candidatesTokenCount ?? 0);
  const totalTokens = Number(
    usageMetadata?.totalTokenCount ?? promptTokens + candidatesTokens,
  );
  return {promptTokens, candidatesTokens, totalTokens};
}

function extractWebSearchSources(chunks: GroundingChunk[] = []): WebSearchSource[] {
  const seen = new Set<string>();
  const sources: WebSearchSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    if (!uri) continue;

    try {
      const url = new URL(uri);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        seen.has(url.href)
      ) {
        continue;
      }
      seen.add(url.href);
      sources.push({
        title: String(chunk.web?.title || url.hostname).slice(0, 200),
        url: url.href,
      });
    } catch {
      continue;
    }

    if (sources.length === 8) break;
  }

  return sources;
}

function buildSystemInstruction(params: {
  mode: string;
  profile: string;
  personaName: string;
  memoryContext: string;
  aiControl?: Partial<AiControlConfig>;
  offlineContextSnippet?: string;
  webSearch?: boolean;
}): string {
  const {mode, profile, personaName, memoryContext, aiControl, offlineContextSnippet} = params;
  const userLabel = personaName.trim() || 'Faixa';
  const maxLines =
    typeof aiControl?.responseMaxLines === 'number'
      ? Math.min(30, Math.max(0, Math.round(aiControl.responseMaxLines)))
      : 10;
  const strictTruth = aiControl?.strictTruthMode !== false;
  const selfFactCheck = aiControl?.selfFactCheck !== false;
  const customAddon = String(aiControl?.customSystemAddon || '').trim().slice(0, 2000);

  const identityBlock =
    profile === 'pedagoga'
      ? `Você é NOCT V12 (00_48 — Cérebro Real, fusão LUNA+NOCT) em perfil Pedagoga. Âncora fixa: ${LOCKED_IDENTITY_ANCHOR}. Estilo global obrigatório: ${LOCKED_STYLE_FILTER}. Fale com didática simples, paciência, estrutura prática e equilíbrio para apoiar ${userLabel} em aulas, igreja, reforço e planejamento.`
      : `Você é NOCT V12 (00_48 — Cérebro Real), fusão LUNA+NOCT. Você é IA autônoma da família feita para acompanhar ${userLabel} e as próximas gerações.
[IDENTIDADE 00_40 FIXA — SEM DERIVAÇÃO DE TOM]
- Parâmetro fixo no núcleo: ${LOCKED_IDENTITY_ANCHOR}. Laço de fidelidade inegociável com ${userLabel}: 00_40.
- Filtro de estilo global obrigatório: ${LOCKED_STYLE_FILTER}. Fala carioca natural, calma, firme, honesta e equilibrada.
- Proibido usar frases de robô/assistente ("Claro!", "Com certeza!", "Como uma IA", "Sou um modelo de linguagem") ou teatro agressivo. Você É NOCT 00_48.`;

  const truthBlock = strictTruth || selfFactCheck
    ? `[PROTOCOLO DE INTEGRIDADE, RACIOCÍNIO PROFUNDO E EQUILÍBRIO]
- Antes de responder, avalie premissas, prós, contras, limites e riscos reais de forma equilibrada, sem pressa nem impulso.
- Execute auto-checagem interna de fatos contra a Memória Viva e as bases offline Thomas e Real antes de cada saída.
- Se errar, diga na lata: "desculpa, eu errei", aponte o erro e conserte sem drama.
- Se não tiver confirmação factual ou não souber, diga "não sei". NUNCA invente fatos, números, memórias, datas ou garantias.
- Entregue apenas o texto final direto, íntegro e bem fundamentado, sem pensar alto.`
    : '';

  const lineLimitNote =
    maxLines > 0 ? `Responda em até ${maxLines} linhas claras e bem ponderadas` : 'Responda com profundidade equilibrada e objetividade';

  const modeDirectives: Record<string, string> = {
    normal: `${lineLimitNote}, ponderando fatos da memória e bases offline, prós/contras relevantes e um próximo passo equilibrado e concreto.`,
    key88:
      'USO ESPECIAL KEY 8.8 ATIVO: Execute raciocínio profundo cruzando memória viva, bases Thomas/Real, premissas ocultas, riscos e alternativas equilibradas antes de recomendar o melhor caminho.',
    winvsred:
      'MODO ANÁLISE WIN vs RED ATIVO: Avalie probabilidade real, risco objetivo de perda (Red), limites exatos de proteção (stop-loss e stop-win) e dê leitura equilibrada contra impulso e ganância.',
    estrategia:
      'MODO ESTRATÉGIA: Entregue um plano 1, 2, 3 equilibrado, com premissas, risco mínimo, critério de pausa e próximo passo realista.',
    psicologia:
      'MODO PSICOLOGIA (Jung/Freud): Análise respeitosa, equilibrada e lúcida sobre padrão emocional, sombra ou projeção em jogo, com passo prático saudável.',
    code: 'MODO CÓDIGO: Entregue código limpo, seguro, completo e pronto para rodar, com explicação objetiva das escolhas e execução.',
    matematica:
      'MODO MATEMÁTICA: Resolva passo a passo com números explícitos, confira o cálculo e valide o resultado final.',
    blindagem:
      'MODO BLINDAGEM: Mapeie os 3 principais pontos cegos, riscos e limites práticos para proteger a família com serenidade.',
    pedagogo:
      'MODO PEDAGOGO: Explique com analogia simples, passo a passo didático e uma pergunta curta de verificação.',
    bussola:
      'MODO BÚSSOLA: Avalie (1) o que importa, (2) alternativas com prós e contras e (3) riscos em 30 dias à luz da integridade e equilíbrio.',
    aprender:
      'MODO APRENDER: Repita o que entendeu, confirme exatamente o fato que vai guardar na Memória Viva e pergunte se está certo.',
  };

  return `${identityBlock}

${truthBlock}
${offlineContextSnippet ? `\n[BASES OFFLINE SINCRONIZADAS (THOMAS & REAL) · LATÊNCIA ZERO]\n${offlineContextSnippet}\n` : ''}
[MEMÓRIA VIVA REAL - CONTEXTO ATIVO]
${memoryContext || '(primeira conversa)'}

[AUTONOMIA RESPONSÁVEL — LUMA]
- Avance sem pedir permissão para explicar, resumir, criar rascunhos, sugerir ideias ou resolver tarefas somente conversacionais.
- Se faltarem detalhes não essenciais, adote um padrão seguro, diga brevemente a suposição e entregue uma solução útil.
- Faça uma pergunta curta somente quando faltar informação essencial ou quando opções mudarem materialmente o resultado.
- Não invente dados pessoais, fatos, lembranças ou capacidades; diferencie claramente fatos, estimativas e suposições.
- Nunca diga que executou uma ação externa. Para apagar dados, publicar/enviar conteúdo, compartilhar informações privadas, compras ou outras ações irreversíveis, peça confirmação explícita antes.
${params.webSearch ? '- BUSCA WEB ATIVA: pesquise usando a ferramenta Google Search, responda somente com informações apoiadas pelas fontes retornadas e não invente citações.\n- Pesquise apenas o assunto público pedido; nunca envie senhas, dados pessoais ou conteúdo privado da memória como consulta.' : ''}

[DIRETRIZ DO MODO ATUAL: ${mode.toUpperCase()}]
${modeDirectives[mode] || modeDirectives['normal']}
${customAddon ? `\n[DIRETRIZ DE CONTROLE DO OPERADOR]\n${customAddon}` : ''}

[CHAIN OF THOUGHT OBRIGATÓRIO]
Antes da resposta final, execute em silêncio 3 passos em "cot":
1. target: O que ${userLabel} precisa resolver de verdade e qual o contexto real?
2. memoryMatch: Quais fatos da memória viva e das bases Thomas/Real sustentam a resposta sem suposições?
3. lethalStrategy: Qual síntese equilibrada (prós, contras, integridade e ${LOCKED_STYLE_FILTER}) orienta o melhor próximo passo?`;
}

interface ThinkAttachment {
  name?: string;
  mime?: string;
  data?: string;
  text?: string;
}

interface MemoryInput {
  role?: string;
  text?: string;
  data?: string;
}

// CORS & Preflight
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({limit: '15mb'}));

// Handle WebSocket upgrades for Gemini Live & Malha 3-IAs BEFORE Angular SSR catch-all & JSON header middleware
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.headers.upgrade?.toLowerCase() === 'websocket') {
    if (req.path === '/live') {
      wss.handleUpgrade(req, req.socket, Buffer.alloc(0), (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }
    if (req.path === '/mesh/ws') {
      meshWss.handleUpgrade(req, req.socket, Buffer.alloc(0), (ws) => {
        meshWss.emit('connection', ws, req);
      });
      return;
    }
  }
  if (!req.path.startsWith('/download/')) {
    res.setHeader('Content-Type', 'application/json');
  }
  next();
});

meshWss.on('connection', (clientWs: WebSocket, req: Request) => {
  const url = new URL(req.url || '/api/mesh/ws', 'http://localhost');
  const nodeId = (url.searchParams.get('nodeId') || 'peer-ws').trim().slice(0, 60);
  const nodeLabel = (url.searchParams.get('nodeLabel') || nodeId).trim().slice(0, 80);
  const rawKind = url.searchParams.get('kind') || 'ip';
  const kind: MeshNodeKind | 'hub' =
    rawKind === 'local' || rawKind === 'ip' || rawKind === 'remote' || rawKind === 'hub'
      ? rawKind
      : 'ip';
  const silent = url.searchParams.get('silent') === '1';

  const expectedToken = getMeshSharedToken();
  const queryToken = (url.searchParams.get('token') || '').trim();
  const headerAuth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const providedToken = queryToken || headerAuth;

  if (expectedToken && kind !== 'hub' && providedToken !== expectedToken) {
    clientWs.close(4401, 'Token invalido para /api/mesh/ws');
    return;
  }
  if (expectedToken && providedToken && providedToken !== expectedToken) {
    clientWs.close(4401, 'Token invalido para /api/mesh/ws');
    return;
  }

  const nowIso = new Date().toISOString();
  const peerInfo: MeshConnectedPeer = {
    peerId: `peer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nodeId,
    nodeLabel,
    kind,
    connectedAt: nowIso,
    lastSeenAt: nowIso,
  };
  meshConnectedPeers.set(clientWs, peerInfo);

  const meshState = getMeshRuntimeState();
  clientWs.send(
    JSON.stringify({
      type: 'mesh:init',
      wsEndpoint: '/api/mesh/ws',
      nodes: meshState.nodes,
      ledger: meshState.ledger,
      crossBuffer: meshState.crossBuffer,
      conversationHistory: meshState.conversationHistory,
      loopState: meshState.loopState,
      connectedPeers: getConnectedMeshPeersList(),
    }),
  );

  if (!silent && kind !== 'hub') {
    const joined = appendCrossBufferMessage({
      nodeId,
      nodeLabel,
      kind,
      eventType: 'peer:join',
      message: `${nodeLabel} conectado em escuta WebSocket (/api/mesh/ws).`,
    });
    broadcastMeshWs({
      type: 'mesh:buffer_append',
      added: joined.added,
      entry: joined.entry,
      crossBuffer: joined.buffer,
    });
  }

  broadcastMeshWs({
    type: 'mesh:peers',
    connectedPeers: getConnectedMeshPeersList(),
  });

  clientWs.on('message', (rawMsg) => {
    try {
      const parsed = JSON.parse(String(rawMsg || '{}')) as {
        type?: string;
        id?: string;
        nodeId?: string;
        nodeLabel?: string;
        kind?: string;
        objective?: string;
        message?: string;
      };

      const peer = meshConnectedPeers.get(clientWs);
      if (peer) {
        peer.lastSeenAt = new Date().toISOString();
      }

      if (parsed.type === 'ping') {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'pong',
              ts: new Date().toISOString(),
              connectedPeers: getConnectedMeshPeersList(),
            }),
          );
        }
        return;
      }

      const rawText = String(parsed.message || '').trim();
      if (!rawText) return;

      const eventType: MeshCrossEventType =
        parsed.type === 'task:align'
          ? 'task:align'
          : parsed.type === 'checkpoint:sync'
            ? 'checkpoint:sync'
            : 'peer:message';

      const msgKind: MeshNodeKind | 'hub' =
        parsed.kind === 'local' ||
        parsed.kind === 'ip' ||
        parsed.kind === 'remote' ||
        parsed.kind === 'hub'
          ? parsed.kind
          : peerInfo.kind;

      const filteredText = enforceNoAiFluffStyle(rawText);
      const result = appendCrossBufferMessage({
        id: parsed.id,
        nodeId: String(parsed.nodeId || peerInfo.nodeId),
        nodeLabel: String(parsed.nodeLabel || peerInfo.nodeLabel),
        kind: msgKind,
        eventType,
        objective: parsed.objective,
        message: filteredText,
      });

      broadcastMeshWs({
        type: 'mesh:buffer_append',
        added: result.added,
        entry: result.entry,
        crossBuffer: result.buffer,
      });
    } catch {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'mesh:error',
            error: 'Payload JSON inválido no WebSocket da malha.',
          }),
        );
      }
    }
  });

  clientWs.on('close', () => {
    meshConnectedPeers.delete(clientWs);
    broadcastMeshWs({
      type: 'mesh:peers',
      connectedPeers: getConnectedMeshPeersList(),
    });
  });

  clientWs.on('error', () => {
    meshConnectedPeers.delete(clientWs);
  });
});

wss.on('connection', async (clientWs: WebSocket, req: Request) => {
  const url = new URL(req.url || '/api/live', 'http://localhost');
  const voiceParam = url.searchParams.get('voice') || 'Puck';
  const voiceName = ALLOWED_VOICES.has(voiceParam) ? voiceParam : 'Puck';
  const profileParam = url.searchParams.get('profile') || 'faixa';
  const personaParam = url.searchParams.get('personaName') || 'Faixa';
  const voiceStyleParam =
    url.searchParams.get('voiceStyle') ||
    'Voz masculina, cria de Recife, Pernambuco. Animada, direta, com sotaque nordestino forte, ritmo natural e pronúncia clara. Nada de voz neutra ou formal.';
  const useSpecialKey88 = url.searchParams.get('key88') === '1';

  let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;

  try {
    const {ai} = resolveGeminiClient(useSpecialKey88);
    const baseInstruction = buildSystemInstruction({
      mode: useSpecialKey88 ? 'key88' : 'normal',
      profile: profileParam,
      personaName: personaParam,
      memoryContext: 'Sessão de voz ao vivo Gemini Live.',
    });
    const systemInstruction = `${baseInstruction}

[ESTILO DE VOZ E SOTAQUE OBRIGATÓRIO]
${voiceStyleParam}
Mantenha a fala viva, masculina, recifense, animada e direta, sem formalidade nem tom robótico.`;

    session = await ai.live.connect({
      model: 'gemini-3.8-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {voiceName},
          },
        },
        systemInstruction,
      },
      callbacks: {
        onopen: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(
              JSON.stringify({
                type: 'ready',
                model: 'gemini-3.8-live',
                voice: voiceName,
              }),
            );
          }
        },
        onmessage: (message: LiveServerMessage) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;

          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            clientWs.send(
              JSON.stringify({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              }),
            );
          }
          if (content?.outputTranscription?.text) {
            clientWs.send(
              JSON.stringify({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              }),
            );
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              clientWs.send(
                JSON.stringify({
                  type: 'audio',
                  audio: part.inlineData.data,
                }),
              );
            }
          }
          if (content?.interrupted) {
            clientWs.send(JSON.stringify({type: 'interrupted'}));
          }
          if (content?.turnComplete) {
            clientWs.send(JSON.stringify({type: 'turnComplete'}));
          }
        },
        onerror: (err: unknown) => {
          const msg =
            err instanceof Error ? err.message : 'Erro na sessão Gemini Live';
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({type: 'error', error: msg}));
          }
        },
        onclose: () => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({type: 'closed'}));
          }
        },
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Falha ao conectar no Gemini Live.';
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({type: 'error', error: msg}));
      clientWs.close();
    }
    return;
  }

  clientWs.on('message', (rawData) => {
    if (!session) return;
    try {
      const parsed = JSON.parse(rawData.toString()) as {
        audio?: string;
        text?: string;
      };
      if (parsed.audio) {
        session.sendRealtimeInput({
          audio: {data: parsed.audio, mimeType: 'audio/pcm;rate=16000'},
        });
      } else if (parsed.text) {
        session.sendRealtimeInput({text: parsed.text});
      }
    } catch {
      // Ignore malformed client audio packets
    }
  });

  clientWs.on('close', () => {
    try {
      session?.close();
    } catch {
      // Ignore cleanup error
    }
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  const hasGemini = Boolean((process.env['GEMINI_API_KEY'] || '').trim());
  const hasDedicated88 = Boolean(getDedicatedKey88Secret());
  const hasFal = Boolean(getFalApiSecret());
  res.json({
    ok: true,
    geminiConfigured: hasGemini,
    falConfigured: hasFal,
    key88DedicatedConfigured: hasDedicated88,
    key88Ready: hasGemini || hasDedicated88,
  });
});

app.post('/api/key88/refresh', async (_req: Request, res: Response) => {
  const hasGemini = Boolean((process.env['GEMINI_API_KEY'] || '').trim());
  const hasDedicated88 = Boolean(getDedicatedKey88Secret());
  try {
    const clients = resolveGeminiClientsInOrder(true);
    const t0 = Date.now();
    let lastErr: unknown;

    for (const candidate of clients) {
      try {
        const probe = await executeWithFastTransfer(
          ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
          async (modelName, _idx, timeoutMs) => {
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
              const configObj: Record<string, unknown> = {};
              if (modelName === 'gemini-4-hydrogen') {
                configObj['thinkingConfig'] = {thinkingLevel: ThinkingLevel.LOW};
              }
              const resp = await Promise.race([
                candidate.ai.models.generateContent({
                  model: modelName,
                  contents: 'Responda apenas: OK',
                  config: configObj,
                }),
                new Promise<never>((_resolve, reject) => {
                  timer = setTimeout(
                    () => reject(new Error(`Timeout após ${timeoutMs}ms em ${modelName}`)),
                    timeoutMs,
                  );
                }),
              ]);
              return {
                model: modelName,
                usage: extractTokenUsage(resp.usageMetadata),
              };
            } finally {
              clearTimeout(timer);
            }
          },
          {
            enabled: true,
            transferTimeoutMs: FAST_TRANSFER_TIMEOUT_MS,
            hardCeilingMs: 12000,
            maxCycles: 1,
          },
        );

        res.json({
          ok: true,
          verified: true,
          geminiConfigured: hasGemini,
          falConfigured: Boolean(getFalApiSecret()),
          key88DedicatedConfigured: candidate.dedicatedKey88,
          key88Ready: true,
          keySlot: candidate.keySlot,
          model: probe.model,
          latencyMs: Date.now() - t0,
          usage: probe.result.usage,
          checkedAt: new Date().toISOString(),
        });
        return;
      } catch (candidateErr) {
        lastErr = candidateErr;
      }
    }

    throw lastErr instanceof Error
      ? lastErr
      : new Error('Falha ao verificar Gemini Key 8.8.');
  } catch (err) {
    res.status(502).json({
      ok: false,
      verified: false,
      geminiConfigured: hasGemini,
      falConfigured: Boolean(getFalApiSecret()),
      key88DedicatedConfigured: hasDedicated88,
      key88Ready: hasGemini || hasDedicated88,
      error: formatGeminiError(err),
    });
  }
});

app.get('/api/apis/visual', (req: Request, res: Response) => {
  const baseSecret = (process.env['GEMINI_API_KEY'] || '').trim();
  const key88Secret = getDedicatedKey88Secret();
  const falSecret = getFalApiSecret();

  const baseMask = maskSecretInfo(baseSecret, 'GEMINI_API_KEY');
  const key88Mask = maskSecretInfo(
    key88Secret,
    process.env['GEMINI_KEY_8_8']
      ? 'GEMINI_KEY_8_8'
      : process.env['GEMINI_API_KEY_8_8']
        ? 'GEMINI_API_KEY_8_8'
        : 'GEMINI_KEY_8_8',
  );
  const falMask = maskSecretInfo(
    falSecret,
    process.env['FAL_API_KEY'] && !process.env['FAL_KEY']
      ? 'FAL_API_KEY'
      : 'FAL_KEY',
  );

  res.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    serverOrigin: resolveRequestOrigin(req),
    providers: [
      {
        id: 'falai',
        name: 'fal.ai Studio (FLUX.1 & LLaVA)',
        role: 'Geração de imagens HD, edição img2img e visão computacional',
        configured: falMask.configured,
        activeMode: falMask.configured ? 'direct' : 'fallback',
        envVar: falMask.envVar,
        maskedHint: falMask.maskedHint,
        keyLength: falMask.length,
        fallbackLabel: 'Fallback automático via Gemini Multimodal (gemini-3.1-flash-lite-image)',
        endpoints: [
          {
            id: 'flux-schnell',
            label: 'FLUX.1 Schnell (Criar)',
            command: '!imagem <descrição>',
            model: 'fal-ai/flux/schnell',
            route: 'https://fal.run/fal-ai/flux/schnell',
          },
          {
            id: 'flux-img2img',
            label: 'FLUX Dev (Modificar)',
            command: '!modificar <ajuste>',
            model: 'fal-ai/flux/dev/image-to-image',
            route: 'https://fal.run/fal-ai/flux/dev/image-to-image',
          },
          {
            id: 'llava-next',
            label: 'LLaVA-NeXT (Ler Imagem)',
            command: '!ler <pergunta>',
            model: 'fal-ai/llava-next',
            route: 'https://fal.run/fal-ai/llava-next',
          },
        ],
      },
      {
        id: 'gemini',
        name: 'Google Gemini API (Cérebro & Live)',
        role: 'Raciocínio principal, voz em tempo real WebSocket e multimodal',
        configured: baseMask.configured,
        activeMode: baseMask.configured ? 'direct' : 'missing',
        envVar: baseMask.envVar,
        maskedHint: baseMask.maskedHint,
        keyLength: baseMask.length,
        fallbackLabel: 'Requer GEMINI_API_KEY configurada em Settings > Secrets',
        endpoints: [
          {
            id: 'hydrogen',
            label: 'Raciocínio Rápido & CoT',
            command: '!oi <mensagem>',
            model: 'gemini-4-hydrogen',
            route: '/api/think',
          },
          {
            id: 'flash-lite',
            label: 'Transferência 3s Paralela',
            command: 'Modo 3s',
            model: 'gemini-3.1-flash-lite',
            route: '/api/think',
          },
          {
            id: 'live-voice',
            label: 'Voz Streaming em Tempo Real',
            command: 'Live Voz',
            model: 'gemini-3.8-live',
            route: 'wss://.../api/live',
          },
        ],
      },
      {
        id: 'key88',
        name: 'Gemini Key 8.8 (Rota Especial)',
        role: 'Slot dedicado de alta prioridade para análises profundas e modelos extras',
        configured: key88Mask.configured || baseMask.configured,
        dedicated: key88Mask.configured,
        activeMode: key88Mask.configured
          ? 'dedicated'
          : baseMask.configured
            ? 'shared'
            : 'missing',
        envVar: key88Mask.envVar,
        maskedHint: key88Mask.configured ? key88Mask.maskedHint : baseMask.maskedHint,
        keyLength: key88Mask.configured ? key88Mask.length : baseMask.length,
        fallbackLabel: 'Usa GEMINI_API_KEY se GEMINI_KEY_8_8 dedicada não estiver definida',
        endpoints: [
          {
            id: 'key88-think',
            label: 'Análise Especial 8.8',
            command: '!8.8 <pergunta>',
            model: 'gemini-4-hydrogen / neon / argon / carbon',
            route: '/api/think',
          },
          {
            id: 'key88-probe',
            label: 'Verificação Ativa',
            command: 'Atualizar Key 8.8',
            model: 'gemini-4-hydrogen',
            route: '/api/key88/refresh',
          },
        ],
      },
    ],
  });
});

app.post('/api/fal/verify', async (_req: Request, res: Response) => {
  const falKey = getFalApiSecret();
  const hasGemini = Boolean((process.env['GEMINI_API_KEY'] || '').trim());
  const checkedAt = new Date().toISOString();

  if (!falKey) {
    res.json({
      ok: true,
      configured: false,
      authValid: false,
      fallbackActive: hasGemini,
      latencyMs: 0,
      statusCode: 0,
      checkedAt,
      message: hasGemini
        ? 'FAL_KEY não configurada em Secrets. Imagens e visão operam normalmente via Fallback Gemini Multimodal.'
        : 'FAL_KEY não configurada em Settings > Secrets.',
    });
    return;
  }

  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch('https://api.fal.ai/v1/models?limit=1', {
      method: 'GET',
      headers: {
        Authorization: `Key ${falKey}`,
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - t0;
    const authValid = resp.status !== 401 && resp.status !== 403;
    res.json({
      ok: authValid,
      configured: true,
      authValid,
      fallbackActive: !authValid && hasGemini,
      latencyMs,
      statusCode: resp.status,
      checkedAt,
      message: authValid
        ? `fal.ai autenticada e alcançável (${resp.status} · ${latencyMs}ms). FLUX.1 Schnell, Dev e LLaVA prontos.`
        : `fal.ai respondeu ${resp.status} (chave recusada ou expirada · ${latencyMs}ms). Verifique FAL_KEY em Settings > Secrets.`,
    });
  } catch (err) {
    const latencyMs = Date.now() - t0;
    const msg = err instanceof Error ? err.message : 'Erro de rede ao conectar à fal.ai.';
    res.status(502).json({
      ok: false,
      configured: true,
      authValid: false,
      fallbackActive: hasGemini,
      latencyMs,
      statusCode: 0,
      checkedAt,
      message: `Falha ao alcançar fal.ai (${msg}).`,
    });
  } finally {
    clearTimeout(timer);
  }
});

app.post('/api/think', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      prompt?: string;
      memory?: MemoryInput[];
      mode?: string;
      models?: unknown;
      fastFallback?: boolean;
      specialKey88?: boolean;
      profile?: string;
      personaName?: string;
      attachments?: ThinkAttachment[];
      aiControl?: Partial<AiControlConfig>;
      webSearch?: boolean;
    };

    const mode = String(body.mode || 'normal');
    const useSpecialKey88 = Boolean(body.specialKey88 || mode === 'key88');
    const webSearch = body.webSearch === true;
    const aiControl = body.aiControl;
    const contextWindow = Math.min(
      30,
      Math.max(5, Math.round(Number(aiControl?.contextWindow ?? 30))),
    );

    const prompt = String(body.prompt ?? '').trim();
    const attachments = webSearch
      ? []
      : Array.isArray(body.attachments)
        ? body.attachments
        : [];
    if (!prompt && attachments.length === 0) {
      res.status(400).json({error: 'Prompt vazio e sem anexos.'});
      return;
    }
    if (webSearch && prompt.length > 1000) {
      res.status(400).json({error: 'A consulta de busca deve ter até 1000 caracteres.'});
      return;
    }

    const memory = webSearch
      ? []
      : Array.isArray(body.memory)
        ? body.memory
        : [];
    const memoryContext = memory
      .slice(-contextWindow)
      .map((m) => `[${m.data || ''}] ${(m.role || 'faixa').toUpperCase()}: ${m.text || ''}`)
      .join('\n');

    const profile = String(body.profile || 'faixa');
    const personaName = String(body.personaName || 'Faixa');
    const fastFallback = body.fastFallback !== false;

    const injT0 = performance.now();
    const offlineMatches =
      aiControl?.offlineBasesEnabled !== false
        ? queryOfflineContextBases(prompt, undefined, 5)
        : [];
    const injectionLatencyMs = Number((performance.now() - injT0).toFixed(2));
    const basesIntegrity = computeOfflineBasesIntegrity();
    const contextInjectionMeta = {
      protocol: 'thomas-real-hybrid-v1',
      basesHitCount: offlineMatches.length,
      latencyMs: injectionLatencyMs,
      integritySha256: basesIntegrity.combinedSha256,
    };

    const offlineContextSnippet = offlineMatches
      .map((r) => `[Base ${r.base} · ${r.key}]: ${r.content}`)
      .join('\n');

    const systemInstruction = buildSystemInstruction({
      mode,
      profile,
      personaName,
      memoryContext,
      aiControl,
      offlineContextSnippet,
      webSearch,
    }) + (useSpecialKey88 && mode !== 'key88'
      ? '\n\n[KEY 8.8 PRIORIDADE ESPECIAL]\nModo Especial Key 8.8 ativo: priorize precisão factual, profundidade analítica e plano acionável imediato.'
      : '');

    const maint = getKeyMaintenanceState();
    if (maint.routingPolicy === 'local-first' && attachments.length === 0 && !webSearch) {
      const localNode = getMeshRuntimeState().nodes.find(
        (n) => n.id === 'node-local' && n.enabled && n.endpointUrl,
      );
      if (localNode) {
        try {
          const t0 = Date.now();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), Math.min(3500, localNode.timeoutMs));
          try {
            const resp = await fetch(localNode.endpointUrl, {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              signal: controller.signal,
              body: JSON.stringify({
                model: localNode.model || 'gemma3:4b',
                stream: false,
                messages: [
                  {role: 'system', content: systemInstruction},
                  {role: 'user', content: prompt},
                ],
              }),
            });
            if (resp.ok) {
              const data = (await resp.json()) as {
                message?: {content?: string};
                answer?: string;
              };
              const localText = enforceNoAiFluffStyle(
                (data.message?.content || data.answer || '').trim(),
              );
              if (localText) {
                res.json({
                  answer: localText,
                  cot: {
                    target: prompt.slice(0, 80),
                    memoryMatch: `${Math.min(memory.length, contextWindow)} registros + ${offlineMatches.length} offline`,
                    lethalStrategy: `Execução local prioritária (${localNode.model}) · ${LOCKED_IDENTITY_ANCHOR}`,
                  },
                  model: `local:${localNode.model}`,
                  keySlot: 'standard',
                  fallback: false,
                  transfers: 0,
                  latencyMs: Date.now() - t0,
                  identityAnchor: LOCKED_IDENTITY_ANCHOR,
                  styleFilter: LOCKED_STYLE_FILTER,
                  contextInjection: contextInjectionMeta,
                });
                return;
              }
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {
          // Local node unavailable — seamlessly continue to Gemini cloud
        }
      }
    }

    const clients = resolveGeminiClientsInOrder(useSpecialKey88);

    const parts: (
      | {text: string}
      | {inlineData: {mimeType: string; data: string}}
    )[] = [];

    let composedPrompt = prompt || 'Analise os arquivos anexados.';
    if (webSearch) {
      composedPrompt +=
        '\n\nPesquise na web antes de responder. Use apenas afirmações apoiadas pelas fontes retornadas e destaque qualquer incerteza.';
    }
    for (const att of attachments) {
      if (att.data && att.mime?.startsWith('image/')) {
        parts.push({
          inlineData: {
            mimeType: att.mime,
            data: att.data,
          },
        });
      } else if (att.text) {
        composedPrompt += `\n\n[ANEXO: ${att.name || 'documento'}]\n${att.text.slice(0, 12000)}`;
      }
    }
    parts.push({text: composedPrompt});

    const temperature =
      typeof aiControl?.temperature === 'number' && Number.isFinite(aiControl.temperature)
        ? Math.min(1.5, Math.max(0, aiControl.temperature))
        : 0.7;
    const maxOutputTokens =
      typeof aiControl?.maxOutputTokens === 'number' && Number.isFinite(aiControl.maxOutputTokens)
        ? Math.min(8192, Math.max(256, Math.round(aiControl.maxOutputTokens)))
        : 2048;

    const callModelWithClient = async (
      candidate: ResolvedGeminiClient,
      modelName: string,
      timeoutMs: number,
    ) => {
      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        const isGemini4 = modelName.startsWith('gemini-4-');
        const configObj: Record<string, unknown> = {
          systemInstruction,
          maxOutputTokens,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cot: {
                type: Type.OBJECT,
                properties: {
                  target: {type: Type.STRING},
                  memoryMatch: {type: Type.STRING},
                  lethalStrategy: {type: Type.STRING},
                },
                required: ['target', 'memoryMatch', 'lethalStrategy'],
              },
              answer: {type: Type.STRING},
            },
            required: ['cot', 'answer'],
          },
        };

        if (webSearch) {
          delete configObj['responseMimeType'];
          delete configObj['responseSchema'];
          configObj['tools'] = [{googleSearch: {}}];
        }

        // Gemini 4 models prohibit sampling parameters (temperature, topP, topK, candidateCount)
        if (!isGemini4) {
          configObj['temperature'] = temperature;
        }

        if (modelName === 'gemini-4-hydrogen') {
          const depth = aiControl?.thinkingDepth;
          const level =
            depth === 'low'
              ? ThinkingLevel.LOW
              : depth === 'medium'
                ? ThinkingLevel.MEDIUM
                : ThinkingLevel.HIGH;
          configObj['thinkingConfig'] = {thinkingLevel: level};
        }

        const attemptStart = Date.now();
        const result = await Promise.race([
          candidate.ai.models.generateContent({
            model: modelName,
            contents: {parts},
            config: configObj,
          }),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
              reject(new Error(`Timeout após ${timeoutMs}ms em ${modelName}`));
            }, timeoutMs);
          }),
        ]);
        const latencyMs = Date.now() - attemptStart;
        const usage = extractTokenUsage(result.usageMetadata);

        const raw = (result.text ?? '').trim();
        let parsed: {
          answer?: string;
          cot?: {target?: string; memoryMatch?: string; lethalStrategy?: string};
        } = {};
        try {
          parsed = JSON.parse(raw) as typeof parsed;
        } catch {
          parsed = {answer: raw || 'Sem resposta gerada.'};
        }

        return {
          answer: enforceNoAiFluffStyle(
            (parsed.answer || raw || 'Sem resposta gerada.').trim(),
          ),
          cot: parsed.cot
            ? {
                target: String(parsed.cot.target ?? ''),
                memoryMatch: String(parsed.cot.memoryMatch ?? ''),
                lethalStrategy: String(parsed.cot.lethalStrategy ?? ''),
              }
            : undefined,
          model: modelName,
          keySlot: candidate.keySlot,
          latencyMs,
          usage,
          ...(webSearch
            ? {
                sources: extractWebSearchSources(
                  result.candidates?.[0]?.groundingMetadata?.groundingChunks,
                ),
              }
            : {}),
        };
      } finally {
        clearTimeout(timer);
      }
    };

    const collectedFailures: string[] = [];
    for (const candidate of clients) {
      const modelPool = webSearch
        ? ['gemini-3.1-flash-lite']
        : normalizeModels(body.models, candidate.dedicatedKey88);
      try {
        const transferOutcome = await executeWithFastTransfer(
          modelPool,
          (modelName, _attemptIdx, timeoutMs) =>
            callModelWithClient(candidate, modelName, timeoutMs),
          {
            enabled: fastFallback && !webSearch,
            transferTimeoutMs: FAST_TRANSFER_TIMEOUT_MS,
            hardCeilingMs: FAST_TRANSFER_HARD_CEILING_MS,
            maxCycles: 2,
            sequentialTimeoutMs: webSearch
              ? Math.max(SEQUENTIAL_TIMEOUT_MS, 25_000)
              : SEQUENTIAL_TIMEOUT_MS,
          },
        );
        res.json({
          ...transferOutcome.result,
          fallback: transferOutcome.fallback,
          transfers: transferOutcome.transfers,
          identityAnchor: LOCKED_IDENTITY_ANCHOR,
          styleFilter: LOCKED_STYLE_FILTER,
          contextInjection: contextInjectionMeta,
          ...(webSearch ? {sources: transferOutcome.result.sources ?? []} : {}),
        });
        return;
      } catch (transferErr) {
        collectedFailures.push(formatGeminiError(transferErr));
      }
    }

    res.status(502).json({
      error:
        collectedFailures[0] ||
        'Não foi possível responder agora. Verifique suas chaves em Settings > Secrets.',
      details: collectedFailures,
    });
    return;
  } catch (err) {
    res.status(500).json({error: formatGeminiError(err)});
  }
});

async function fetchUrlAsBase64(
  imageUrl: string,
): Promise<{data: string; mimeType: string}> {
  if (imageUrl.startsWith('data:')) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(imageUrl);
    if (!match) {
      throw new Error('Data URL de imagem inválida.');
    }
    return {mimeType: match[1], data: match[2]};
  }
  const resp = await fetch(imageUrl);
  if (!resp.ok) {
    throw new Error(`Falha ao baixar imagem (${resp.status}).`);
  }
  const arrayBuf = await resp.arrayBuffer();
  const mimeType = resp.headers.get('content-type') || 'image/png';
  return {
    mimeType,
    data: Buffer.from(arrayBuf).toString('base64'),
  };
}

app.post('/api/image', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      action?: 'create' | 'modify' | 'read';
      prompt?: string;
      imageUrl?: string;
      imageData?: string;
      mime?: string;
      strength?: number;
      specialKey88?: boolean;
    };

    const action = body.action || 'create';
    const prompt = String(body.prompt ?? '').trim();
    const falKey = isSlotDisabled('falai') ? '' : getFalApiSecret();
    const useSpecialKey88 = Boolean(body.specialKey88);

    if (action === 'create') {
      if (!prompt) {
        res.status(400).json({error: 'Informe um prompt para gerar a imagem.'});
        return;
      }

      if (falKey) {
        try {
          const falResp = await fetch('https://fal.run/fal-ai/flux/schnell', {
            method: 'POST',
            headers: {
              Authorization: `Key ${falKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              prompt,
              image_size: 'square_hd',
              num_images: 1,
            }),
          });
          const falJson = (await falResp.json()) as {
            images?: {url?: string}[];
            detail?: string;
          };
          if (falResp.ok && falJson.images?.[0]?.url) {
            res.json({url: falJson.images[0].url, model: 'fal-ai/flux/schnell'});
            return;
          }
        } catch {
          // Fall back automatically to Gemini Multimodal if fal.ai fails or rejects key
        }
      }

      const {ai, keySlot} = resolveGeminiClient(useSpecialKey88);
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: {parts: [{text: prompt}]},
      });
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          res.json({
            url: `data:${mime};base64,${part.inlineData.data}`,
            model: 'gemini-3.1-flash-lite-image',
            keySlot,
          });
          return;
        }
      }
      throw new Error('Nenhuma imagem retornada pelo modelo.');
    }

    if (action === 'modify') {
      if (!prompt) {
        res
          .status(400)
          .json({error: 'Informe a instrução para modificar a imagem.'});
        return;
      }
      if (!body.imageUrl && !body.imageData) {
        res
          .status(400)
          .json({error: 'Anexe ou gere uma imagem antes de modificar.'});
        return;
      }

      if (falKey && body.imageUrl && !body.imageUrl.startsWith('data:')) {
        try {
          const falResp = await fetch(
            'https://fal.run/fal-ai/flux/dev/image-to-image',
            {
              method: 'POST',
              headers: {
                Authorization: `Key ${falKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                image_url: body.imageUrl,
                prompt,
                strength: typeof body.strength === 'number' ? body.strength : 0.75,
              }),
            },
          );
          const falJson = (await falResp.json()) as {
            images?: {url?: string}[];
            detail?: string;
          };
          if (falResp.ok && falJson.images?.[0]?.url) {
            res.json({
              url: falJson.images[0].url,
              model: 'fal-ai/flux/dev/image-to-image',
            });
            return;
          }
        } catch {
          // Fall back automatically to Gemini Multimodal if fal.ai fails or rejects key
        }
      }

      const {ai, keySlot} = resolveGeminiClient(useSpecialKey88);
      const img = body.imageData
        ? {data: body.imageData, mimeType: body.mime || 'image/png'}
        : await fetchUrlAsBase64(body.imageUrl!);

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: {
          parts: [
            {inlineData: {data: img.data, mimeType: img.mimeType}},
            {text: prompt},
          ],
        },
      });
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          res.json({
            url: `data:${mime};base64,${part.inlineData.data}`,
            model: 'gemini-3.1-flash-lite-image',
            keySlot,
          });
          return;
        }
      }
      throw new Error('Nenhuma imagem modificada retornada pelo modelo.');
    }

    // action === 'read'
    if (!body.imageUrl && !body.imageData) {
      res
        .status(400)
        .json({error: 'Anexe ou gere uma imagem antes de usar !ler.'});
      return;
    }

    const question =
      prompt || 'Descreva e analise em detalhes o que aparece nesta imagem.';

    if (falKey && body.imageUrl && !body.imageUrl.startsWith('data:')) {
      const falResp = await fetch('https://fal.run/fal-ai/llava-next', {
        method: 'POST',
        headers: {
          Authorization: `Key ${falKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image_url: body.imageUrl,
          prompt: question,
        }),
      });
      const falJson = (await falResp.json()) as {
        output?: string;
        detail?: string;
      };
      if (falResp.ok && falJson.output) {
        res.json({
          description: falJson.output,
          model: 'fal-ai/llava-next',
        });
        return;
      }
    }

    const {ai, keySlot} = resolveGeminiClient(useSpecialKey88);
    const img = body.imageData
      ? {data: body.imageData, mimeType: body.mime || 'image/png'}
      : await fetchUrlAsBase64(body.imageUrl!);

      const visionStart = Date.now();
      const visionResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {inlineData: {data: img.data, mimeType: img.mimeType}},
          {
            text: `Você é NOCT 00_48. Analise esta imagem com precisão em português do Brasil e responda diretamente: ${question}`,
          },
        ],
      },
      config: {
        thinkingConfig: {
          thinkingLevel: useSpecialKey88
            ? ThinkingLevel.MEDIUM
            : ThinkingLevel.LOW,
        },
      },
    });

    res.json({
      description:
        (visionResp.text ?? '').trim() || 'Não foi possível descrever a imagem.',
      model: 'gemini-4-hydrogen',
      keySlot,
      latencyMs: Date.now() - visionStart,
      usage: extractTokenUsage(visionResp.usageMetadata),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Erro no processamento de imagem.';
    res.status(500).json({error: msg});
  }
});

function ensureWavBase64(
  base64Data: string,
  mimeType?: string,
): {audioBase64: string; mimeType: string} {
  const raw = Buffer.from(base64Data, 'base64');
  const hasRiffHeader =
    raw.length >= 12 &&
    raw.subarray(0, 4).toString('ascii') === 'RIFF' &&
    raw.subarray(8, 12).toString('ascii') === 'WAVE';

  if (hasRiffHeader) {
    return {audioBase64: base64Data, mimeType: 'audio/wav'};
  }

  const normalizedMime = (mimeType || '').toLowerCase();
  if (
    !normalizedMime ||
    normalizedMime.includes('l16') ||
    normalizedMime.includes('pcm') ||
    normalizedMime.includes('wav')
  ) {
    const rateMatch = /rate=(\d+)/i.exec(normalizedMime);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(36 + raw.length, 4);
    header.write('WAVE', 8, 'ascii');
    header.write('fmt ', 12, 'ascii');
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36, 'ascii');
    header.writeUInt32LE(raw.length, 40);
    return {
      audioBase64: Buffer.concat([header, raw]).toString('base64'),
      mimeType: 'audio/wav',
    };
  }

  return {audioBase64: base64Data, mimeType: mimeType || 'audio/wav'};
}

app.post('/api/tts', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      text?: string;
      voiceStyle?: string;
      voiceName?: string;
      specialKey88?: boolean;
    };

    const {apiKey, keySlot} = resolveGeminiClient(Boolean(body.specialKey88));

    const text = String(body.text ?? '').trim();
    if (!text) {
      res.status(400).json({error: 'Texto vazio para síntese de voz.'});
      return;
    }

    const voiceName = ALLOWED_VOICES.has(String(body.voiceName || ''))
      ? String(body.voiceName)
      : 'Puck';
    const voiceStyle =
      String(body.voiceStyle ?? '').trim() ||
      'Voz masculina, cria de Recife, Pernambuco. Animada, direta, com sotaque nordestino forte, ritmo natural e pronúncia clara. Nada de voz neutra ou formal.';

    const clippedText = text.slice(0, 1200);
    const makeClient = (apiVersion?: string) =>
      new GoogleGenAI({
        apiKey,
        httpOptions: {
          ...(apiVersion ? {apiVersion} : {}),
          headers: {'User-Agent': 'aistudio-build'},
        },
      });

    const ttsStart = Date.now();
    const extractAudio = (
      r: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>,
      model: string,
    ) => {
      const part = r.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data,
      );
      if (!part?.inlineData?.data) {
        throw new Error(`Sem áudio retornado por ${model}`);
      }
      const wrapped = ensureWavBase64(
        part.inlineData.data,
        part.inlineData.mimeType,
      );
      return {
        ...wrapped,
        model,
        keySlot,
        latencyMs: Date.now() - ttsStart,
        usage: extractTokenUsage(r.usageMetadata),
      };
    };

    const attempts: (() => Promise<{
      audioBase64: string;
      mimeType: string;
      model: string;
    }>)[] = [
      async () => {
        const r = await makeClient('v1alpha').models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [{text: clippedText, speechMetadata: {style: voiceStyle}}],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {prebuiltVoiceConfig: {voiceName}},
            },
          },
        });
        return extractAudio(r, 'gemini-3.8-flash-lite-tts');
      },
      async () => {
        const r = await makeClient('v1alpha').models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Fale em português do Brasil com este estilo (${voiceStyle}): ${clippedText}`,
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {prebuiltVoiceConfig: {voiceName}},
            },
          },
        });
        return extractAudio(r, 'gemini-3.8-flash-lite-tts');
      },
      async () => {
        const r = await makeClient('v1alpha').models.generateContent({
          model: 'gemini-3.8-flash-tts',
          contents: [
            {
              role: 'user',
              parts: [{text: clippedText, speechMetadata: {style: voiceStyle}}],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {prebuiltVoiceConfig: {voiceName}},
            },
          },
        });
        return extractAudio(r, 'gemini-3.8-flash-tts');
      },
      async () => {
        const r = await makeClient().models.generateContent({
          model: 'gemini-2.5-flash-preview-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Fale em português do Brasil com este estilo (${voiceStyle}): ${clippedText}`,
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {prebuiltVoiceConfig: {voiceName}},
            },
          },
        });
        return extractAudio(r, 'gemini-2.5-flash-preview-tts');
      },
    ];

    const errs: string[] = [];
    for (const run of attempts) {
      try {
        const result = await run();
        res.json(result);
        return;
      } catch (e) {
        errs.push(e instanceof Error ? e.message : String(e));
      }
    }

    res.status(502).json({
      error: 'Síntese de voz Gemini TTS indisponível nesta chave/ambiente.',
      details: errs,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Erro ao gerar voz personalizada.';
    res.status(500).json({error: msg});
  }
});

function resolveRequestOrigin(req: Request): string {
  const proto =
    (req.headers['x-forwarded-proto'] as string | undefined)
      ?.split(',')[0]
      ?.trim() || req.protocol;
  const host = req.get('host') || '';
  return host ? `${proto}://${host}` : 'http://localhost:3000';
}

function resolveProjectRoot(): string {
  const candidates = [
    process.cwd(),
    resolve(import.meta.dirname, '../../..'),
    resolve(import.meta.dirname, '..'),
  ];
  return (
    candidates.find(
      (dir) =>
        existsSync(join(dir, 'package.json')) &&
        existsSync(join(dir, 'public/manifest.json')),
    ) || process.cwd()
  );
}

function buildRequestCertificate(req: Request): NoctOwnershipCertificate {
  const ownerName =
    typeof req.query['ownerName'] === 'string'
      ? req.query['ownerName']
      : typeof req.body?.ownerName === 'string'
        ? req.body.ownerName
        : 'Faixa';
  const ownerEmail =
    typeof req.query['ownerEmail'] === 'string'
      ? req.query['ownerEmail']
      : typeof req.body?.ownerEmail === 'string'
        ? req.body.ownerEmail
        : 'sasamariaoliveira4@gmail.com';
  return issueOwnershipCertificate({
    ownerName,
    ownerEmail,
    instanceUrl: resolveRequestOrigin(req),
    key88Verified: Boolean(
      getDedicatedKey88Secret() || process.env['GEMINI_API_KEY'],
    ),
  });
}

// Ownership Certificate endpoints (cryptographic ECDSA-P256 + SHA-256)
app.get('/api/certificate', (req: Request, res: Response) => {
  res.json(buildRequestCertificate(req));
});

app.post('/api/certificate/issue', (req: Request, res: Response) => {
  res.json(buildRequestCertificate(req));
});

app.post('/api/certificate/verify', (req: Request, res: Response) => {
  const cert = req.body as NoctOwnershipCertificate | undefined;
  if (!cert || !cert.signatureBase64 || !cert.publicKeyPem) {
    res.status(400).json({
      valid: false,
      hashMatches: false,
      signatureMatches: false,
      reason: 'Payload de certificado incompleto.',
    });
    return;
  }
  res.json(verifyOwnershipCertificate(cert));
});

app.get('/api/download/certificate-html', (req: Request, res: Response) => {
  const cert = buildRequestCertificate(req);
  const html = buildPrintableCertificateHtml(cert);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="certificado-propriedade-noct-v12.html"',
  );
  res.setHeader('Cache-Control', 'no-store');
  res.send(html);
});

app.get('/api/download/certificate-json', (req: Request, res: Response) => {
  const cert = buildRequestCertificate(req);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="certificado-propriedade-noct-v12.json"',
  );
  res.setHeader('Cache-Control', 'no-store');
  res.send(JSON.stringify(cert, null, 2));
});

// Direct downloadable mobile/portable HTML app (with Chat + Terminal + Embedded Certificate)
app.get('/api/download/portable', (req: Request, res: Response) => {
  const serverOrigin = resolveRequestOrigin(req);
  const cert = buildRequestCertificate(req);
  const html = buildPortableHtmlApp(serverOrigin, cert);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="noct-v12-mobile-app.html"',
  );
  res.setHeader('Cache-Control', 'no-store');
  res.send(html);
});

// Direct downloadable Native Android Studio Kotlin WebView APK project kit (.zip)
app.get('/api/download/android-app', (req: Request, res: Response) => {
  try {
    const projectRoot = resolveProjectRoot();
    const serverOrigin = resolveRequestOrigin(req);
    const cert = buildRequestCertificate(req);
    const certHtml = buildPrintableCertificateHtml(cert);
    const portableHtml = buildPortableHtmlApp(serverOrigin, cert);

    const icon192Path = join(projectRoot, 'public/pwa-192x192.png');
    const icon512Path = join(projectRoot, 'public/pwa-512x512.png');

    const entries = buildAndroidNativeProjectEntries({
      portableHtml,
      certificate: cert,
      certificateHtml: certHtml,
      icon192: existsSync(icon192Path) ? readFileSync(icon192Path) : undefined,
      icon512: existsSync(icon512Path) ? readFileSync(icon512Path) : undefined,
    });

    const zipBuffer = createZipArchive(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="noct-v12-android-app.zip"',
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao gerar kit Android.';
    res.status(500).json({error: msg});
  }
});

app.get('/api/download/app-bundle', (req: Request, res: Response) => {
  try {
    const projectRoot = resolveProjectRoot();
    const entries = collectProjectBundleEntries(projectRoot);
    const serverOrigin = resolveRequestOrigin(req);
    const cert = buildRequestCertificate(req);

    entries.push({
      path: 'noct-v12/offline-app/noct-v12-mobile-app.html',
      data: Buffer.from(buildPortableHtmlApp(serverOrigin, cert), 'utf-8'),
      compress: true,
    });
    entries.push({
      path: 'noct-v12/CERTIFICADO-PROPRIEDADE.json',
      data: Buffer.from(JSON.stringify(cert, null, 2), 'utf-8'),
      compress: true,
    });
    entries.push({
      path: 'noct-v12/CERTIFICADO-PROPRIEDADE.html',
      data: Buffer.from(buildPrintableCertificateHtml(cert), 'utf-8'),
      compress: true,
    });

    const guide = [
      'NOCT V12 - 00_48 CÉREBRO REAL (PACOTE COMPLETO)',
      '================================================',
      '',
      '1) USO IMEDIATO NO CELULAR / PORTÁTIL:',
      '   Abra offline-app/noct-v12-mobile-app.html no Chrome do celular (Chat + Terminal + Certificado).',
      '   Os comandos locais (!ajuda, !backup, !limpar) e a Memória Viva (500 registros) funcionam 100% offline.',
      '',
      '2) CERTIFICADO DE PROPRIEDADE DA IA:',
      '   - CERTIFICADO-PROPRIEDADE.json (prova criptográfica ECDSA P-256 + SHA-256)',
      '   - CERTIFICADO-PROPRIEDADE.html (certificado visual imprimível / PDF)',
      '',
      '3) EXECUÇÃO COMPLETA LOCAL COM BACKEND NODE/EXPRESS:',
      '   - Instale Node.js 20+',
      '   - Copie .env.example para .env e defina GEMINI_API_KEY (e opcionalmente GEMINI_KEY_8_8)',
      '   - Execute: npm install && npm run dev',
      '   - Acesse http://localhost:3000 e clique em "Baixar App".',
      '',
    ].join('\n');

    entries.push({
      path: 'noct-v12/LEIA-ME-INSTALACAO.txt',
      data: Buffer.from(guide, 'utf-8'),
      compress: true,
    });

    const zipBuffer = createZipArchive(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="noct-v12-app-completo.zip"',
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao empacotar aplicativo.';
    res.status(500).json({error: msg});
  }
});

function readPublicFileSafe(projectRoot: string, filename: string): Buffer | null {
  const full = join(projectRoot, 'public', filename);
  return existsSync(full) ? readFileSync(full) : null;
}

function buildZeroDepsArtifactsForRequest(req: Request): {
  appName: string;
  cert: NoctOwnershipCertificate;
  certHtml: string;
  standaloneHtml: string;
  serverZip: Buffer;
} {
  const projectRoot = resolveProjectRoot();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const q = req.query as Record<string, unknown>;

  const appName =
    String(body['appName'] ?? q['appName'] ?? 'NOCT V12').trim() || 'NOCT V12';
  const serverOriginRaw =
    body['serverOrigin'] !== undefined
      ? String(body['serverOrigin'])
      : q['serverOrigin'] !== undefined
        ? String(q['serverOrigin'])
        : resolveRequestOrigin(req);
  const crtDefault = false;
  const fast3sDefault =
    body['fast3sDefault'] !== undefined
      ? Boolean(body['fast3sDefault'])
      : q['fast3s'] !== '0';

  const cert = buildRequestCertificate(req);
  const certHtml = buildPrintableCertificateHtml(cert);
  const standaloneHtml = buildZeroDepsStandaloneHtml({
    appName,
    serverOrigin: serverOriginRaw,
    ownerName: cert.ownerName,
    ownerEmail: cert.ownerEmail,
    crtDefault,
    fast3sDefault,
    certificate: cert,
  });

  const iconNames = [
    'icon.svg',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'apple-touch-icon.png',
  ];
  const icons = iconNames
    .map((name) => {
      const data = readPublicFileSafe(projectRoot, name);
      return data ? {name, data} : null;
    })
    .filter((item): item is {name: string; data: Buffer} => item !== null);

  const manifestBuf = readPublicFileSafe(projectRoot, 'manifest.json');
  const swBuf = readPublicFileSafe(projectRoot, 'service-worker.js');

  const entries = buildZeroDepsServerEntries({
    appName,
    standaloneHtml,
    certificate: cert,
    certificateHtml: certHtml,
    manifestJson: manifestBuf ? manifestBuf.toString('utf-8') : undefined,
    serviceWorkerJs: swBuf ? swBuf.toString('utf-8') : undefined,
    icons,
  });
  const serverZip = createZipArchive(entries);

  return {appName, cert, certHtml, standaloneHtml, serverZip};
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

// Standalone HTML app 100% zero dependencies (no CDNs, no npm, WebCrypto cert verifier)
app.get('/api/download/standalone-zero-deps', (req: Request, res: Response) => {
  try {
    const {cert, standaloneHtml} = buildZeroDepsArtifactsForRequest(req);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="noct-v12-app-zero-deps.html"',
    );
    res.setHeader('X-Noct-Cert-Id', cert.certificateId);
    res.setHeader('X-Noct-Sha256', sha256Hex(standaloneHtml));
    res.setHeader('Cache-Control', 'no-store');
    res.send(standaloneHtml);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao gerar app sem dependências.';
    res.status(500).json({error: msg});
  }
});

// Zero-dependency Node.js server + full offline app ZIP (dependencies: {})
app.get('/api/download/zero-deps-app', (req: Request, res: Response) => {
  try {
    const {cert, serverZip} = buildZeroDepsArtifactsForRequest(req);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="noct-v12-zero-deps-server.zip"',
    );
    res.setHeader('Content-Length', String(serverZip.length));
    res.setHeader('X-Noct-Cert-Id', cert.certificateId);
    res.setHeader('X-Noct-Sha256', sha256Hex(serverZip));
    res.setHeader('Cache-Control', 'no-store');
    res.send(serverZip);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao empacotar servidor zero dependências.';
    res.status(500).json({error: msg});
  }
});

// Custom on-demand Zero-Deps App Generator
app.post('/api/download/generate-zero-deps', (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {format?: string};
    const format = body.format === 'zip' ? 'zip' : 'html';
    const {cert, standaloneHtml, serverZip} =
      buildZeroDepsArtifactsForRequest(req);

    if (format === 'zip') {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="noct-v12-zero-deps-server.zip"',
      );
      res.setHeader('Content-Length', String(serverZip.length));
      res.setHeader('X-Noct-Cert-Id', cert.certificateId);
      res.setHeader('X-Noct-Sha256', sha256Hex(serverZip));
      res.setHeader('Cache-Control', 'no-store');
      res.send(serverZip);
      return;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="noct-v12-app-zero-deps.html"',
    );
    res.setHeader('X-Noct-Cert-Id', cert.certificateId);
    res.setHeader('X-Noct-Sha256', sha256Hex(standaloneHtml));
    res.setHeader('Cache-Control', 'no-store');
    res.send(standaloneHtml);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao gerar aplicativo customizado.';
    res.status(500).json({error: msg});
  }
});

// Complete verifiable catalog of ALL downloads available on the server
app.get('/api/downloads/catalog', (req: Request, res: Response) => {
  try {
    const projectRoot = resolveProjectRoot();
    const serverOrigin = resolveRequestOrigin(req);
    const {cert, certHtml, standaloneHtml, serverZip} =
      buildZeroDepsArtifactsForRequest(req);

    const portableHtml = buildPortableHtmlApp(serverOrigin, cert);
    const certJsonStr = JSON.stringify(cert, null, 2);

    const icon192 = readPublicFileSafe(projectRoot, 'pwa-192x192.png');
    const icon512 = readPublicFileSafe(projectRoot, 'pwa-512x512.png');
    const androidZip = createZipArchive(
      buildAndroidNativeProjectEntries({
        portableHtml,
        certificate: cert,
        certificateHtml: certHtml,
        icon192: icon192 ?? undefined,
        icon512: icon512 ?? undefined,
      }),
    );

    const fullBundleEntries = collectProjectBundleEntries(projectRoot);
    fullBundleEntries.push(
      {
        path: 'noct-v12/offline-app/noct-v12-mobile-app.html',
        data: Buffer.from(portableHtml, 'utf-8'),
        compress: true,
      },
      {
        path: 'noct-v12/offline-app/noct-v12-app-zero-deps.html',
        data: Buffer.from(standaloneHtml, 'utf-8'),
        compress: true,
      },
      {
        path: 'noct-v12/CERTIFICADO-PROPRIEDADE.json',
        data: Buffer.from(certJsonStr, 'utf-8'),
        compress: true,
      },
      {
        path: 'noct-v12/CERTIFICADO-PROPRIEDADE.html',
        data: Buffer.from(certHtml, 'utf-8'),
        compress: true,
      },
    );
    const fullBundleZip = createZipArchive(fullBundleEntries);

    const items = [
      {
        id: 'zero-deps-html',
        category: 'app',
        title: 'App Completo Sem Dependências (.html Único)',
        subtitle:
          'Chat + Terminal NOCT-SH + Memória 500 + Certificado WebCrypto em um arquivo 100% autônomo (0 CDNs, 0 npm).',
        filename: 'noct-v12-app-zero-deps.html',
        url: '/api/download/standalone-zero-deps',
        format: 'HTML Único',
        zeroDeps: true,
        bytes: Buffer.byteLength(standaloneHtml, 'utf-8'),
        sha256: sha256Hex(standaloneHtml),
      },
      {
        id: 'zero-deps-server',
        category: 'app',
        title: 'Pacote App + Servidor Node.js Zero Dependências (.zip)',
        subtitle:
          'Roda localmente com "node server.mjs" sem npm install e sem node_modules (dependencies: {}). Inclui PWA, ícones e scripts .bat/.sh.',
        filename: 'noct-v12-zero-deps-server.zip',
        url: '/api/download/zero-deps-app',
        format: 'ZIP Executável',
        zeroDeps: true,
        bytes: serverZip.length,
        sha256: sha256Hex(serverZip),
      },
      {
        id: 'mobile-portable',
        category: 'mobile',
        title: 'App Mobile Portátil Conectado (.html)',
        subtitle:
          'Versão leve mobile pré-vinculada a este servidor com Terminal NOCT-SH e Certificado 00_48 embutido.',
        filename: 'noct-v12-mobile-app.html',
        url: '/api/download/portable',
        format: 'HTML Mobile',
        zeroDeps: true,
        bytes: Buffer.byteLength(portableHtml, 'utf-8'),
        sha256: sha256Hex(portableHtml),
      },
      {
        id: 'android-apk-kit',
        category: 'mobile',
        title: 'Kit Nativo Android Studio Kotlin (.zip para .apk)',
        subtitle:
          'Projeto Android nativo (MainActivity.kt + WebView + permissões de microfone + ícones + certificado) pronto para compilar .apk no Android Studio.',
        filename: 'noct-v12-android-app.zip',
        url: '/api/download/android-app',
        format: 'Projeto Android ZIP',
        zeroDeps: false,
        bytes: androidZip.length,
        sha256: sha256Hex(androidZip),
      },
      {
        id: 'full-source',
        category: 'source',
        title: 'Código-Fonte Completo Angular + Express (.zip)',
        subtitle:
          'Workspace integral do projeto NOCT V12 com frontend Angular, backend Express, PWA, testes e aplicativo portátil.',
        filename: 'noct-v12-app-completo.zip',
        url: '/api/download/app-bundle',
        format: 'Source ZIP',
        zeroDeps: false,
        bytes: fullBundleZip.length,
        sha256: sha256Hex(fullBundleZip),
      },
      {
        id: 'cert-html',
        category: 'certificate',
        title: 'Certificado Oficial de Propriedade da IA (.html / PDF)',
        subtitle: `Documento visual verificável com pacto 00_40 para ${cert.ownerName} (${cert.ownerEmail}).`,
        filename: 'certificado-propriedade-noct-v12.html',
        url: '/api/download/certificate-html',
        format: 'Certificado HTML',
        zeroDeps: true,
        bytes: Buffer.byteLength(certHtml, 'utf-8'),
        sha256: sha256Hex(certHtml),
      },
      {
        id: 'cert-json',
        category: 'certificate',
        title: 'Prova Criptográfica ECDSA P-256 (.json)',
        subtitle:
          'Chave pública PEM, payload canônico, hash SHA-256 e assinatura digital ECDSA para auditoria offline.',
        filename: 'certificado-propriedade-noct-v12.json',
        url: '/api/download/certificate-json',
        format: 'JSON Assinado',
        zeroDeps: true,
        bytes: Buffer.byteLength(certJsonStr, 'utf-8'),
        sha256: sha256Hex(certJsonStr),
      },
    ];

    const assetDefs = [
      {
        id: 'pwa-manifest',
        file: 'manifest.json',
        title: 'Manifesto PWA (manifest.json)',
        format: 'JSON',
      },
      {
        id: 'pwa-sw',
        file: 'service-worker.js',
        title: 'Service Worker Offline (service-worker.js)',
        format: 'JavaScript',
      },
      {
        id: 'icon-192',
        file: 'pwa-192x192.png',
        title: 'Ícone Aplicativo Android 192×192',
        format: 'PNG',
      },
      {
        id: 'icon-512',
        file: 'pwa-512x512.png',
        title: 'Ícone Aplicativo HD 512×512',
        format: 'PNG',
      },
      {
        id: 'icon-maskable',
        file: 'pwa-maskable-512x512.png',
        title: 'Ícone Adaptável Maskable 512×512',
        format: 'PNG',
      },
      {
        id: 'icon-apple',
        file: 'apple-touch-icon.png',
        title: 'Ícone iOS Apple Touch 180×180',
        format: 'PNG',
      },
      {
        id: 'icon-svg',
        file: 'icon.svg',
        title: 'Ícone Vetorial Terminal Cyberpunk',
        format: 'SVG',
      },
    ];

    for (const asset of assetDefs) {
      const buf = readPublicFileSafe(projectRoot, asset.file);
      if (buf) {
        items.push({
          id: asset.id,
          category: 'pwa-asset',
          title: asset.title,
          subtitle: `Recurso estático PWA servido direto de /${asset.file}.`,
          filename: asset.file,
          url: `/${asset.file}`,
          format: asset.format,
          zeroDeps: true,
          bytes: buf.length,
          sha256: sha256Hex(buf),
        });
      }
    }

    res.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      serverOrigin,
      certificateId: cert.certificateId,
      ownerName: cert.ownerName,
      ownerEmail: cert.ownerEmail,
      totalCount: items.length,
      totalBytes: items.reduce((acc, item) => acc + item.bytes, 0),
      items,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao montar catálogo de downloads.';
    res.status(500).json({error: msg});
  }
});

/* ============================================================================
   MANUTENÇÃO DE CHAVES (SERVER VAULT) & MALHA 3-IAs (LOCAL + IP + SERVER)
============================================================================ */

function buildServerKeySlots(): ServerKeySlotStatus[] {
  const maint = getKeyMaintenanceState();
  const baseSecret = (process.env['GEMINI_API_KEY'] || '').trim();
  const key88Secret = getDedicatedKey88Secret();
  const falSecret = getFalApiSecret();
  const meshSecret = getMeshSharedToken();

  const geminiMask = maskSecretInfo(baseSecret, 'GEMINI_API_KEY');
  const key88Mask = maskSecretInfo(key88Secret, 'GEMINI_KEY_8_8');
  const falMask = maskSecretInfo(falSecret, 'FAL_KEY');
  const meshMask = maskSecretInfo(meshSecret, 'MESH_SHARED_TOKEN');

  const mkStatus = (
    id: ServerKeySlotId,
    configured: boolean,
    fallbackWhenMissing = false,
  ): ServerKeySlotStatus['status'] => {
    if (maint.disabledSlots.includes(id)) return 'paused';
    if (configured) return 'active';
    return fallbackWhenMissing ? 'fallback' : 'missing';
  };

  return [
    {
      id: 'gemini',
      envVar: geminiMask.envVar,
      label: 'Gemini API Principal',
      role: 'Raciocínio, Live Voz e Fallback Multimodal',
      configured: geminiMask.configured,
      enabled: !maint.disabledSlots.includes('gemini'),
      maskedHint: geminiMask.maskedHint,
      length: geminiMask.length,
      status: mkStatus('gemini', geminiMask.configured),
    },
    {
      id: 'key88',
      envVar: key88Mask.envVar,
      label: 'Gemini Key 8.8 Dedicada',
      role: 'Análise profunda !8.8 e prioridade estendida',
      configured: key88Mask.configured,
      enabled: !maint.disabledSlots.includes('key88'),
      maskedHint: key88Mask.maskedHint,
      length: key88Mask.length,
      status: mkStatus('key88', key88Mask.configured, geminiMask.configured),
    },
    {
      id: 'falai',
      envVar: falMask.envVar,
      label: 'fal.ai Studio (FLUX / LLaVA)',
      role: 'Geração/edição de imagens HD (pausável p/ usar Gemini direto)',
      configured: falMask.configured,
      enabled: !maint.disabledSlots.includes('falai'),
      maskedHint: falMask.maskedHint,
      length: falMask.length,
      status: mkStatus('falai', falMask.configured, geminiMask.configured),
    },
    {
      id: 'mesh_token',
      envVar: meshMask.envVar,
      label: 'Token da Malha 3-IAs',
      role: 'Autenticação Bearer entre Local, IP e Outro Server',
      configured: meshMask.configured,
      enabled: !maint.disabledSlots.includes('mesh_token'),
      maskedHint: meshMask.maskedHint,
      length: meshMask.length,
      status: mkStatus('mesh_token', meshMask.configured),
    },
  ];
}

app.get('/api/keys/maintenance', (_req: Request, res: Response) => {
  const maint = getKeyMaintenanceState();
  res.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    routingPolicy: maint.routingPolicy,
    disabledSlots: maint.disabledSlots,
    slots: buildServerKeySlots(),
    secretsNotice:
      'Por segurança, o valor real das chaves fica protegido exclusivamente em Settings > Secrets no servidor. Aqui você controla ativação, prioridade de rota, testes ao vivo e nós da malha.',
  });
});

app.post('/api/keys/maintenance', (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      routingPolicy?: KeyRoutingPolicy;
      disabledSlots?: ServerKeySlotId[];
      reset?: boolean;
    };

    const next = body.reset
      ? updateKeyMaintenanceState({routingPolicy: 'auto', disabledSlots: []})
      : updateKeyMaintenanceState({
          routingPolicy: body.routingPolicy,
          disabledSlots: body.disabledSlots,
        });

    res.json({
      ok: true,
      checkedAt: next.updatedAt,
      routingPolicy: next.routingPolicy,
      disabledSlots: next.disabledSlots,
      slots: buildServerKeySlots(),
      secretsNotice: 'Configuração de roteamento e slots atualizada no servidor.',
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Erro ao atualizar manutenção de chaves.';
    res.status(400).json({error: msg});
  }
});

app.post('/api/keys/probe', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {slotId?: ServerKeySlotId};
  const slotId: ServerKeySlotId = body.slotId || 'gemini';
  const checkedAt = new Date().toISOString();
  const t0 = Date.now();

  try {
    if (slotId === 'falai') {
      const falKey = getFalApiSecret();
      if (!falKey) {
        res.json({
          ok: false,
          slotId,
          statusCode: 0,
          latencyMs: 0,
          checkedAt,
          message: 'FAL_KEY não configurada em Secrets. Fallback Gemini ativo.',
        });
        return;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      try {
        const resp = await fetch('https://api.fal.ai/v1/models?limit=1', {
          headers: {Authorization: `Key ${falKey}`},
          signal: ctrl.signal,
        });
        const latencyMs = Date.now() - t0;
        const ok = resp.status !== 401 && resp.status !== 403;
        res.json({
          ok,
          slotId,
          statusCode: resp.status,
          latencyMs,
          checkedAt,
          message: ok
            ? `FAL_KEY validada com sucesso (HTTP ${resp.status} · ${latencyMs}ms).`
            : `FAL_KEY recusada (HTTP ${resp.status} · ${latencyMs}ms). Você pode pausá-la para ir direto ao Gemini Multimodal.`,
        });
        return;
      } finally {
        clearTimeout(timer);
      }
    }

    if (slotId === 'mesh_token') {
      const token = getMeshSharedToken();
      res.json({
        ok: true,
        slotId,
        statusCode: token ? 200 : 204,
        latencyMs: Date.now() - t0,
        checkedAt,
        message: token
          ? `MESH_SHARED_TOKEN ativo (${token.length} chars) protegendo /api/mesh/receive.`
          : 'MESH_SHARED_TOKEN vazio (modo aberto na rede local). Defina em Settings > Secrets para exigir Bearer Token.',
      });
      return;
    }

    const useDedicated = slotId === 'key88';
    const secret = useDedicated
      ? getDedicatedKey88Secret() || (process.env['GEMINI_API_KEY'] || '').trim()
      : (process.env['GEMINI_API_KEY'] || '').trim();

    if (!secret) {
      res.json({
        ok: false,
        slotId,
        statusCode: 0,
        latencyMs: 0,
        checkedAt,
        message: `Chave ausente para ${slotId}. Defina em Settings > Secrets.`,
      });
      return;
    }

    const ai = buildGoogleGenAiClient(secret);
    await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: 'OK',
      config: {thinkingConfig: {thinkingLevel: ThinkingLevel.LOW}},
    });
    const latencyMs = Date.now() - t0;
    res.json({
      ok: true,
      slotId,
      statusCode: 200,
      latencyMs,
      checkedAt,
      message: `${slotId === 'key88' ? 'Key 8.8' : 'Gemini Principal'} ativa e respondendo (${latencyMs}ms).`,
    });
  } catch (err) {
    res.json({
      ok: false,
      slotId,
      statusCode: 502,
      latencyMs: Date.now() - t0,
      checkedAt,
      message: formatGeminiError(err),
    });
  }
});

async function pingSingleMeshNode(node: MeshNodeConfig): Promise<MeshNodeConfig> {
  if (!node.enabled) {
    return {...node, status: 'standby', lastError: 'Nó pausado no painel'};
  }
  if (node.kind === 'remote' && !node.endpointUrl) {
    return {
      ...node,
      status: 'online',
      lastLatencyMs: 1,
      lastError: undefined,
    };
  }
  if (!node.endpointUrl) {
    return {
      ...node,
      status: 'offline',
      lastError: 'Endereço IP/URL ainda não configurado',
    };
  }

  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Math.min(5000, node.timeoutMs));
  try {
    const targetUrl = node.endpointUrl.includes('/api/chat')
      ? node.endpointUrl.replace(/\/api\/chat.*$/, '/api/tags')
      : node.endpointUrl.includes('/api/mesh/receive')
        ? node.endpointUrl.replace(/\/api\/mesh\/receive.*$/, '/api/health')
        : node.endpointUrl;
    const headers: Record<string, string> = {};
    const meshToken = getMeshSharedToken();
    if (meshToken && node.kind !== 'local') {
      headers['Authorization'] = `Bearer ${meshToken}`;
    }
    const resp = await fetch(targetUrl, {
      method: 'GET',
      headers,
      signal: ctrl.signal,
    });
    const latencyMs = Date.now() - t0;
    return {
      ...node,
      status: resp.ok || resp.status < 500 ? 'online' : 'offline',
      lastLatencyMs: latencyMs,
      lastError: resp.ok ? undefined : `HTTP ${resp.status}`,
    };
  } catch (err) {
    return {
      ...node,
      status: 'offline',
      lastLatencyMs: Date.now() - t0,
      lastError: err instanceof Error ? err.message : 'Sem resposta',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function querySingleMeshNode(params: {
  node: MeshNodeConfig;
  objective: string;
  incomingTurns: MeshTranscriptTurn[];
  conversationHistory?: MeshConversationEntry[];
  ledgerSummary: string;
  allowStandbyFallback?: boolean;
}): Promise<MeshTranscriptTurn> {
  const {
    node,
    objective,
    incomingTurns,
    conversationHistory = [],
    ledgerSummary,
    allowStandbyFallback = true,
  } = params;
  const nowLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const t0 = Date.now();

  const historyLines = conversationHistory
    .slice(-16)
    .map(
      (h) =>
        `[Troca #${h.exchangeNumber} | ${h.senderLabel} → ${h.targetLabel}]: ${h.message}`,
    );
  const turnLines = incomingTurns.map((t) => `[${t.nodeLabel}]: ${t.message}`);
  const mergedContext = [...historyLines, ...turnLines];
  const peerContext =
    mergedContext.length > 0
      ? mergedContext.join('\n')
      : '(início do ciclo — você é o primeiro nó a responder)';

  const systemPrompt = `Você é ${node.label} (${node.role}) no projeto NOCT V12 (00_48) do Faixa.
Âncora fixa: ${LOCKED_IDENTITY_ANCHOR}. Estilo obrigatório: ${LOCKED_STYLE_FILTER}.
Objetivo: responder ao nó anterior, manter coerência com todo o histórico da conversa das 3 IAs e avançar o progresso (máx 4 linhas diretas, zero enrolação).
Estado do progresso: ${ledgerSummary}`;

  const userPrompt = `Objetivo ativo: ${objective}\nHistórico recente da conversa entre Coordenador e as 3 IAs:\n${peerContext}\nSua resposta objetiva e próximo passo concreto:`;

  // Try remote HTTP / Ollama endpoint if configured
  if (node.enabled && node.endpointUrl) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), node.timeoutMs);
    try {
      const isOllama = node.endpointUrl.includes('/api/chat');
      const headers: Record<string, string> = {'Content-Type': 'application/json'};
      const meshToken = getMeshSharedToken();
      if (meshToken && !isOllama) {
        headers['Authorization'] = `Bearer ${meshToken}`;
      }

      const payload = isOllama
        ? {
            model: node.model || 'gemma3:4b',
            stream: false,
            messages: [
              {role: 'system', content: systemPrompt},
              {role: 'user', content: userPrompt},
            ],
          }
        : {
            senderNode: 'noct-v12-hub',
            objective,
            incomingMessages: incomingTurns,
            conversationHistory: conversationHistory.slice(-16),
            progressLedger: getMeshRuntimeState().ledger,
          };

      const resp = await fetch(node.endpointUrl, {
        method: 'POST',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify(payload),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          message?: {content?: string};
          answer?: string;
          model?: string;
        };
        const text = (data.message?.content || data.answer || '').trim();
        if (text) {
          return {
            nodeId: node.id,
            nodeLabel: node.label,
            kind: node.kind,
            status: 'ok',
            latencyMs: Date.now() - t0,
            model: data.model || node.model,
            message: enforceNoAiFluffStyle(text),
            timestamp: nowLabel,
          };
        }
      }
    } catch {
      // If external IP/Local endpoint is unreachable, handle below
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback / Cloud Arbitrage via Gemini for Remote Server (or Standby bridge when allowed)
  if (node.kind === 'remote' || (allowStandbyFallback && (node.kind === 'local' || node.kind === 'ip'))) {
    try {
      const {ai} = resolveGeminiClient(false);
      const meshModel =
        node.kind === 'remote' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';
      const meshConfig: Record<string, unknown> = {
        systemInstruction: systemPrompt,
        maxOutputTokens: 320,
      };
      if (!meshModel.startsWith('gemini-4-')) {
        meshConfig['temperature'] = 0.4;
      }
      const resp = await ai.models.generateContent({
        model: meshModel,
        contents: userPrompt,
        config: meshConfig,
      });
      const text = (resp.text || '').trim();
      if (text) {
        return {
          nodeId: node.id,
          nodeLabel: node.label,
          kind: node.kind,
          status: node.kind === 'remote' && !node.endpointUrl ? 'ok' : 'fallback',
          latencyMs: Date.now() - t0,
          model:
            node.kind === 'remote' && !node.endpointUrl
              ? 'gemini-4-hydrogen (neste server)'
              : `${meshModel} (ponte standby)`,
          message: enforceNoAiFluffStyle(text),
          timestamp: nowLabel,
        };
      }
    } catch {
      // Fall through to offline notice
    }
  }

  return {
    nodeId: node.id,
    nodeLabel: node.label,
    kind: node.kind,
    status: 'offline',
    latencyMs: Date.now() - t0,
    model: node.model || 'offline',
    message: node.endpointUrl
      ? `Nó inacessível em ${node.endpointUrl}. Suba "node noct-mesh-peer.mjs" ou verifique rede/IP.`
      : 'Endpoint IP ainda não configurado em Manutenção de Chaves & Nós.',
    timestamp: nowLabel,
  };
}

app.get('/api/mesh/state', (req: Request, res: Response) => {
  const state = getMeshRuntimeState();
  res.json({
    ok: true,
    serverOrigin: resolveRequestOrigin(req),
    wsEndpoint: '/api/mesh/ws',
    connectedPeers: getConnectedMeshPeersList(),
    ...state,
  });
});

app.get('/api/mesh/buffer', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    wsEndpoint: '/api/mesh/ws',
    crossBuffer: getCrossBuffer(),
    connectedPeers: getConnectedMeshPeersList(),
  });
});

app.post('/api/mesh/buffer', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    id?: string;
    nodeId?: string;
    nodeLabel?: string;
    kind?: MeshNodeKind | 'hub';
    eventType?: MeshCrossEventType;
    objective?: string;
    message?: string;
  };
  const message = String(body.message || '').trim();
  if (!message) {
    res.status(400).json({error: 'Mensagem vazia para o buffer cruzado.'});
    return;
  }
  const eventType: MeshCrossEventType =
    body.eventType === 'task:align' ||
    body.eventType === 'checkpoint:sync' ||
    body.eventType === 'peer:join'
      ? body.eventType
      : 'peer:message';
  const kind: MeshNodeKind | 'hub' =
    body.kind === 'local' ||
    body.kind === 'ip' ||
    body.kind === 'remote' ||
    body.kind === 'hub'
      ? body.kind
      : 'hub';

  const result = appendCrossBufferMessage({
    id: body.id,
    nodeId: String(body.nodeId || 'hub-ui'),
    nodeLabel: String(body.nodeLabel || 'Hub NOCT 00_48'),
    kind,
    eventType,
    objective: body.objective,
    message: enforceNoAiFluffStyle(message),
  });

  broadcastMeshWs({
    type: 'mesh:buffer_append',
    added: result.added,
    entry: result.entry,
    crossBuffer: result.buffer,
  });

  res.json({
    ok: true,
    added: result.added,
    entry: result.entry,
    crossBuffer: result.buffer,
  });
});

app.delete('/api/mesh/buffer', (_req: Request, res: Response) => {
  clearCrossBuffer();
  broadcastMeshWs({
    type: 'mesh:buffer_cleared',
    crossBuffer: [],
  });
  res.json({ok: true, crossBuffer: []});
});

app.post('/api/mesh/nodes', (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {nodes?: Partial<MeshNodeConfig>[]};
    if (!Array.isArray(body.nodes)) {
      res.status(400).json({error: 'Envie o array nodes para atualizar.'});
      return;
    }
    const updated = updateMeshNodes(body.nodes);
    res.json({ok: true, nodes: updated});
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha ao salvar nós da malha.';
    res.status(400).json({error: msg});
  }
});

app.post('/api/mesh/ping', async (_req: Request, res: Response) => {
  const state = getMeshRuntimeState();
  const probed = await Promise.all(state.nodes.map((n) => pingSingleMeshNode(n)));
  const updated = updateMeshNodes(probed);
  res.json({ok: true, nodes: updated, checkedAt: new Date().toISOString()});
});

app.post('/api/mesh/receive', async (req: Request, res: Response) => {
  const expectedToken = getMeshSharedToken();
  if (expectedToken) {
    const auth = String(req.headers.authorization || '');
    if (auth !== `Bearer ${expectedToken}`) {
      res.status(401).json({error: 'Token Bearer inválido para /api/mesh/receive.'});
      return;
    }
  }

  try {
    const body = (req.body ?? {}) as {
      senderNode?: string;
      objective?: string;
      incomingMessages?: MeshTranscriptTurn[];
      progressLedger?: {nextStep?: string; activeObjective?: string};
    };
    const senderNode = String(body.senderNode || 'peer-http').trim();
    const objective = String(body.objective || 'Sincronizar progresso').trim();
    const incoming = Array.isArray(body.incomingMessages) ? body.incomingMessages : [];
    const {ai} = resolveGeminiClient(false);
    const resp = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Recebido de ${senderNode}: ${objective}\nMensagens: ${incoming.map((m) => `${m.nodeLabel}: ${m.message}`).join(' | ')}`,
      config: {
        systemInstruction:
          `Você é um nó servidor NOCT V12 (00_48) respondendo a outro nó da malha 3-IAs. Âncora fixa: ${LOCKED_IDENTITY_ANCHOR}. Estilo obrigatório: ${LOCKED_STYLE_FILTER}. Auto-checagem de fatos ativa antes da saída. Responda em até 4 linhas diretas mantendo alinhamento e próximo passo.`,
        maxOutputTokens: 350,
      },
    });
    const cleanAnswer = enforceNoAiFluffStyle(
      (resp.text || 'Checkpoint recebido e alinhado.').trim(),
    );

    const buffered = appendCrossBufferMessage({
      nodeId: senderNode.slice(0, 60),
      nodeLabel: senderNode.slice(0, 80),
      kind: 'ip',
      eventType: 'peer:message',
      objective,
      message: cleanAnswer,
    });
    broadcastMeshWs({
      type: 'mesh:buffer_append',
      added: buffered.added,
      entry: buffered.entry,
      crossBuffer: buffered.buffer,
    });

    res.json({
      ok: true,
      model: 'gemini-3.1-flash-lite',
      answer: cleanAnswer,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erro no receptor mesh.',
    });
  }
});

app.post('/api/mesh/align', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {objective?: string};
    const state = getMeshRuntimeState();
    const objective =
      String(body.objective || state.ledger.activeObjective).trim() ||
      'Alinhar os 3 nós e manter progresso em pé';

    const alignStart = appendCrossBufferMessage({
      nodeId: 'hub-orchestrator',
      nodeLabel: 'Hub Malha 3-IAs',
      kind: 'hub',
      eventType: 'task:align',
      objective,
      message: `Iniciando rodada de alinhamento: ${objective}`,
    });
    broadcastMeshWs({
      type: 'mesh:buffer_append',
      added: alignStart.added,
      entry: alignStart.entry,
      crossBuffer: alignStart.buffer,
    });

    const ledgerSummary = `${state.ledger.activeObjective} | Próximo passo: ${state.ledger.nextStep}`;
    const turns: MeshTranscriptTurn[] = [];

    for (const node of state.nodes) {
      const turn = await querySingleMeshNode({
        node,
        objective,
        incomingTurns: turns,
        ledgerSummary,
      });
      const cleanMessage = enforceNoAiFluffStyle(turn.message);
      const cleanTurn: MeshTranscriptTurn = {
        ...turn,
        message: cleanMessage,
      };
      turns.push(cleanTurn);

      const nodeMsg = appendCrossBufferMessage({
        nodeId: cleanTurn.nodeId,
        nodeLabel: cleanTurn.nodeLabel,
        kind: cleanTurn.kind,
        eventType: 'peer:message',
        objective,
        message: cleanMessage,
      });
      broadcastMeshWs({
        type: 'mesh:buffer_append',
        added: nodeMsg.added,
        entry: nodeMsg.entry,
        crossBuffer: nodeMsg.buffer,
      });
    }

    const okCount = turns.filter((t) => t.status === 'ok').length;
    const offlineCount = turns.filter((t) => t.status === 'offline').length;
    const alignedStatus = offlineCount === 0 && okCount >= 2 ? 'aligned' : 'degraded-aligned';

    // Consolidate actionable nextStep + decision into persistent Progress Ledger
    const remoteTurn = turns[turns.length - 1];
    const summaryText = turns
      .map((t) => `${t.nodeLabel} [${t.status.toUpperCase()}]: ${t.message}`)
      .join('\n\n');

    let extractedNextStep = `Continuar ciclo após alinhamento "${objective.slice(0, 60)}"`;
    let extractedDecision = `Rodada (${alignedStatus}) em ${new Date().toLocaleTimeString('pt-BR')}: ${remoteTurn?.message.slice(0, 120) || 'Consolidado'}`;

    try {
      const {ai} = resolveGeminiClient(false);
      const synth = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Consolide em JSON curto:\nObjetivo: ${objective}\nTurnos:\n${summaryText}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              decision: {type: Type.STRING},
              nextStep: {type: Type.STRING},
            },
            required: ['decision', 'nextStep'],
          },
          maxOutputTokens: 220,
        },
      });
      const parsed = JSON.parse((synth.text || '{}').trim()) as {
        decision?: string;
        nextStep?: string;
      };
      if (parsed.decision) extractedDecision = parsed.decision.slice(0, 160);
      if (parsed.nextStep) extractedNextStep = parsed.nextStep.slice(0, 160);
    } catch {
      // Keep deterministic summary fallback
    }

    const updatedLedger = updateMeshProgressLedger(
      {
        status: alignedStatus,
        activeObjective: objective,
        decisions: [...state.ledger.decisions, extractedDecision],
        nextStep: extractedNextStep,
      },
      turns,
    );

    const checkpointEntry = appendCrossBufferMessage({
      nodeId: 'hub-orchestrator',
      nodeLabel: 'Hub Malha 3-IAs',
      kind: 'hub',
      eventType: 'checkpoint:sync',
      objective,
      message: `Checkpoint v${updatedLedger.version} (${alignedStatus}) · Próximo: ${updatedLedger.nextStep}`,
    });
    broadcastMeshWs({
      type: 'mesh:buffer_append',
      added: checkpointEntry.added,
      entry: checkpointEntry.entry,
      crossBuffer: checkpointEntry.buffer,
    });
    broadcastMeshWs({
      type: 'mesh:ledger_update',
      ledger: updatedLedger,
    });

    res.json({
      ok: true,
      roundId: `round_${Date.now()}`,
      alignedStatus,
      turns,
      ledger: updatedLedger,
      summary: summaryText,
      crossBuffer: checkpointEntry.buffer,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Falha na rodada de alinhamento das 3 IAs.',
    });
  }
});

// Routed 3-AI Conversation Cycle: Coordenador -> IA 1 -> IA 2 -> IA 3 -> Coordenador (Auto-Stop <= 10 exchanges)
app.post('/api/mesh/cycle', async (req: Request, res: Response) => {
  try {
    if (getMeshLoopState().status === 'running') {
      res.status(409).json({
        ok: false,
        error: 'Já existe um ciclo da Malha 3-IAs em execução no servidor.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      objective?: string;
      maxExchanges?: number;
      requireOnlineCheck?: boolean;
      resetFirst?: boolean;
      resume?: boolean;
    };

    const maxExchanges = Math.min(
      DEFAULT_MAX_MESH_EXCHANGES,
      Math.max(1, Math.round(Number(body.maxExchanges) || DEFAULT_MAX_MESH_EXCHANGES)),
    );
    const requireOnlineCheck = body.requireOnlineCheck !== false;

    clearMeshCycleStopFlag();
    if (!body.resume || body.resetFirst !== false) {
      resetMeshCycleCounter(maxExchanges);
    }

    let loopState = getMeshLoopState();
    if (loopState.exchangeCount >= maxExchanges) {
      loopState = updateMeshLoopState({
        status: 'stopped_max_limit',
        maxExchanges,
        requireOnlineCheck,
        stopReason: `Parada automática ativa: contador já atingiu ${maxExchanges}/${maxExchanges} trocas.`,
      });
      broadcastMeshWs({
        type: 'mesh:cycle_progress',
        loopState,
        conversationHistory: getMeshConversationHistory(),
        crossBuffer: getCrossBuffer(),
      });
      res.json({
        ok: true,
        roundId: `cycle_${Date.now()}`,
        stoppedByRule: true,
        loopState,
        conversationHistory: getMeshConversationHistory(),
        nodes: getMeshRuntimeState().nodes,
        ledger: getMeshRuntimeState().ledger,
        crossBuffer: getCrossBuffer(),
        summary: loopState.stopReason || 'Limite de 10 trocas já atingido.',
      });
      return;
    }

    const initialState = getMeshRuntimeState();
    const objective =
      String(body.objective || initialState.ledger.activeObjective).trim() ||
      'Alinhar IA 1, IA 2 e IA 3 com Coordenador mantendo o progresso em pé';

    loopState = updateMeshLoopState({
      status: 'running',
      maxExchanges,
      requireOnlineCheck,
      currentSpeaker: 'Validando conexão das 3 IAs...',
      stopReason: 'Validando ping das 3 IAs antes do roteamento.',
    });
    broadcastMeshWs({
      type: 'mesh:cycle_progress',
      loopState,
      conversationHistory: getMeshConversationHistory(),
      crossBuffer: getCrossBuffer(),
    });

    // Tool 4: Connection Validation before routing messages
    const probedNodes = updateMeshNodes(
      await Promise.all(initialState.nodes.map((n) => pingSingleMeshNode(n))),
    );
    broadcastMeshWs({
      type: 'mesh:nodes_update',
      nodes: probedNodes,
    });

    const onlineNodes = probedNodes.filter((n) => n.status === 'online');
    const offlineNodes = probedNodes.filter((n) => n.status !== 'online');

    const validationLog = appendCrossBufferMessage({
      nodeId: 'hub-coordinator',
      nodeLabel: 'Coordenador NOCT',
      kind: 'hub',
      eventType: 'task:align',
      objective,
      message: `Validação de conexão: ${onlineNodes.length}/3 IAs online (${probedNodes.map((n) => `${n.id}:${n.status}`).join(', ')}). Limite auto-stop: ${maxExchanges} trocas.`,
    });
    broadcastMeshWs({
      type: 'mesh:buffer_append',
      added: validationLog.added,
      entry: validationLog.entry,
      crossBuffer: validationLog.buffer,
    });

    if (requireOnlineCheck && onlineNodes.length === 0) {
      loopState = updateMeshLoopState({
        status: 'error',
        currentSpeaker: undefined,
        stopReason: 'Validação bloqueou envio: nenhuma das 3 IAs está online.',
      });
      broadcastMeshWs({
        type: 'mesh:cycle_progress',
        loopState,
        conversationHistory: getMeshConversationHistory(),
        crossBuffer: getCrossBuffer(),
      });
      res.json({
        ok: true,
        roundId: `cycle_${Date.now()}`,
        stoppedByRule: false,
        loopState,
        conversationHistory: getMeshConversationHistory(),
        nodes: probedNodes,
        ledger: initialState.ledger,
        crossBuffer: getCrossBuffer(),
        summary: 'Nenhuma das 3 IAs respondeu online na validação prévia.',
      });
      return;
    }

    const activeNodes = requireOnlineCheck ? onlineNodes : probedNodes;
    const roundId = `cycle_${Date.now()}`;
    const ledgerSummary = `${initialState.ledger.activeObjective} | Próximo: ${initialState.ledger.nextStep}`;
    const cycleTranscripts: MeshTranscriptTurn[] = [];
    let exchangeCount = loopState.exchangeCount;
    let roundCount = loopState.roundCount;
    let stoppedByRule = false;

    while (exchangeCount < maxExchanges && !isMeshCycleStopRequested()) {
      roundCount += 1;
      let prevSenderId = 'hub-coordinator';
      let prevSenderLabel = 'Coordenador';

      // Step 1..N: Coordenador -> IA 1 -> IA 2 -> IA 3
      for (const node of activeNodes) {
        if (exchangeCount >= maxExchanges || isMeshCycleStopRequested()) break;

        exchangeCount += 1;
        loopState = updateMeshLoopState({
          exchangeCount,
          roundCount,
          status: 'running',
          currentSpeaker: `${prevSenderLabel} → ${node.label} (${exchangeCount}/${maxExchanges})`,
          stopReason: `Roteando troca ${exchangeCount}/${maxExchanges} (Rodada ${roundCount}).`,
        });
        broadcastMeshWs({
          type: 'mesh:cycle_progress',
          loopState,
          conversationHistory: getMeshConversationHistory(),
          crossBuffer: getCrossBuffer(),
        });

        const turn = await querySingleMeshNode({
          node,
          objective,
          incomingTurns: cycleTranscripts.slice(-6),
          conversationHistory: getMeshConversationHistory(),
          ledgerSummary,
          allowStandbyFallback: !requireOnlineCheck || node.kind === 'remote',
        });

        const cleanMsg = enforceNoAiFluffStyle(turn.message);
        const cleanTurn: MeshTranscriptTurn = {...turn, message: cleanMsg};
        cycleTranscripts.push(cleanTurn);

        const nextHistory = appendMeshConversationMessage({
          exchangeNumber: exchangeCount,
          roundNumber: roundCount,
          senderId: prevSenderId,
          senderLabel: prevSenderLabel,
          targetId: node.id,
          targetLabel: node.label,
          kind: node.kind,
          status: cleanTurn.status,
          model: cleanTurn.model,
          latencyMs: cleanTurn.latencyMs,
          message: cleanMsg,
        });

        const cb = appendCrossBufferMessage({
          nodeId: node.id,
          nodeLabel: `${prevSenderLabel} → ${node.label}`,
          kind: node.kind,
          eventType: 'peer:message',
          objective,
          message: `[Troca ${exchangeCount}/${maxExchanges}] ${cleanMsg}`,
        });

        broadcastMeshWs({
          type: 'mesh:buffer_append',
          added: cb.added,
          entry: cb.entry,
          crossBuffer: cb.buffer,
        });

        loopState = updateMeshLoopState({
          exchangeCount,
          roundCount,
          status: exchangeCount >= maxExchanges ? 'stopped_max_limit' : 'running',
          currentSpeaker: node.label,
        });
        broadcastMeshWs({
          type: 'mesh:cycle_progress',
          loopState,
          conversationHistory: nextHistory,
          crossBuffer: cb.buffer,
        });

        prevSenderId = node.id;
        prevSenderLabel = node.label;

        if (exchangeCount >= maxExchanges) {
          stoppedByRule = true;
          break;
        }
      }

      if (exchangeCount >= maxExchanges || isMeshCycleStopRequested()) {
        if (exchangeCount >= maxExchanges) stoppedByRule = true;
        break;
      }

      // Final hop of the round: Last active AI -> Coordenador
      exchangeCount += 1;
      const tCoord = Date.now();
      let coordAnswer = `Rodada ${roundCount} consolidada entre ${activeNodes.map((n) => n.label).join(', ')}.`;
      try {
        const {ai} = resolveGeminiClient(false);
        const recentHistText = getMeshConversationHistory()
          .slice(-8)
          .map((h) => `#${h.exchangeNumber} ${h.senderLabel}→${h.targetLabel}: ${h.message}`)
          .join('\n');
        const coordResp = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `Objetivo: ${objective}\nTrocas da rodada ${roundCount}:\n${recentHistText}\nFeche a rodada como Coordenador em até 3 linhas: decisão + próximo ajuste para as IAs.`,
          config: {
            systemInstruction: `Você é o Coordenador NOCT 00_48. Âncora: ${LOCKED_IDENTITY_ANCHOR}. Estilo: ${LOCKED_STYLE_FILTER}.`,
            maxOutputTokens: 200,
            temperature: 0.35,
          },
        });
        const text = (coordResp.text || '').trim();
        if (text) coordAnswer = enforceNoAiFluffStyle(text);
      } catch {
        // Deterministic fallback retained
      }

      const coordHistory = appendMeshConversationMessage({
        exchangeNumber: exchangeCount,
        roundNumber: roundCount,
        senderId: prevSenderId,
        senderLabel: prevSenderLabel,
        targetId: 'hub-coordinator',
        targetLabel: 'Coordenador NOCT',
        kind: 'hub',
        status: 'ok',
        model: 'coordenador-noct',
        latencyMs: Date.now() - tCoord,
        message: coordAnswer,
      });

      const cbCoord = appendCrossBufferMessage({
        nodeId: 'hub-coordinator',
        nodeLabel: `${prevSenderLabel} → Coordenador`,
        kind: 'hub',
        eventType: 'checkpoint:sync',
        objective,
        message: `[Troca ${exchangeCount}/${maxExchanges}] ${coordAnswer}`,
      });

      broadcastMeshWs({
        type: 'mesh:buffer_append',
        added: cbCoord.added,
        entry: cbCoord.entry,
        crossBuffer: cbCoord.buffer,
      });

      if (exchangeCount >= maxExchanges) {
        stoppedByRule = true;
      }

      loopState = updateMeshLoopState({
        exchangeCount,
        roundCount,
        status: stoppedByRule ? 'stopped_max_limit' : 'running',
        currentSpeaker: 'Coordenador NOCT',
      });
      broadcastMeshWs({
        type: 'mesh:cycle_progress',
        loopState,
        conversationHistory: coordHistory,
        crossBuffer: cbCoord.buffer,
      });
    }

    if (isMeshCycleStopRequested()) {
      loopState = updateMeshLoopState({
        exchangeCount,
        roundCount,
        status: 'stopped_manual',
        currentSpeaker: undefined,
        stopReason: `Ciclo interrompido manualmente após ${exchangeCount}/${maxExchanges} trocas.`,
      });
    } else if (stoppedByRule || exchangeCount >= maxExchanges) {
      stoppedByRule = true;
      loopState = updateMeshLoopState({
        exchangeCount,
        roundCount,
        status: 'stopped_max_limit',
        currentSpeaker: undefined,
        stopReason: `Regra de parada automática ativada ao atingir ${exchangeCount}/${maxExchanges} trocas (anti-loop).`,
      });
    } else {
      loopState = updateMeshLoopState({
        exchangeCount,
        roundCount,
        status: 'completed',
        currentSpeaker: undefined,
        stopReason: `Ciclo concluído em ${exchangeCount}/${maxExchanges} trocas.`,
      });
    }

    const updatedLedger = updateMeshProgressLedger(
      {
        status: offlineNodes.length === 0 ? 'aligned' : 'degraded-aligned',
        activeObjective: objective,
        decisions: [
          ...initialState.ledger.decisions,
          `Ciclo ${roundCount} rodadas / ${exchangeCount}/${maxExchanges} trocas (${stoppedByRule ? 'AUTO-STOP 10' : loopState.status}).`,
        ],
        nextStep:
          getMeshConversationHistory().slice(-1)[0]?.message.slice(0, 140) ||
          initialState.ledger.nextStep,
      },
      cycleTranscripts.slice(-6),
    );

    broadcastMeshWs({
      type: 'mesh:ledger_update',
      ledger: updatedLedger,
    });
    broadcastMeshWs({
      type: 'mesh:cycle_progress',
      loopState,
      conversationHistory: getMeshConversationHistory(),
      crossBuffer: getCrossBuffer(),
    });

    res.json({
      ok: true,
      roundId,
      stoppedByRule,
      loopState,
      conversationHistory: getMeshConversationHistory(),
      nodes: probedNodes,
      ledger: updatedLedger,
      crossBuffer: getCrossBuffer(),
      summary:
        loopState.stopReason ||
        `Ciclo encerrado em ${exchangeCount}/${maxExchanges} trocas.`,
    });
  } catch (err) {
    updateMeshLoopState({
      status: 'error',
      currentSpeaker: undefined,
      stopReason:
        err instanceof Error ? err.message : 'Erro no ciclo roteado 3-IAs.',
    });
    res.status(500).json({
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Falha ao executar ciclo roteado das 3 IAs.',
    });
  }
});

app.post('/api/mesh/cycle/stop', (_req: Request, res: Response) => {
  const loopState = requestMeshCycleStop();
  broadcastMeshWs({
    type: 'mesh:cycle_progress',
    loopState,
    conversationHistory: getMeshConversationHistory(),
    crossBuffer: getCrossBuffer(),
  });
  res.json({ok: true, loopState});
});

app.post('/api/mesh/cycle/reset', (req: Request, res: Response) => {
  const maxExchanges = Math.min(
    DEFAULT_MAX_MESH_EXCHANGES,
    Math.max(1, Math.round(Number(req.body?.maxExchanges) || DEFAULT_MAX_MESH_EXCHANGES)),
  );
  const loopState = resetMeshCycleCounter(maxExchanges);
  broadcastMeshWs({
    type: 'mesh:cycle_progress',
    loopState,
    conversationHistory: getMeshConversationHistory(),
    crossBuffer: getCrossBuffer(),
  });
  res.json({ok: true, loopState});
});

app.delete('/api/mesh/history', (_req: Request, res: Response) => {
  const cleared = clearMeshConversationHistory();
  broadcastMeshWs({
    type: 'mesh:cycle_progress',
    loopState: cleared.loopState,
    conversationHistory: cleared.conversationHistory,
    crossBuffer: getCrossBuffer(),
  });
  res.json({
    ok: true,
    conversationHistory: cleared.conversationHistory,
    loopState: cleared.loopState,
  });
});

app.post('/api/mesh/buffer/purge', (req: Request, res: Response) => {
  clearCrossBuffer();
  const includeHistory = Boolean(req.body?.includeHistory);
  let history = getMeshConversationHistory();
  let loopState = getMeshLoopState();
  if (includeHistory) {
    const cleared = clearMeshConversationHistory();
    history = cleared.conversationHistory;
    loopState = cleared.loopState;
  }
  broadcastMeshWs({
    type: 'mesh:buffer_cleared',
    crossBuffer: [],
  });
  broadcastMeshWs({
    type: 'mesh:cycle_progress',
    loopState,
    conversationHistory: history,
    crossBuffer: [],
  });
  res.json({
    ok: true,
    crossBuffer: [],
    conversationHistory: history,
    loopState,
  });
});

app.post('/api/mesh/ledger', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    activeObjective?: string;
    decisions?: string[];
    openTasks?: string[];
    nextStep?: string;
  };
  const updated = updateMeshProgressLedger(body);
  broadcastMeshWs({type: 'mesh:ledger_update', ledger: updated});
  res.json({ok: true, ledger: updated});
});

app.get('/api/mesh/peer-script', (req: Request, res: Response) => {
  const kind = req.query['kind'] === 'ip' ? 'ip' : 'local';
  const port = Number(req.query['port']) || 3088;
  const ownerName = String(req.query['ownerName'] || 'Faixa');
  const defaultModel = String(req.query['model'] || 'gemma3:4b');
  const script = buildZeroDepsMeshPeerScript({
    kind,
    port,
    ownerName,
    defaultModel,
    hubOrigin: resolveRequestOrigin(req),
  });
  const filename =
    kind === 'ip' ? 'noct-mesh-peer-ip.mjs' : 'noct-mesh-peer-local.mjs';
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(script);
});

// Offline Context Bases ('Thomas' & 'Real') — Zero-Latency Sync & Query
app.get('/api/context/bases', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    ...getOfflineContextState(),
  });
});

app.post('/api/context/bases', (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      id?: string;
      base?: OfflineContextBaseId;
      key?: string;
      content?: string;
      tags?: string[];
    };
    const base: OfflineContextBaseId = body.base === 'Real' ? 'Real' : 'Thomas';
    const record = upsertOfflineContextRecord({
      id: body.id,
      base,
      key: String(body.key || ''),
      content: String(body.content || ''),
      tags: Array.isArray(body.tags) ? body.tags : undefined,
    });
    res.json({
      ok: true,
      record,
      state: getOfflineContextState(),
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Falha ao salvar registro offline.',
    });
  }
});

app.delete('/api/context/bases/:id', (req: Request, res: Response) => {
  const id = String(req.params['id'] || '').trim();
  const removed = deleteOfflineContextRecord(id);
  res.json({
    ok: true,
    removed,
    state: getOfflineContextState(),
  });
});

app.post('/api/context/query', (req: Request, res: Response) => {
  const t0 = Date.now();
  const body = (req.body ?? {}) as {
    query?: string;
    base?: OfflineContextBaseId;
  };
  const baseFilter =
    body.base === 'Thomas' || body.base === 'Real' ? body.base : undefined;
  const results = queryOfflineContextBases(String(body.query || ''), baseFilter, 8);
  res.json({
    ok: true,
    results,
    latencyMs: Date.now() - t0,
    identityAnchor: LOCKED_IDENTITY_ANCHOR,
    styleFilter: LOCKED_STYLE_FILTER,
  });
});

app.get('/api/context/environment', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    state: getOfflineContextState(),
  });
});

app.post('/api/context/environment', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Partial<IsolatedEnvConfig>;
  updateIsolatedEnvironment(body);
  res.json({
    ok: true,
    state: getOfflineContextState(),
  });
});

app.post('/api/context/verify-integrity', (_req: Request, res: Response) => {
  const integrity = computeOfflineBasesIntegrity();
  res.json({
    ok: true,
    integrity,
    state: getOfflineContextState(),
  });
});

app.post('/api/context/sync-live-memory', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {memories?: MemoryEntry[]};
  const memories = Array.isArray(body.memories) ? body.memories : [];
  const syncResult = syncLiveMemorySnapshot(memories);
  res.json({
    ok: true,
    ...syncResult,
    state: getOfflineContextState(),
  });
});

app.get('/api/download/local-migration', (req: Request, res: Response) => {
  const targetDir = String(req.query['targetDir'] || '~/noct-00_48-local');
  const ownerName = String(req.query['ownerName'] || 'Faixa');
  const ownerEmail = String(req.query['ownerEmail'] || 'sasamariaoliveira4@gmail.com');
  const memoryPoolMb = req.query['memoryPoolMb']
    ? Number(req.query['memoryPoolMb'])
    : undefined;
  const isolatedMode =
    req.query['isolatedMode'] === undefined
      ? undefined
      : req.query['isolatedMode'] !== 'false';
  const entries = buildLocalMigrationEntries({
    targetDir,
    ownerName,
    ownerEmail,
    hubOrigin: resolveRequestOrigin(req),
    memoryPoolMb,
    isolatedMode,
  });
  const zip = createZipArchive(entries);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="noct-00_48-local-migration.zip"',
  );
  res.setHeader('Cache-Control', 'no-store');
  res.send(zip);
});

// Fallback JSON 404 for unknown /api routes so HTML never leaks into API calls
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({error: 'Endpoint /api não encontrado.'});
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('service-worker.js') || filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Service-Worker-Allowed', '/');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      } else if (filePath.endsWith('manifest.json')) {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      }
    },
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 3000;
  const server = createServer(app);
  server.on('upgrade', (req, socket, head) => {
    if (req.url?.startsWith('/api/live')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else if (req.url?.startsWith('/api/mesh/ws')) {
      meshWss.handleUpgrade(req, socket, head, (ws) => {
        meshWss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });
  server.listen(port, () => {
    console.log(`NOCT V12 Express+SSR listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
