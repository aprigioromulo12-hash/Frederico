import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACODE_ACTIVATION_CODE,
  applyVoicePreset,
  buildBackupPayload,
  capMemory,
  capTelemetry,
  DEFAULT_AI_CONTROL,
  DEFAULT_CONFIG,
  DEFAULT_UI_LAYOUT,
  detectVoicePresetId,
  executeWithFastTransfer,
  FAST_TRANSFER_TIMEOUT_MS,
  filterMemory,
  formatBytes,
  LOCAL_ACTIVATION_PROMPT,
  MAX_MEMORY_RECORDS,
  MESH_CODE_ACTIVATION,
  MESH_LINK_PROMPT,
  normalizeUiLayout,
  parseCommand,
  parseImportedMemory,
  safeParseJsonOrNull,
  sanitizeTtsText,
  summarizeTelemetry,
} from './noct-logic';
import type {ApiTelemetryRecord, MemoryEntry} from '../models/noct.types';

test('parseCommand recognizes local system commands', () => {
  const cfg = { directMode: false, learnMode: false, winVsRedMode: false };
  assert.deepEqual(parseCommand('!ajuda', cfg, false), { kind: 'local', command: 'ajuda' });
  assert.deepEqual(parseCommand('!backup', cfg, false), { kind: 'local', command: 'backup' });
  assert.deepEqual(parseCommand('!exportar', cfg, false), { kind: 'local', command: 'backup' });
  assert.deepEqual(parseCommand('!limpar', cfg, false), { kind: 'local', command: 'limpar' });
});

test('Luma and web search commands request online research', () => {
  const cfg = {directMode: false, learnMode: false, winVsRedMode: false};
  assert.deepEqual(parseCommand('!luma', cfg, false), {
    kind: 'search',
    query: 'Pesquise na web um fato-surpresa atual, curioso e verificável. Resuma em português e cite as fontes.',
  });
  assert.deepEqual(parseCommand('!buscar clima de Recife hoje', cfg, false), {
    kind: 'search',
    query: 'clima de Recife hoje',
  });
  assert.equal(parseCommand('!buscar', cfg, false).kind, 'search');
});

test('parseCommand handles image commands (create, modify, read)', () => {
  const cfg = { directMode: false, learnMode: false, winVsRedMode: false };
  assert.deepEqual(parseCommand('!imagem gato astronauta', cfg, false), {
    kind: 'image',
    action: 'create',
    prompt: 'gato astronauta',
  });
  assert.deepEqual(parseCommand('!gerar imagem cidade neon', cfg, false), {
    kind: 'image',
    action: 'create',
    prompt: 'cidade neon',
  });
  assert.deepEqual(parseCommand('!modificar estilo aquarela', cfg, false), {
    kind: 'image',
    action: 'modify',
    prompt: 'estilo aquarela',
  });
  assert.deepEqual(parseCommand('!ler o que tem aqui?', cfg, false), {
    kind: 'image',
    action: 'read',
    prompt: 'o que tem aqui?',
  });
});

test('parseCommand routes tactical modes and respects directMode vs untriggered', () => {
  const offCfg = { directMode: false, learnMode: false, winVsRedMode: false };
  assert.deepEqual(parseCommand('anotação simples', offCfg, false), {
    kind: 'untriggered',
    rawText: 'anotação simples',
  });
  assert.deepEqual(parseCommand('!oi luna', offCfg, false), {
    kind: 'think',
    mode: 'normal',
    cleanPrompt: 'oi luna',
  });
  assert.deepEqual(parseCommand('!winvsred entrada BTC', offCfg, false), {
    kind: 'think',
    mode: 'winvsred',
    cleanPrompt: 'entrada BTC',
  });

  const onCfg = { directMode: true, learnMode: false, winVsRedMode: false };
  assert.deepEqual(parseCommand('oi direto', onCfg, false), {
    kind: 'think',
    mode: 'normal',
    cleanPrompt: 'oi direto',
  });

  const winCfg = { directMode: false, learnMode: false, winVsRedMode: true };
  assert.deepEqual(parseCommand('banca 1000', winCfg, false), {
    kind: 'think',
    mode: 'winvsred',
    cleanPrompt: 'banca 1000',
  });

  assert.deepEqual(parseCommand('!key88 análise prioritária', offCfg, false), {
    kind: 'think',
    mode: 'key88',
    cleanPrompt: 'análise prioritária',
  });
  assert.deepEqual(parseCommand('!especial plano mestre', offCfg, false), {
    kind: 'think',
    mode: 'key88',
    cleanPrompt: 'plano mestre',
  });

  const key88Cfg = {
    directMode: false,
    learnMode: false,
    winVsRedMode: false,
    specialKey88Mode: true,
  };
  assert.deepEqual(parseCommand('executar leitura especial', key88Cfg, false), {
    kind: 'think',
    mode: 'key88',
    cleanPrompt: 'executar leitura especial',
  });
});

test('capMemory strictly preserves at most 500 newest records', () => {
  const items: MemoryEntry[] = Array.from({ length: 525 }, (_, i) => ({
    id: `m_${i}`,
    role: 'faixa',
    text: `msg ${i}`,
    data: '12/11/2026',
  }));
  const capped = capMemory(items);
  assert.equal(capped.length, MAX_MEMORY_RECORDS);
  assert.equal(capped[0].id, 'm_25');
  assert.equal(capped[capped.length - 1].id, 'm_524');
});

test('filterMemory filters by text query and role', () => {
  const items: MemoryEntry[] = [
    { id: '1', role: 'faixa', text: 'Plano de treino', data: '10:00' },
    { id: '2', role: 'luna', text: 'Foco em consistência', data: '10:01' },
    { id: '3', role: 'faixa', text: 'Revisão de código', data: '10:02' },
  ];
  assert.equal(filterMemory(items, 'treino', 'all').length, 1);
  assert.equal(filterMemory(items, '', 'luna').length, 1);
  assert.equal(filterMemory(items, 'código', 'luna').length, 0);
});

test('buildBackupPayload and parseImportedMemory round-trip cleanly', () => {
  const items: MemoryEntry[] = [
    { id: '1', role: 'faixa', text: 'Oi Ødominio', data: '11:00' },
    {
      id: '2',
      role: 'luna',
      text: 'Na escuta, Faixa.',
      data: '11:01',
      sources: [{title: 'NASA', url: 'https://science.nasa.gov/'}],
    },
  ];
  const payload = buildBackupPayload(items, 'full', undefined, '2026-11-12T12:00:00.000Z');
  assert.equal(payload.totalMemories, 2);
  assert.equal(payload.activeContextCount, 2);

  const imported = parseImportedMemory(JSON.stringify(payload));
  assert.equal(imported.length, 2);
  assert.equal(imported[1].role, 'luna');
  assert.equal(imported[1].text, 'Na escuta, Faixa.');
  assert.deepEqual(imported[1].sources, [
    {title: 'NASA', url: 'https://science.nasa.gov/'},
  ]);

  assert.throws(() => parseImportedMemory('{"invalid": true}'));
});

test('safeParseJsonOrNull handles HTML error payloads without throwing', () => {
  assert.equal(safeParseJsonOrNull('<html><body>502 Bad Gateway</body></html>'), null);
  assert.deepEqual(safeParseJsonOrNull<{ ok: boolean }>('{"ok": true}'), { ok: true });
  assert.equal(formatBytes(1536), '1.5 KB');
});

test('DEFAULT_CONFIG includes Recife Pernambuco voiceStyle and sanitizeTtsText cleans markdown', () => {
  assert.match(DEFAULT_CONFIG.voiceStyle, /Recife, Pernambuco/i);
  assert.match(DEFAULT_CONFIG.voiceStyle, /sotaque nordestino forte/i);
  const cleaned = sanitizeTtsText('**Visse**, olha o código ```const x = 1;``` e https://exemplo.com');
  assert.equal(cleaned, 'Visse , olha o código bloco de código omitido e link');
});

test('voice preset detection and switching works cleanly', () => {
  assert.equal(detectVoicePresetId(DEFAULT_CONFIG), 'recife_animada');
  const updated = applyVoicePreset(DEFAULT_CONFIG, 'grave_firme');
  assert.equal(updated.liveVoice, 'Charon');
  assert.equal(detectVoicePresetId(updated), 'grave_firme');
  const custom = {...updated, voiceStyle: 'Estilo próprio'};
  assert.equal(detectVoicePresetId(custom), 'custom');
});

test('normalizeUiLayout clamps dimensions, validates hex colors, and preserves pinned state', () => {
  const normalized = normalizeUiLayout({
    uiVersion: 2,
    accentColor: 'not-a-hex',
    bgColor: '#101820',
    fontSizePx: 99,
    containerWidthPx: 200,
    borderRadiusPx: -5,
    density: 'compact',
    editorPinned: true,
    editorExpanded: true,
  });

  assert.equal(normalized.uiVersion, 2);
  assert.equal(normalized.accentColor, DEFAULT_UI_LAYOUT.accentColor);
  assert.equal(normalized.bgColor, '#101820');
  assert.equal(normalized.fontSizePx, 18);
  assert.equal(normalized.containerWidthPx, 640);
  assert.equal(normalized.borderRadiusPx, 0);
  assert.equal(normalized.density, 'compact');
  assert.equal(normalized.editorPinned, true);
  assert.equal(normalized.editorExpanded, true);
});

test('capTelemetry and summarizeTelemetry compute accurate latency, tokens, and model breakdown', () => {
  const sample: ApiTelemetryRecord[] = [
    {
      id: 't1',
      timestamp: '2026-11-13T10:00:00.000Z',
      label: '10:00:00',
      endpoint: 'think',
      model: 'gemini-4-hydrogen',
      latencyMs: 620,
      promptTokens: 120,
      candidatesTokens: 80,
      totalTokens: 200,
      success: true,
      keySlot: 'key-8.8',
    },
    {
      id: 't2',
      timestamp: '2026-11-13T10:01:00.000Z',
      label: '10:01:00',
      endpoint: 'think',
      model: 'gemini-3.1-flash-lite',
      latencyMs: 380,
      promptTokens: 100,
      candidatesTokens: 50,
      totalTokens: 150,
      success: true,
      fallback: true,
      keySlot: 'standard',
    },
    {
      id: 't3',
      timestamp: '2026-11-13T10:02:00.000Z',
      label: '10:02:00',
      endpoint: 'tts',
      model: 'gemini-3.8-flash-lite-tts',
      latencyMs: 1100,
      promptTokens: 40,
      candidatesTokens: 0,
      totalTokens: 40,
      success: false,
    },
  ];

  const summary = summarizeTelemetry(sample);
  assert.equal(summary.totalRequests, 3);
  assert.equal(summary.successCount, 2);
  assert.equal(summary.successRate, 67);
  assert.equal(summary.key88Count, 1);
  assert.equal(summary.avgLatencyMs, 700);
  assert.equal(summary.p95LatencyMs, 1100);
  assert.equal(summary.totalPromptTokens, 260);
  assert.equal(summary.totalOutputTokens, 130);
  assert.equal(summary.totalTokens, 390);
  assert.equal(summary.byModel.length, 3);

  const many = Array.from({length: 120}, (_, i) => ({...sample[0], id: `x_${i}`}));
  const capped = capTelemetry(many);
  assert.equal(capped.length, 100);
  assert.equal(capped[0].id, 'x_20');
});

test('executeWithFastTransfer defaults to 3000ms and transfers to next model when first stalls', async () => {
  assert.equal(FAST_TRANSFER_TIMEOUT_MS, 3000);
  assert.equal(DEFAULT_CONFIG.fastFallback, true);

  const started: {model: string; attempt: number}[] = [];
  const res = await executeWithFastTransfer(
    ['model-one', 'model-two'],
    (model, attempt) => {
      started.push({model, attempt});
      return new Promise((resolve) => {
        // model-one hangs longer than transferTimeoutMs; model-two replies fast
        const delay = model === 'model-one' ? 250 : 10;
        setTimeout(() => resolve(`ok:${model}:${attempt}`), delay);
      });
    },
    {enabled: true, transferTimeoutMs: 25, hardCeilingMs: 500, maxCycles: 2},
  );

  assert.equal(res.model, 'model-two');
  assert.equal(res.attemptIndex, 1);
  assert.equal(res.fallback, true);
  assert.equal(res.transfers, 1);
  assert.equal(res.result, 'ok:model-two:1');
  assert.deepEqual(
    started.map((s) => s.model),
    ['model-one', 'model-two'],
  );
});

test('executeWithFastTransfer cycles back to model 1 then model 2 when earlier attempts fail or stall', async () => {
  const sequence: string[] = [];
  const res = await executeWithFastTransfer(
    ['model-one', 'model-two'],
    async (model, attempt) => {
      sequence.push(`${model}#${attempt}`);
      if (attempt < 3) {
        // First 3 attempts fail or stall beyond transferTimeoutMs
        if (attempt === 0 || attempt === 1) {
          throw new Error(`falhou ${attempt}`);
        }
        await new Promise((r) => setTimeout(r, 200));
        return 'late-one';
      }
      return 'won-on-fourth';
    },
    {enabled: true, transferTimeoutMs: 20, hardCeilingMs: 500, maxCycles: 2},
  );

  assert.deepEqual(sequence, [
    'model-one#0',
    'model-two#1',
    'model-one#2',
    'model-two#3',
  ]);
  assert.equal(res.model, 'model-two');
  assert.equal(res.attemptIndex, 3);
  assert.equal(res.fallback, true);
  assert.equal(res.result, 'won-on-fourth');
});

test('executeWithFastTransfer runs sequentially when disabled', async () => {
  const order: string[] = [];
  const res = await executeWithFastTransfer(
    ['model-one', 'model-two'],
    async (model) => {
      order.push(model);
      if (model === 'model-one') throw new Error('err1');
      return 'seq-ok';
    },
    {enabled: false, sequentialTimeoutMs: 100},
  );

  assert.deepEqual(order, ['model-one', 'model-two']);
  assert.equal(res.result, 'seq-ok');
  assert.equal(res.fallback, true);
});

test('PWA manifest.json and service worker precache all required cyberpunk icons', async () => {
  const {existsSync, readFileSync} = await import('node:fs');
  const {resolve} = await import('node:path');
  const root = process.cwd();

  const manifestPath = resolve(root, 'public/manifest.json');
  const swPath = resolve(root, 'public/service-worker.js');
  assert.equal(existsSync(manifestPath), true);
  assert.equal(existsSync(swPath), true);

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
    id?: string;
    name?: string;
    short_name?: string;
    start_url?: string;
    scope?: string;
    display?: string;
    theme_color?: string;
    background_color?: string;
    icons?: {src: string; sizes: string; type: string; purpose?: string}[];
  };

  assert.equal(manifest.id, '/');
  assert.equal(manifest.short_name, 'Ødominio');
  assert.ok((manifest.short_name?.length ?? 0) <= 12);
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#070a0e');
  assert.equal(manifest.background_color, '#070a0e');

  const icons = manifest.icons ?? [];
  assert.ok(icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.equal(existsSync(resolve(root, 'public/apple-touch-icon.png')), true);

  for (const icon of icons) {
    const cleanSrc = icon.src.replace(/^\//, '');
    assert.equal(
      existsSync(resolve(root, 'public', cleanSrc)),
      true,
      `Missing icon file: public/${cleanSrc}`,
    );
  }

  const swSource = readFileSync(swPath, 'utf-8');
  assert.match(swSource, /CACHE_FULL_APP/);
  assert.match(swSource, /OFFLINE_FALLBACK_HTML/);
  assert.match(swSource, /\/manifest\.json/);
  assert.match(swSource, /pwa-512x512\.png/);
});

test('Ødominio 00_48 defaults enable direct chat, deep balanced reasoning, unpinned UI, no CRT, and local activation prompt', () => {
  assert.equal(DEFAULT_CONFIG.directMode, true);
  assert.equal(DEFAULT_CONFIG.crtEffect, false);
  assert.equal(DEFAULT_UI_LAYOUT.editorPinned, false);
  assert.equal(DEFAULT_UI_LAYOUT.containerWidthPx, 1200);
  assert.equal(DEFAULT_AI_CONTROL.thinkingDepth, 'high');
  assert.equal(DEFAULT_AI_CONTROL.responseMaxLines, 10);
  assert.equal(DEFAULT_AI_CONTROL.strictTruthMode, true);
  assert.equal(DEFAULT_AI_CONTROL.selfFactCheck, true);
  assert.match(LOCAL_ACTIVATION_PROMPT, /Identidade 00_40/);
  assert.match(LOCAL_ACTIVATION_PROMPT, /Direto, Rio de Janeiro, Sem IA/);
  assert.match(LOCAL_ACTIVATION_PROMPT, /Thomas/);
  assert.match(LOCAL_ACTIVATION_PROMPT, /Real/);
});

test('Mesh link prompt, JS code activation, and Acode HTML contain 5 tools and 10-exchange auto-stop rule', () => {
  assert.match(MESH_LINK_PROMPT, /Coordenador → IA 1 Local → IA 2 IP → IA 3 Server/);
  assert.match(MESH_LINK_PROMPT, /10 TROCAS/i);
  assert.match(MESH_CODE_ACTIVATION, /\/api\/mesh\/ping/);
  assert.match(MESH_CODE_ACTIVATION, /\/api\/mesh\/cycle/);
  assert.match(MESH_CODE_ACTIVATION, /SAFE_LIMIT = Math\.min\(10/);
  assert.match(ACODE_ACTIVATION_CODE, /<!DOCTYPE html>/i);
  assert.match(ACODE_ACTIVATION_CODE, /MAX_TROCAS = 10/);
  assert.match(ACODE_ACTIVATION_CODE, /\/api\/mesh\/buffer\/purge/);
});

