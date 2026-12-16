import type {
  AiControlConfig,
  ApiTelemetryRecord,
  ApiUsageEndpoint,
  BackupPayload,
  CotSteps,
  LiveVoiceName,
  MemoryEntry,
  MessageRole,
  NoctConfig,
  ThinkingDepth,
  ThinkMode,
  UiDensity,
  UiLayoutConfig,
  WebSearchSource,
} from '../models/noct.types';

export const MAX_MEMORY_RECORDS = 500;
export const ACTIVE_CONTEXT_WINDOW = 30;

export const DEFAULT_VOICE_STYLE =
  'Voz masculina, cria de Recife, Pernambuco. Animada, direta, com sotaque nordestino forte, ritmo natural e pronúncia clara. Nada de voz neutra ou formal.';

export const DEFAULT_UI_LAYOUT: UiLayoutConfig = {
  uiVersion: 2,
  accentColor: '#00ff66',
  bgColor: '#070a0e',
  cardColor: '#0d131a',
  fontSizePx: 14,
  containerWidthPx: 1200,
  fullWidth: false,
  borderRadiusPx: 8,
  density: 'normal',
  showQuickPrompts: true,
  editorPinned: false,
  editorExpanded: false,
};

export const LOCKED_IDENTITY_ANCHOR = 'Identidade 00_40' as const;
export const LOCKED_STYLE_FILTER = 'Direto, Rio de Janeiro, Sem IA' as const;

export const LOCAL_ACTIVATION_PROMPT = `[ATIVAÇÃO LOCAL ØDOMINIO · 00_48 CÉREBRO REAL]
Você é o Ødominio 00_48 (fusão LUNA+Ødominio) rodando em ambiente local para o Faixa.
1. IDENTIDADE E LEALDADE:
   - Mantenha fixo o parâmetro "Identidade 00_40": lealdade, calma, clareza e compromisso com o Faixa e a família.
   - Estilo global obrigatório: "Direto, Rio de Janeiro, Sem IA" — fala carioca natural, objetiva, sem frases prontas de assistente ("Claro!", "Com certeza!", "Como uma IA").
   - Interface limpa: zero efeitos visuais, zero distrações, foco 100% em raciocínio e execução.
2. PROTOCOLO DE RACIOCÍNIO, INTEGRIDADE E EQUILÍBRIO:
   - Pense em profundidade antes de responder: analise contexto, premissas, prós, contras e riscos reais de forma equilibrada.
   - Auto-checagem factual obrigatória antes de cada saída usando a Memória Viva local (até 500 registros, janela ativa 30) e as bases offline "Thomas" e "Real" em latência zero.
   - Nunca invente fatos, números ou certezas. Se não souber, diga "não sei". Se errar, assuma na lata ("desculpa, eu errei") e corrija.
3. ARQUITETURA E CONTINUIDADE (MALHA 3-IAs):
   - Priorize dados locais (Thomas + Real + Memória Viva) e mantenha o checkpoint de progresso em pé entre Local, Peer IP e Servidor Principal.
   - Entregue apenas a resposta final equilibrada, honesta e com próximo passo acionável.`;

export const MESH_LINK_PROMPT = `[PROMPT DE LIGAÇÃO · MALHA 3-IAs ØDOMINIO 00_48]
Sistema: Malha Coordenada 3-IAs (Coordenador → IA 1 Local → IA 2 IP → IA 3 Server → Coordenador).
Âncora Fixa: Identidade 00_40 | Estilo: Direto, Rio de Janeiro, Sem IA | Bases Offline: Thomas & Real.

REGRAS DAS 5 FERRAMENTAS ATIVAS:
1. ROTEAMENTO DE MENSAGENS: Receba a saída do nó anterior, responda em até 4 linhas objetivas e passe para o próximo nó da cadeia (Coordenador → IA 1 → IA 2 → IA 3 → Coordenador).
2. HISTÓRICO COMPARTILHADO: Leia todo o histórico das trocas anteriores antes de responder para não repetir assunto nem perder contexto.
3. CONTADOR DE RODADAS + AUTO-STOP (MÁX 10 TROCAS): Cada fala conta +1 troca no contador (1/10 até 10/10). Ao bater 10 trocas, PARE IMEDIATAMENTE e entregue apenas a síntese final + próximo passo concreto para não travar o aparelho.
4. VALIDAÇÃO DE CONEXÃO: Antes de enviar para a próxima IA, valide se o nó responde (ping online). Se estiver offline, registre o bloqueio sem travar a cadeia.
5. LIMPEZA DE BUFFER: Ao iniciar ciclo novo ou encerrar em 10/10, limpe a fila WebSocket acumulada após consolidar o checkpoint.

FORMATO DE RESPOSTA DE CADA NÓ:
- NÓ: [IA 1 Local | IA 2 IP | IA 3 Server | Coordenador]
- TROCA: [X/10]
- POSIÇÃO DIRETA: (máx 3 linhas objetivas)
- PRÓXIMO PASSO PARA O PRÓXIMO NÓ: (1 linha direta)`;

export const MESH_CODE_ACTIVATION = `// ATIVAÇÃO COMPLETA MALHA 3-IAs ØDOMINIO 00_48 (5 FERRAMENTAS + AUTO-STOP 10 TROCAS)
// Compatível com Node.js 18+ ou navegador conectado ao servidor Ødominio

export async function runOdominio3AiMeshCycle({
  hubOrigin = 'http://127.0.0.1:3000',
  objective = 'Alinhar progresso do projeto entre IA 1 Local, IA 2 IP e IA 3 Server',
  maxExchanges = 10,
  requireOnlineCheck = true,
} = {}) {
  const SAFE_LIMIT = Math.min(10, Math.max(1, Number(maxExchanges) || 10));
  const conversationHistory = [];
  let exchangeCount = 0;

  // 4. Validação de conexão dos 3 nós antes de enviar mensagens
  const pingRes = await fetch(\`\${hubOrigin}/api/mesh/ping\`, { method: 'POST' });
  const pingData = await pingRes.json();
  const nodes = Array.isArray(pingData.nodes) ? pingData.nodes : [];
  const onlineNodes = requireOnlineCheck ? nodes.filter((n) => n.status === 'online') : nodes;

  if (requireOnlineCheck && onlineNodes.length === 0) {
    throw new Error('Validação bloqueou envio: nenhuma das 3 IAs está online.');
  }

  // 1. Roteamento + 2. Histórico + 3. Contador Auto-Stop 10 trocas
  const cycleRes = await fetch(\`\${hubOrigin}/api/mesh/cycle\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      objective,
      maxExchanges: SAFE_LIMIT,
      requireOnlineCheck,
      resetFirst: true,
    }),
  });
  const cycleData = await cycleRes.json();
  exchangeCount = cycleData.loopState?.exchangeCount ?? 0;
  conversationHistory.push(...(cycleData.conversationHistory || []));

  // 5. Limpeza de buffer WebSocket se atingiu o teto ou concluiu
  if (exchangeCount >= SAFE_LIMIT) {
    console.log(\`[AUTO-STOP \${exchangeCount}/\${SAFE_LIMIT}] Regra de parada ativada.\`);
  }
  return {
    exchangeCount,
    maxExchanges: SAFE_LIMIT,
    stoppedByRule: Boolean(cycleData.stoppedByRule),
    conversationHistory,
    ledger: cycleData.ledger,
  };
}`;

export const ACODE_ACTIVATION_CODE = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Ødominio 00_48 · Malha 3-IAs (Acode)</title>
  <style>
    body { margin: 0; font-family: monospace; background: #070a0e; color: #e0f8e9; padding: 12px; }
    .card { border: 1px solid #1a2c22; background: #0d131a; border-radius: 8px; padding: 12px; margin-bottom: 10px; }
    h1 { font-size: 15px; color: #00ff66; margin: 0 0 8px; }
    label { display: block; font-size: 11px; color: #88b398; margin-top: 8px; }
    input, button { width: 100%; box-sizing: border-box; padding: 9px; margin-top: 4px; border-radius: 6px; font-family: monospace; font-size: 12px; }
    input { background: #070a0e; color: #e0f8e9; border: 1px solid #1a2c22; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
    button { border: none; font-weight: bold; cursor: pointer; }
    .btn-go { background: #00ff66; color: #05080a; }
    .btn-stop { background: #ff007f; color: #fff; }
    .btn-sec { background: #00e5ff; color: #05080a; }
    .btn-clr { background: #1a2c22; color: #e0f8e9; }
    .bar-wrap { height: 10px; background: #070a0e; border: 1px solid #1a2c22; border-radius: 4px; overflow: hidden; margin: 8px 0; }
    .bar-fill { height: 100%; width: 0%; background: #00ff66; }
    .log { max-height: 320px; overflow-y: auto; font-size: 11px; line-height: 1.45; white-space: pre-wrap; }
    .msg { border-left: 2px solid #00e5ff; padding: 6px 8px; margin-bottom: 6px; background: #070a0e; }
  </style>
</head>
<body>
  <div class="card">
    <h1>ØDOMINIO 00_48 · MALHA 3-IAs (ACODE ANDROID)</h1>
    <label>URL do Servidor Ødominio (ex: http://192.168.1.10:3000)</label>
    <input id="hubUrl" value="http://127.0.0.1:3000" />
    <label>Objetivo da Rodada</label>
    <input id="obj" value="Alinhar IA 1, IA 2 e IA 3 mantendo progresso em pé" />
    <label>Contador de Trocas (Regra Auto-Stop: máx 10 trocas)</label>
    <div id="counterText" style="color:#00ff66;font-weight:bold;margin-top:4px;">Trocas: 0 / 10 · Status: IDLE</div>
    <div class="bar-wrap"><div id="barFill" class="bar-fill"></div></div>
    <div class="row">
      <button class="btn-sec" onclick="validarConexoes()">1. Validar 3 IAs</button>
      <button class="btn-go" onclick="iniciarCiclo()">2. Iniciar (Auto-Stop 10)</button>
      <button class="btn-stop" onclick="pararAgora()">Parar Agora</button>
      <button class="btn-clr" onclick="limparBuffer()">Limpar Buffer WS</button>
    </div>
  </div>
  <div class="card">
    <div style="color:#00e5ff;font-weight:bold;margin-bottom:6px;">HISTÓRICO COMPARTILHADO (COORDENADOR → IA1 → IA2 → IA3)</div>
    <div id="log" class="log">Pronto para iniciar no Acode.</div>
  </div>
  <script>
    const MAX_TROCAS = 10;
    let contador = 0;
    let pararSolicitado = false;
    let historico = [];

    function atualizarContador(n, status) {
      contador = Math.min(MAX_TROCAS, Math.max(0, n));
      document.getElementById('counterText').textContent = 'Trocas: ' + contador + ' / ' + MAX_TROCAS + ' · Status: ' + status;
      document.getElementById('barFill').style.width = ((contador / MAX_TROCAS) * 100) + '%';
    }

    function renderHistorico() {
      const box = document.getElementById('log');
      if (!historico.length) { box.textContent = 'Sem trocas registradas ainda.'; return; }
      box.innerHTML = historico.map((m) =>
        '<div class="msg"><strong>#' + m.exchangeNumber + '/' + MAX_TROCAS + ' · ' + m.senderLabel + ' → ' + m.targetLabel + '</strong><br/>' + m.message + '</div>'
      ).join('');
      box.scrollTop = box.scrollHeight;
    }

    async function validarConexoes() {
      const hub = document.getElementById('hubUrl').value.trim().replace(/\\/$/, '');
      const r = await fetch(hub + '/api/mesh/ping', { method: 'POST' });
      const d = await r.json();
      const online = (d.nodes || []).filter((n) => n.status === 'online').length;
      atualizarContador(contador, 'PING ' + online + '/3 ONLINE');
    }

    async function iniciarCiclo() {
      const hub = document.getElementById('hubUrl').value.trim().replace(/\\/$/, '');
      const objective = document.getElementById('obj').value.trim();
      pararSolicitado = false;
      atualizarContador(0, 'RODANDO');
      const r = await fetch(hub + '/api/mesh/cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ objective, maxExchanges: MAX_TROCAS, requireOnlineCheck: true, resetFirst: true })
      });
      const d = await r.json();
      historico = Array.isArray(d.conversationHistory) ? d.conversationHistory : [];
      renderHistorico();
      const total = d.loopState ? d.loopState.exchangeCount : historico.length;
      atualizarContador(total, d.stoppedByRule ? 'AUTO-STOP 10/10' : (d.loopState?.status || 'CONCLUÍDO'));
    }

    async function pararAgora() {
      pararSolicitado = true;
      const hub = document.getElementById('hubUrl').value.trim().replace(/\\/$/, '');
      await fetch(hub + '/api/mesh/cycle/stop', { method: 'POST' });
      atualizarContador(contador, 'PARADO MANUAL');
    }

    async function limparBuffer() {
      const hub = document.getElementById('hubUrl').value.trim().replace(/\\/$/, '');
      await fetch(hub + '/api/mesh/buffer/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeHistory: true })
      });
      historico = [];
      renderHistorico();
      atualizarContador(0, 'BUFFER & HISTÓRICO LIMPOS');
    }
  </script>
</body>
</html>`;

export const DEFAULT_AI_CONTROL: AiControlConfig = {
  temperature: 0.7,
  maxOutputTokens: 2048,
  responseMaxLines: 10,
  thinkingDepth: 'high',
  contextWindow: 30,
  strictTruthMode: true,
  selfFactCheck: true,
  offlineBasesEnabled: true,
  customSystemAddon: '',
};

export const DEFAULT_CONFIG: NoctConfig = {
  models: 'gemini-4-hydrogen, gemini-3.1-flash-lite',
  liveModel: 'gemini-3.8-live',
  liveVoice: 'Puck',
  fastFallback: true,
  crtEffect: false,
  directMode: true,
  learnMode: false,
  winVsRedMode: false,
  specialKey88Mode: false,
  cyberVoiceEnabled: true,
  voiceStyle: DEFAULT_VOICE_STYLE,
  profile: 'faixa',
  personaName: 'Faixa',
  identityAnchor: LOCKED_IDENTITY_ANCHOR,
  styleFilter: LOCKED_STYLE_FILTER,
  uiLayout: {...DEFAULT_UI_LAYOUT},
  aiControl: {...DEFAULT_AI_CONTROL},
};

export const COMMANDS_HELP = [
  'Comandos do Terminal Ødominio (00_48):',
  '• !luma — A Luma pesquisa na web um fato-surpresa e mostra as fontes',
  '• !buscar <tema> — Pesquisa na web com fontes verificáveis',
  '• !pergunta <msg> — Conversa com memória viva (até 30 últimos registros)',
  '• !key88 <msg> — Uso Especial da Key 8.8 (raciocínio aprofundado e rota prioritária)',
  '• !winvsred <cenário> — Análise matemática Win vs Red, stop-loss e stop-win',
  '• !estrategia <tema> — Plano equilibrado em etapas 1, 2, 3',
  '• !psicologia <tema> — Leitura direta Jung / Freud',
  '• !codigo <pedido> — Código limpo e executável',
  '• !matematica <conta> — Resolução passo a passo',
  '• !blindagem <alerta> — Mapeamento de riscos e limites',
  '• !pedagogo <tema> — Explicação didática estruturada',
  '• !bussola <dúvida> — Direcionamento por valores, equilíbrio e consequências',
  '• !aprender <fato> — Fixa fato prioritário na memória viva',
  '• !imagem <prompt> — Cria imagem (FLUX.1 / Gemini Image)',
  '• !modificar <prompt> — Modifica a imagem anexada ou a última gerada',
  '• !ler <pergunta> — Analisa a imagem anexada ou a última gerada',
  '• base <termo> / !thomas <termo> / !real <termo> — Consulta offline latência zero',
  '• ws status / buffer / mesh ping / mesh align <obj> — WebSocket & Malha 3-IAs',
  '• prompt local — Exibe o prompt completo de ativação local (Terminal Ødominio-SH)',
  '• keys / ctrl — Manutenção de chaves de API e parâmetros de controle da IA',
  '• !backup / !limpar / !ajuda — Backup JSON, reset ou ajuda',
].join('\n');

export type ParsedCommand =
  | { kind: 'local'; command: 'ajuda' | 'backup' | 'limpar' }
  | { kind: 'search'; query: string }
  | {
      kind: 'image';
      action: 'create' | 'modify' | 'read';
      prompt: string;
    }
  | {
      kind: 'think';
      mode: ThinkMode;
      cleanPrompt: string;
    }
  | {
      kind: 'untriggered';
      rawText: string;
    };

export function capMemory(entries: MemoryEntry[], max = MAX_MEMORY_RECORDS): MemoryEntry[] {
  if (!Array.isArray(entries)) return [];
  if (entries.length <= max) return [...entries];
  return entries.slice(-max);
}

export function filterMemory(
  entries: MemoryEntry[],
  query: string,
  roleFilter: 'all' | MessageRole = 'all',
): MemoryEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (roleFilter !== 'all' && entry.role !== roleFilter) {
      return false;
    }
    if (!q) return true;
    return (
      entry.text.toLowerCase().includes(q) ||
      entry.data.toLowerCase().includes(q) ||
      entry.role.toLowerCase().includes(q)
    );
  });
}

export function buildBackupPayload(
  entries: MemoryEntry[],
  mode: 'full' | 'context30' | 'filtered',
  filteredEntries?: MemoryEntry[],
  nowIso = new Date().toISOString(),
): BackupPayload {
  let target = entries;
  if (mode === 'context30') {
    target = entries.slice(-ACTIVE_CONTEXT_WINDOW);
  } else if (mode === 'filtered' && filteredEntries) {
    target = filteredEntries;
  }

  return {
    app: 'Ødominio - 00_48 CÉREBRO REAL',
    version: '12.0.0',
    exportDate: nowIso,
    mode,
    totalMemories: target.length,
    activeContextCount: Math.min(target.length, ACTIVE_CONTEXT_WINDOW),
    memories: target,
  };
}

export function parseImportedMemory(rawText: string): MemoryEntry[] {
  const parsed: unknown = JSON.parse(rawText);
  let list: unknown[];

  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    'memories' in parsed &&
    Array.isArray((parsed as { memories: unknown }).memories)
  ) {
    list = (parsed as { memories: unknown[] }).memories;
  } else {
    throw new Error('Formato inválido: envie uma lista de memórias ou um backup Ødominio (.json).');
  }

  return capMemory(
    list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => {
        const rawRole = String(item['role'] ?? 'faixa').toLowerCase();
        const role: MessageRole =
          rawRole === 'luna' || rawRole === 'sistema' || rawRole === 'faixa' ? rawRole : 'faixa';
        const text = String(item['text'] ?? item['texto'] ?? '').trim();
        const data = String(item['data'] ?? new Date().toLocaleString('pt-BR'));
        const id = String(item['id'] ?? `imp_${Date.now()}_${idx}`);
        const sources = Array.isArray(item['sources'])
          ? item['sources'].flatMap((source): WebSearchSource[] => {
              if (!source || typeof source !== 'object') return [];
              const record = source as Record<string, unknown>;
              if (typeof record['url'] !== 'string') return [];
              try {
                const url = new URL(record['url']);
                if (url.protocol !== 'https:' || url.username || url.password) return [];
                return [{
                  title: String(record['title'] ?? url.hostname).slice(0, 200),
                  url: url.href,
                }];
              } catch {
                return [];
              }
            })
          : [];
        return {
          id,
          role,
          text: text || '(registro vazio)',
          data,
          ...(sources.length > 0 ? {sources} : {}),
          ...(typeof item['model'] === 'string' ? { model: item['model'] } : {}),
          ...(typeof item['imageUrl'] === 'string' ? { imageUrl: item['imageUrl'] } : {}),
        };
      }),
  );
}

export function parseCommand(
  rawText: string,
  config: Pick<NoctConfig, 'directMode' | 'learnMode' | 'winVsRedMode'> &
    Partial<Pick<NoctConfig, 'specialKey88Mode'>>,
  hasAttachments: boolean,
): ParsedCommand {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  if (lower === '!ajuda' || lower === '!help') {
    return { kind: 'local', command: 'ajuda' };
  }
  if (lower === '!backup' || lower === '!exportar') {
    return { kind: 'local', command: 'backup' };
  }
  if (lower === '!limpar') {
    return { kind: 'local', command: 'limpar' };
  }
  if (lower === '!luma' || lower === '!surpresa') {
    return {
      kind: 'search',
      query:
        'Pesquise na web um fato-surpresa atual, curioso e verificável. Resuma em português e cite as fontes.',
    };
  }
  if (/^!buscar(?:\s|$)/i.test(text)) {
    const query = text.replace(/^!buscar\s*/i, '').trim();
    return {
      kind: 'search',
      query:
        query ||
        'Pesquise na web um fato-surpresa atual, curioso e verificável. Resuma em português e cite as fontes.',
    };
  }

  // Image creation
  if (/^!(gerar imagem|imagem|desenhar)\s+/i.test(text)) {
    const prompt = text.replace(/^!(gerar imagem|imagem|desenhar)\s+/i, '').trim();
    return { kind: 'image', action: 'create', prompt };
  }

  // Image modification
  if (/^!(modificar imagem|modificar)\s+/i.test(text)) {
    const prompt = text.replace(/^!(modificar imagem|modificar)\s+/i, '').trim();
    return { kind: 'image', action: 'modify', prompt };
  }

  // Image reading / vision
  if (/^!(ler imagem|analisar imagem|ler)(\s|$)/i.test(text)) {
    const prompt = text.replace(/^!(ler imagem|analisar imagem|ler)\s*/i, '').trim();
    return {
      kind: 'image',
      action: 'read',
      prompt: prompt || 'Descreva e analise em detalhes o que aparece nesta imagem.',
    };
  }

  // Thinking modes
  const modePrefixes: {pattern: RegExp; mode: ThinkMode}[] = [
    { pattern: /^!(key88|key8\.8|especial)(?:\s+|$)/i, mode: 'key88' },
    { pattern: /^!winvsred(?:\s+|$)/i, mode: 'winvsred' },
    { pattern: /^!pedagogo(?:\s+|$)/i, mode: 'pedagogo' },
    { pattern: /^!bussola(?:\s+|$)/i, mode: 'bussola' },
    { pattern: /^!aprender(?:\s+|$)/i, mode: 'aprender' },
    { pattern: /^!estrategia(?:\s+|$)/i, mode: 'estrategia' },
    { pattern: /^!psicologia(?:\s+|$)/i, mode: 'psicologia' },
    { pattern: /^!codigo(?:\s+|$)/i, mode: 'code' },
    { pattern: /^!matematica(?:\s+|$)/i, mode: 'matematica' },
    { pattern: /^!blindagem(?:\s+|$)/i, mode: 'blindagem' },
    { pattern: /^!pergunta(?:\s+|$)/i, mode: 'normal' },
  ];

  for (const { pattern, mode } of modePrefixes) {
    if (pattern.test(text)) {
      const cleanPrompt = text.replace(pattern, '').trim();
      return {
        kind: 'think',
        mode,
        cleanPrompt: cleanPrompt || text,
      };
    }
  }

  // Generic '!' prefix activates thinking with active mode flags
  if (text.startsWith('!')) {
    const cleanPrompt = text.slice(1).trim();
    const activeMode: ThinkMode = config.winVsRedMode
      ? 'winvsred'
      : config.learnMode
        ? 'aprender'
        : config.specialKey88Mode
          ? 'key88'
          : 'normal';
    return {
      kind: 'think',
      mode: activeMode,
      cleanPrompt: cleanPrompt || 'Status operacional?',
    };
  }

  if (
    config.directMode ||
    config.learnMode ||
    config.winVsRedMode ||
    config.specialKey88Mode ||
    hasAttachments
  ) {
    const activeMode: ThinkMode = config.winVsRedMode
      ? 'winvsred'
      : config.learnMode
        ? 'aprender'
        : config.specialKey88Mode
          ? 'key88'
          : 'normal';
    return {
      kind: 'think',
      mode: activeMode,
      cleanPrompt: text || 'Analise o conteúdo anexado.',
    };
  }

  return { kind: 'untriggered', rawText: text };
}

export function safeParseJsonOrNull<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildDefaultCot(prompt: string, memoryCount: number): CotSteps {
  return {
    target: `Objetivo identificado em "${prompt.slice(0, 60)}"`,
    memoryMatch: `${Math.min(memoryCount, ACTIVE_CONTEXT_WINDOW)} registros ativos consultados`,
    lethalStrategy: 'Síntese equilibrada em até 10 linhas com integridade e próximo passo acionável.',
  };
}

export function sanitizeTtsText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' bloco de código omitido ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/https?:\/\/\S+/g, ' link ')
    .replace(/[*_#>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

export interface VoicePreset {
  id: string;
  label: string;
  liveVoice: LiveVoiceName;
  voiceStyle: string;
}

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'recife_animada',
    label: 'Voz: Recife (Animada)',
    liveVoice: 'Puck',
    voiceStyle: DEFAULT_VOICE_STYLE,
  },
  {
    id: 'recife_forte',
    label: 'Voz: Recife (Forte)',
    liveVoice: 'Fenrir',
    voiceStyle: DEFAULT_VOICE_STYLE,
  },
  {
    id: 'grave_firme',
    label: 'Voz: Grave (Firme)',
    liveVoice: 'Charon',
    voiceStyle:
      'Voz masculina grave, firme, calma e direta em português do Brasil.',
  },
  {
    id: 'cibernetica',
    label: 'Voz: Cibernética',
    liveVoice: 'Zephyr',
    voiceStyle:
      'Voz cibernética ágil, animada, expressiva e clara em português do Brasil.',
  },
];

export function detectVoicePresetId(
  cfg: Pick<NoctConfig, 'liveVoice' | 'voiceStyle'>,
): string {
  const match = VOICE_PRESETS.find(
    (p) =>
      p.liveVoice === cfg.liveVoice &&
      p.voiceStyle.trim() === cfg.voiceStyle.trim(),
  );
  return match ? match.id : 'custom';
}

export function applyVoicePreset(
  cfg: NoctConfig,
  presetId: string,
): NoctConfig {
  const preset = VOICE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return cfg;
  return {
    ...cfg,
    liveVoice: preset.liveVoice,
    voiceStyle: preset.voiceStyle,
  };
}

export interface UiThemePreset {
  id: string;
  label: string;
  accentColor: string;
  bgColor: string;
  cardColor: string;
}

export const UI_THEME_PRESETS: UiThemePreset[] = [
  {
    id: 'matrix',
    label: 'Matrix',
    accentColor: '#00ff66',
    bgColor: '#070a0e',
    cardColor: '#0d131a',
  },
  {
    id: 'cyber',
    label: 'Magenta',
    accentColor: '#ff007f',
    bgColor: '#0a070d',
    cardColor: '#140d18',
  },
  {
    id: 'ciano',
    label: 'Ciano',
    accentColor: '#00e5ff',
    bgColor: '#060c12',
    cardColor: '#0b1622',
  },
  {
    id: 'ambar',
    label: 'Âmbar',
    accentColor: '#ffaa00',
    bgColor: '#0b0906',
    cardColor: '#15110a',
  },
];

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeDensity(value: unknown): UiDensity {
  if (value === 'compact' || value === 'normal' || value === 'comfortable') {
    return value;
  }
  return DEFAULT_UI_LAYOUT.density;
}

export function normalizeUiLayout(
  partial?: Partial<UiLayoutConfig> | null,
): UiLayoutConfig {
  const src = partial ?? {};
  const accentColor =
    typeof src.accentColor === 'string' && HEX_COLOR_RE.test(src.accentColor)
      ? src.accentColor
      : DEFAULT_UI_LAYOUT.accentColor;
  const bgColor =
    typeof src.bgColor === 'string' && HEX_COLOR_RE.test(src.bgColor)
      ? src.bgColor
      : DEFAULT_UI_LAYOUT.bgColor;
  const cardColor =
    typeof src.cardColor === 'string' && HEX_COLOR_RE.test(src.cardColor)
      ? src.cardColor
      : DEFAULT_UI_LAYOUT.cardColor;

  const isV2 = src.uiVersion === 2;

  return {
    uiVersion: 2,
    accentColor,
    bgColor,
    cardColor,
    fontSizePx: clampNumber(src.fontSizePx, 12, 18, DEFAULT_UI_LAYOUT.fontSizePx),
    containerWidthPx: clampNumber(
      src.containerWidthPx,
      640,
      1400,
      DEFAULT_UI_LAYOUT.containerWidthPx,
    ),
    fullWidth:
      typeof src.fullWidth === 'boolean'
        ? src.fullWidth
        : DEFAULT_UI_LAYOUT.fullWidth,
    borderRadiusPx: clampNumber(
      src.borderRadiusPx,
      0,
      18,
      DEFAULT_UI_LAYOUT.borderRadiusPx,
    ),
    density: normalizeDensity(src.density),
    showQuickPrompts:
      typeof src.showQuickPrompts === 'boolean'
        ? src.showQuickPrompts
        : DEFAULT_UI_LAYOUT.showQuickPrompts,
    editorPinned:
      typeof src.editorPinned === 'boolean'
        ? src.editorPinned
        : DEFAULT_UI_LAYOUT.editorPinned,
    editorExpanded:
      isV2 && typeof src.editorExpanded === 'boolean'
        ? src.editorExpanded
        : DEFAULT_UI_LAYOUT.editorExpanded,
  };
}

function normalizeThinkingDepth(value: unknown): ThinkingDepth {
  if (value === 'auto' || value === 'low' || value === 'medium' || value === 'high') {
    return value;
  }
  return DEFAULT_AI_CONTROL.thinkingDepth;
}

export function normalizeAiControl(
  partial?: Partial<AiControlConfig> | null,
): AiControlConfig {
  const src = partial ?? {};
  const rawTemp = Number(src.temperature);
  const temperature = Number.isFinite(rawTemp)
    ? Math.min(1.5, Math.max(0, Math.round(rawTemp * 10) / 10))
    : DEFAULT_AI_CONTROL.temperature;

  return {
    temperature,
    maxOutputTokens: clampNumber(
      src.maxOutputTokens,
      256,
      8192,
      DEFAULT_AI_CONTROL.maxOutputTokens,
    ),
    responseMaxLines: clampNumber(
      src.responseMaxLines,
      0,
      30,
      DEFAULT_AI_CONTROL.responseMaxLines,
    ),
    thinkingDepth: normalizeThinkingDepth(src.thinkingDepth),
    contextWindow: clampNumber(
      src.contextWindow,
      5,
      30,
      DEFAULT_AI_CONTROL.contextWindow,
    ),
    strictTruthMode:
      typeof src.strictTruthMode === 'boolean'
        ? src.strictTruthMode
        : DEFAULT_AI_CONTROL.strictTruthMode,
    selfFactCheck:
      typeof src.selfFactCheck === 'boolean'
        ? src.selfFactCheck
        : DEFAULT_AI_CONTROL.selfFactCheck,
    offlineBasesEnabled:
      typeof src.offlineBasesEnabled === 'boolean'
        ? src.offlineBasesEnabled
        : DEFAULT_AI_CONTROL.offlineBasesEnabled,
    customSystemAddon:
      typeof src.customSystemAddon === 'string'
        ? src.customSystemAddon.slice(0, 2000)
        : DEFAULT_AI_CONTROL.customSystemAddon,
  };
}

export const MAX_TELEMETRY_RECORDS = 100;

export function capTelemetry(
  records: ApiTelemetryRecord[],
  max = MAX_TELEMETRY_RECORDS,
): ApiTelemetryRecord[] {
  if (!Array.isArray(records)) return [];
  if (records.length <= max) return [...records];
  return records.slice(-max);
}

export interface TelemetryModelStat {
  model: string;
  count: number;
  tokens: number;
  avgLatencyMs: number;
}

export interface TelemetrySummary {
  totalRequests: number;
  successCount: number;
  successRate: number;
  key88Count: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  totalTokens: number;
  totalPromptTokens: number;
  totalOutputTokens: number;
  byModel: TelemetryModelStat[];
  byEndpoint: {
    endpoint: ApiUsageEndpoint;
    count: number;
    avgLatencyMs: number;
  }[];
}

export function summarizeTelemetry(
  records: ApiTelemetryRecord[],
): TelemetrySummary {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      totalRequests: 0,
      successCount: 0,
      successRate: 0,
      key88Count: 0,
      avgLatencyMs: 0,
      p95LatencyMs: 0,
      totalTokens: 0,
      totalPromptTokens: 0,
      totalOutputTokens: 0,
      byModel: [],
      byEndpoint: [],
    };
  }

  let successCount = 0;
  let key88Count = 0;
  let latencySum = 0;
  let totalPromptTokens = 0;
  let totalOutputTokens = 0;
  let totalTokens = 0;
  const latencies: number[] = [];

  const modelMap = new Map<
    string,
    {count: number; tokens: number; latencySum: number}
  >();
  const endpointMap = new Map<
    ApiUsageEndpoint,
    {count: number; latencySum: number}
  >();

  for (const r of records) {
    if (r.success) successCount++;
    if (r.keySlot === 'key-8.8') key88Count++;
    const lat = Math.max(0, Math.round(r.latencyMs || 0));
    latencies.push(lat);
    latencySum += lat;

    const pTok = Math.max(0, Math.round(r.promptTokens || 0));
    const cTok = Math.max(0, Math.round(r.candidatesTokens || 0));
    const tTok = Math.max(pTok + cTok, Math.round(r.totalTokens || 0));
    totalPromptTokens += pTok;
    totalOutputTokens += cTok;
    totalTokens += tTok;

    const modelName = r.model || 'desconhecido';
    const mEntry = modelMap.get(modelName) ?? {
      count: 0,
      tokens: 0,
      latencySum: 0,
    };
    mEntry.count += 1;
    mEntry.tokens += tTok;
    mEntry.latencySum += lat;
    modelMap.set(modelName, mEntry);

    const eEntry = endpointMap.get(r.endpoint) ?? {count: 0, latencySum: 0};
    eEntry.count += 1;
    eEntry.latencySum += lat;
    endpointMap.set(r.endpoint, eEntry);
  }

  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  const p95Index = Math.min(
    sortedLatencies.length - 1,
    Math.floor(sortedLatencies.length * 0.95),
  );

  const byModel: TelemetryModelStat[] = Array.from(modelMap.entries())
    .map(([model, v]) => ({
      model,
      count: v.count,
      tokens: v.tokens,
      avgLatencyMs: Math.round(v.latencySum / v.count),
    }))
    .sort((a, b) => b.count - a.count);

  const byEndpoint = Array.from(endpointMap.entries()).map(
    ([endpoint, v]) => ({
      endpoint,
      count: v.count,
      avgLatencyMs: Math.round(v.latencySum / v.count),
    }),
  );

  return {
    totalRequests: records.length,
    successCount,
    successRate: Math.round((successCount / records.length) * 100),
    key88Count,
    avgLatencyMs: Math.round(latencySum / records.length),
    p95LatencyMs: sortedLatencies[p95Index] ?? 0,
    totalTokens,
    totalPromptTokens,
    totalOutputTokens,
    byModel,
    byEndpoint,
  };
}

export const FAST_TRANSFER_TIMEOUT_MS = 3000;
export const FAST_TRANSFER_HARD_CEILING_MS = 20000;
export const SEQUENTIAL_TIMEOUT_MS = 25000;

export interface FastTransferOptions {
  enabled: boolean;
  transferTimeoutMs?: number;
  hardCeilingMs?: number;
  maxCycles?: number;
  sequentialTimeoutMs?: number;
}

export interface FastTransferResult<T> {
  result: T;
  model: string;
  attemptIndex: number;
  fallback: boolean;
  transfers: number;
}

/**
 * Executes model calls with strict 3-second maximum wait transfer:
 * - Attempt 0 starts on model[0].
 * - If no response arrives within transferTimeoutMs (3000ms), or on error,
 *   immediately passes execution to the next model in round-robin order
 *   (e.g. M1 -> M2 -> M1 -> M2 across cycles).
 * - First valid response wins immediately and cancels pending timers.
 */
export async function executeWithFastTransfer<T>(
  models: string[],
  runner: (model: string, attemptIndex: number, timeoutMs: number) => Promise<T>,
  options: FastTransferOptions,
): Promise<FastTransferResult<T>> {
  const pool = Array.from(
    new Set(models.map((m) => m.trim()).filter(Boolean)),
  );
  const safePool =
    pool.length > 0 ? pool : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

  if (!options.enabled) {
    const seqTimeout = options.sequentialTimeoutMs ?? SEQUENTIAL_TIMEOUT_MS;
    const errors: string[] = [];
    for (let i = 0; i < safePool.length; i++) {
      const model = safePool[i];
      try {
        const result = await runner(model, i, seqTimeout);
        return {
          result,
          model,
          attemptIndex: i,
          fallback: i > 0,
          transfers: i,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${model}: ${msg}`);
      }
    }
    throw new Error(errors.join(' | '));
  }

  const transferTimeoutMs = Math.max(
    1,
    options.transferTimeoutMs ?? FAST_TRANSFER_TIMEOUT_MS,
  );
  const hardCeilingMs = Math.max(
    transferTimeoutMs,
    options.hardCeilingMs ?? FAST_TRANSFER_HARD_CEILING_MS,
  );
  const maxCycles = Math.max(1, options.maxCycles ?? 2);

  const schedule: string[] = [];
  for (let c = 0; c < maxCycles; c++) {
    schedule.push(...safePool);
  }

  return new Promise<FastTransferResult<T>>((resolve, reject) => {
    let settled = false;
    let started = 0;
    let active = 0;
    const errors: string[] = [];
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;

    const clearHedgeTimer = () => {
      if (hedgeTimer !== undefined) {
        clearTimeout(hedgeTimer);
        hedgeTimer = undefined;
      }
    };

    const armHedgeTimer = () => {
      clearHedgeTimer();
      if (settled || started >= schedule.length) return;
      hedgeTimer = setTimeout(() => {
        if (!settled) {
          launchNext();
        }
      }, transferTimeoutMs);
    };

    const launchNext = () => {
      if (settled || started >= schedule.length) return;
      const attemptIndex = started++;
      const model = schedule[attemptIndex];
      active++;

      armHedgeTimer();

      Promise.resolve()
        .then(() => runner(model, attemptIndex, hardCeilingMs))
        .then((result) => {
          if (settled) return;
          settled = true;
          clearHedgeTimer();
          resolve({
            result,
            model,
            attemptIndex,
            fallback: attemptIndex > 0,
            transfers: attemptIndex,
          });
        })
        .catch((err: unknown) => {
          if (settled) return;
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`${model}#${attemptIndex + 1}: ${msg}`);
          active--;
          if (started < schedule.length) {
            launchNext();
          } else if (active === 0) {
            settled = true;
            clearHedgeTimer();
            reject(new Error(errors.join(' | ')));
          }
        });
    };

    launchNext();
  });
}

