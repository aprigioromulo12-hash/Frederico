import {inject, Injectable} from '@angular/core';
import type {
  AiControlConfig,
  ApiKeySlot,
  ApiTokenUsage,
  ApiUsageEndpoint,
  AttachmentItem,
  ImageResponse,
  IsolatedEnvConfig,
  KeyMaintenanceResponse,
  KeyProbeResponse,
  KeyRoutingPolicy,
  MemoryEntry,
  MeshAlignResponse,
  MeshConnectedPeer,
  MeshConversationEntry,
  MeshCrossEventType,
  MeshCrossMessage,
  MeshCycleResponse,
  MeshLoopState,
  MeshNodeConfig,
  MeshNodeKind,
  MeshProgressLedger,
  MeshStateResponse,
  NoctProfile,
  OfflineBasesIntegrity,
  OfflineContextBaseId,
  OfflineContextRecord,
  OfflineContextState,
  ServerKeySlotId,
  ThinkMode,
  ThinkResponse,
} from '../models/noct.types';
import {safeParseJsonOrNull} from '../utils/noct-logic';
import {NoctStorage} from './noct-storage';

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  falConfigured: boolean;
  key88DedicatedConfigured: boolean;
  key88Ready: boolean;
}

export interface Key88RefreshResult extends ServerHealth {
  verified: boolean;
  keySlot?: ApiKeySlot;
  model?: string;
  latencyMs?: number;
  usage?: ApiTokenUsage;
  checkedAt?: string;
  error?: string;
}

@Injectable({providedIn: 'root'})
export class NoctApi {
  private readonly storage = inject(NoctStorage);

  private recordMetric(params: {
    endpoint: ApiUsageEndpoint;
    model: string;
    latencyMs: number;
    usage?: ApiTokenUsage;
    success: boolean;
    fallback?: boolean;
    keySlot?: ApiKeySlot;
  }): void {
    const now = new Date();
    const label = now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    this.storage.appendTelemetry({
      id: `tel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now.toISOString(),
      label,
      endpoint: params.endpoint,
      model: params.model,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      promptTokens: Math.max(0, Math.round(params.usage?.promptTokens ?? 0)),
      candidatesTokens: Math.max(
        0,
        Math.round(params.usage?.candidatesTokens ?? 0),
      ),
      totalTokens: Math.max(0, Math.round(params.usage?.totalTokens ?? 0)),
      success: params.success,
      ...(params.fallback !== undefined ? {fallback: params.fallback} : {}),
      ...(params.keySlot ? {keySlot: params.keySlot} : {}),
    });
  }

  private async fetchWithRetry(
    url: string,
    init: RequestInit,
  ): Promise<Response> {
    try {
      return await fetch(url, init);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return fetch(url, init);
    }
  }

  async checkHealth(): Promise<ServerHealth> {
    try {
      const res = await fetch('/api/health');
      const raw = await res.text();
      const parsed = safeParseJsonOrNull<ServerHealth>(raw);
      if (parsed && res.ok) return parsed;
    } catch {
      // Handled gracefully below
    }
    return {
      ok: false,
      geminiConfigured: false,
      falConfigured: false,
      key88DedicatedConfigured: false,
      key88Ready: false,
    };
  }

  async refreshKey88(): Promise<Key88RefreshResult> {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/key88/refresh', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
      });
      const raw = await res.text();
      const parsed = safeParseJsonOrNull<Key88RefreshResult>(raw);
      if (!parsed) {
        throw new Error('Resposta inválida ao verificar a Gemini Key 8.8.');
      }

      if (res.ok && parsed.verified) {
        this.recordMetric({
          endpoint: 'think',
          model: parsed.model || 'gemini-4-hydrogen',
          latencyMs: parsed.latencyMs ?? performance.now() - t0,
          usage: parsed.usage,
          success: true,
          keySlot: parsed.keySlot ?? 'key-8.8',
        });
        return parsed;
      }

      this.recordMetric({
        endpoint: 'think',
        model: parsed.model || 'gemini-4-hydrogen',
        latencyMs: performance.now() - t0,
        success: false,
        keySlot: 'key-8.8',
      });
      return {
        ...parsed,
        ok: false,
        verified: false,
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a Gemini Key 8.8.';
      this.recordMetric({
        endpoint: 'think',
        model: 'gemini-4-hydrogen',
        latencyMs: performance.now() - t0,
        success: false,
        keySlot: 'key-8.8',
      });
      return {
        ok: false,
        verified: false,
        geminiConfigured: false,
        falConfigured: false,
        key88DedicatedConfigured: false,
        key88Ready: false,
        error: msg,
      };
    }
  }

  async sendThink(params: {
    prompt: string;
    memory: MemoryEntry[];
    mode: ThinkMode;
    models: string;
    fastFallback: boolean;
    specialKey88?: boolean;
    profile: NoctProfile;
    personaName: string;
    attachments: AttachmentItem[];
    aiControl?: AiControlConfig;
    webSearch?: boolean;
  }): Promise<ThinkResponse> {
    const modelList = params.models
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    const useKey88 = Boolean(params.specialKey88 || params.mode === 'key88');
    const keySlot: ApiKeySlot = useKey88 ? 'key-8.8' : 'standard';
    const ctxLimit = Math.min(100, Math.max(5, Math.round(params.aiControl?.contextWindow ?? 30)));

    const t0 = performance.now();
    try {
      const res = await this.fetchWithRetry('/api/think', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          prompt: params.prompt,
          memory: params.memory.slice(-ctxLimit).map((m) => ({
            role: m.role,
            text: m.text,
            data: m.data,
          })),
          mode: params.mode,
          models: modelList,
          fastFallback: params.fastFallback,
          specialKey88: useKey88,
          profile: params.profile,
          personaName: params.personaName,
          attachments: params.attachments.map((a) => ({
            name: a.name,
            mime: a.mime,
            data: a.data,
            text: a.text,
          })),
          ...(params.aiControl ? {aiControl: params.aiControl} : {}),
          ...(params.webSearch ? {webSearch: true} : {}),
        }),
      });

      const rawText = await res.text();
      const data = safeParseJsonOrNull<
        ThinkResponse & {error?: string; details?: string[]}
      >(rawText);

      if (!data) {
        throw new Error(
          'Resposta inválida do servidor (recebido HTML ou payload não-JSON). Tente novamente.',
        );
      }

      if (!res.ok) {
        throw new Error(
          data.error ||
            (data.details && data.details.join(' | ')) ||
            'Falha ao processar o raciocínio.',
        );
      }

      this.recordMetric({
        endpoint: 'think',
        model: data.model || modelList[0] || 'gemini-4-hydrogen',
        latencyMs: data.latencyMs ?? performance.now() - t0,
        usage: data.usage,
        success: true,
        fallback: data.fallback,
        keySlot: data.keySlot ?? keySlot,
      });

      return data;
    } catch (err) {
      this.recordMetric({
        endpoint: 'think',
        model: modelList[0] || 'gemini-4-hydrogen',
        latencyMs: performance.now() - t0,
        success: false,
        keySlot,
      });
      throw err;
    }
  }

  async sendImage(params: {
    action: 'create' | 'modify' | 'read';
    prompt: string;
    imageUrl?: string;
    imageData?: string;
    mime?: string;
    strength?: number;
    specialKey88?: boolean;
  }): Promise<ImageResponse> {
    const keySlot: ApiKeySlot = params.specialKey88 ? 'key-8.8' : 'standard';
    const t0 = performance.now();
    try {
      const res = await this.fetchWithRetry('/api/image', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(params),
      });

      const rawText = await res.text();
      const data = safeParseJsonOrNull<ImageResponse & {error?: string}>(
        rawText,
      );

      if (!data) {
        throw new Error(
          'Resposta inválida do servidor de imagem. Verifique o backend.',
        );
      }

      if (!res.ok) {
        throw new Error(data.error || 'Falha na operação de imagem.');
      }

      this.recordMetric({
        endpoint: 'image',
        model: data.model || 'gemini-3.1-flash-lite-image',
        latencyMs: data.latencyMs ?? performance.now() - t0,
        usage: data.usage,
        success: true,
        keySlot: data.keySlot ?? keySlot,
      });

      return data;
    } catch (err) {
      this.recordMetric({
        endpoint: 'image',
        model: 'image-pipeline',
        latencyMs: performance.now() - t0,
        success: false,
        keySlot,
      });
      throw err;
    }
  }

  async synthesizeSpeech(params: {
    text: string;
    voiceStyle: string;
    voiceName: string;
    specialKey88?: boolean;
  }): Promise<{audioBase64: string; mimeType: string; model: string}> {
    const keySlot: ApiKeySlot = params.specialKey88 ? 'key-8.8' : 'standard';
    const t0 = performance.now();
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(params),
      });

      const rawText = await res.text();
      const data = safeParseJsonOrNull<{
        audioBase64?: string;
        mimeType?: string;
        model?: string;
        keySlot?: ApiKeySlot;
        latencyMs?: number;
        usage?: ApiTokenUsage;
        error?: string;
      }>(rawText);

      if (!data || !res.ok || !data.audioBase64) {
        throw new Error(data?.error || 'Falha ao gerar áudio.');
      }

      this.recordMetric({
        endpoint: 'tts',
        model: data.model || 'gemini-3.8-flash-lite-tts',
        latencyMs: data.latencyMs ?? performance.now() - t0,
        usage: data.usage,
        success: true,
        keySlot: data.keySlot ?? keySlot,
      });

      return {
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || 'audio/wav',
        model: data.model || 'gemini-3.8-flash-tts',
      };
    } catch (err) {
      this.recordMetric({
        endpoint: 'tts',
        model: 'gemini-tts',
        latencyMs: performance.now() - t0,
        success: false,
        keySlot,
      });
      throw err;
    }
  }

  async issueCertificate(params: {
    ownerName: string;
    ownerEmail: string;
  }): Promise<OwnershipCertificateResult> {
    const res = await fetch('/api/certificate/issue', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<OwnershipCertificateResult>(raw);
    if (!parsed || !res.ok) {
      throw new Error('Falha ao emitir certificado de propriedade.');
    }
    return parsed;
  }

  async verifyCertificate(
    cert: OwnershipCertificateResult,
  ): Promise<{
    valid: boolean;
    hashMatches: boolean;
    signatureMatches: boolean;
    reason?: string;
  }> {
    const res = await fetch('/api/certificate/verify', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(cert),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      valid: boolean;
      hashMatches: boolean;
      signatureMatches: boolean;
      reason?: string;
    }>(raw);
    if (!parsed) {
      return {
        valid: false,
        hashMatches: false,
        signatureMatches: false,
        reason: 'Resposta inválida na verificação.',
      };
    }
    return parsed;
  }

  async fetchDownloadsCatalog(params?: {
    ownerName?: string;
    ownerEmail?: string;
  }): Promise<DownloadCatalogResponse> {
    const query = new URLSearchParams();
    if (params?.ownerName) query.set('ownerName', params.ownerName);
    if (params?.ownerEmail) query.set('ownerEmail', params.ownerEmail);
    const qs = query.toString();
    const res = await fetch(`/api/downloads/catalog${qs ? `?${qs}` : ''}`);
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<
      DownloadCatalogResponse & {error?: string}
    >(raw);
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Não foi possível carregar o catálogo de downloads.',
      );
    }
    return parsed;
  }

  async generateZeroDepsApp(params: {
    format: 'html' | 'zip';
    appName: string;
    ownerName: string;
    ownerEmail: string;
    serverOrigin: string;
    crtDefault: boolean;
    fast3sDefault: boolean;
  }): Promise<{
    blob: Blob;
    filename: string;
    sha256: string;
    certId: string;
  }> {
    const res = await fetch('/api/download/generate-zero-deps', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const errText = await res.text();
      const parsed = safeParseJsonOrNull<{error?: string}>(errText);
      throw new Error(
        parsed?.error || 'Falha ao gerar aplicativo sem dependências.',
      );
    }
    const blob = await res.blob();
    const filename =
      params.format === 'zip'
        ? 'noct-v12-zero-deps-server.zip'
        : 'noct-v12-app-zero-deps.html';
    return {
      blob,
      filename,
      sha256: res.headers.get('X-Noct-Sha256') || '',
      certId: res.headers.get('X-Noct-Cert-Id') || '',
    };
  }

  async fetchVisualApis(): Promise<VisualApisResponse> {
    const res = await fetch('/api/apis/visual');
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<VisualApisResponse & {error?: string}>(raw);
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Não foi possível carregar o painel visual de APIs.',
      );
    }
    return parsed;
  }

  async verifyFalApi(): Promise<FalVerifyResult> {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/fal/verify', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
      });
      const raw = await res.text();
      const parsed = safeParseJsonOrNull<FalVerifyResult & {error?: string}>(raw);
      if (!parsed) {
        throw new Error('Resposta inválida ao verificar a API fal.ai.');
      }
      this.recordMetric({
        endpoint: 'image',
        model: parsed.configured ? 'fal-ai/flux/schnell' : 'gemini-3.1-flash-lite-image',
        latencyMs: parsed.latencyMs || performance.now() - t0,
        success: parsed.ok,
      });
      return parsed;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao testar conexão fal.ai.';
      this.recordMetric({
        endpoint: 'image',
        model: 'fal-ai/flux/schnell',
        latencyMs: performance.now() - t0,
        success: false,
      });
      return {
        ok: false,
        configured: false,
        authValid: false,
        fallbackActive: false,
        latencyMs: Math.round(performance.now() - t0),
        statusCode: 0,
        checkedAt: new Date().toISOString(),
        message: msg,
      };
    }
  }

  async fetchKeyMaintenance(): Promise<KeyMaintenanceResponse> {
    const res = await fetch('/api/keys/maintenance');
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<
      KeyMaintenanceResponse & {error?: string}
    >(raw);
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Não foi possível carregar manutenção de chaves.',
      );
    }
    return parsed;
  }

  async updateKeyMaintenance(params: {
    routingPolicy?: KeyRoutingPolicy;
    disabledSlots?: ServerKeySlotId[];
    reset?: boolean;
  }): Promise<KeyMaintenanceResponse> {
    const res = await fetch('/api/keys/maintenance', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<
      KeyMaintenanceResponse & {error?: string}
    >(raw);
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Falha ao atualizar configuração de chaves.',
      );
    }
    return parsed;
  }

  async probeKeySlot(slotId: ServerKeySlotId): Promise<KeyProbeResponse> {
    const res = await fetch('/api/keys/probe', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({slotId}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<KeyProbeResponse & {error?: string}>(
      raw,
    );
    if (!parsed || !res.ok) {
      throw new Error(parsed?.error || 'Falha ao testar chave no servidor.');
    }
    return parsed;
  }

  async fetchMeshState(): Promise<MeshStateResponse> {
    const res = await fetch('/api/mesh/state');
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<MeshStateResponse & {error?: string}>(
      raw,
    );
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Não foi possível carregar o estado da malha 3-IAs.',
      );
    }
    this.storage.saveMeshLedger(parsed.ledger);
    return parsed;
  }

  async saveMeshNodes(
    nodes: Partial<MeshNodeConfig>[],
  ): Promise<MeshNodeConfig[]> {
    const res = await fetch('/api/mesh/nodes', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({nodes}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      nodes: MeshNodeConfig[];
      error?: string;
    }>(raw);
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Falha ao salvar configuração dos 3 nós.',
      );
    }
    return parsed.nodes;
  }

  async pingMeshNodes(): Promise<{
    nodes: MeshNodeConfig[];
    checkedAt: string;
  }> {
    const res = await fetch('/api/mesh/ping', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      nodes: MeshNodeConfig[];
      checkedAt: string;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok) {
      throw new Error(parsed?.error || 'Falha ao testar conexão dos 3 nós.');
    }
    return {nodes: parsed.nodes, checkedAt: parsed.checkedAt};
  }

  async alignMeshNodes(objective?: string): Promise<MeshAlignResponse> {
    const res = await fetch('/api/mesh/align', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({objective}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<MeshAlignResponse & {error?: string}>(
      raw,
    );
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Falha ao alinhar os 3 nós da malha NOCT.',
      );
    }
    this.storage.saveMeshLedger(parsed.ledger);
    return parsed;
  }

  async updateMeshLedger(params: {
    activeObjective?: string;
    decisions?: string[];
    openTasks?: string[];
    nextStep?: string;
  }): Promise<MeshProgressLedger> {
    const res = await fetch('/api/mesh/ledger', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      ledger: MeshProgressLedger;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok) {
      throw new Error(parsed?.error || 'Falha ao atualizar checkpoint.');
    }
    this.storage.saveMeshLedger(parsed.ledger);
    return parsed.ledger;
  }

  async fetchCrossBuffer(): Promise<{
    wsEndpoint: string;
    crossBuffer: MeshCrossMessage[];
    connectedPeers: MeshConnectedPeer[];
  }> {
    const res = await fetch('/api/mesh/buffer');
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      wsEndpoint: string;
      crossBuffer: MeshCrossMessage[];
      connectedPeers: MeshConnectedPeer[];
      error?: string;
    }>(raw);
    if (!parsed || !res.ok) {
      throw new Error(parsed?.error || 'Falha ao ler buffer cruzado WebSocket.');
    }
    return {
      wsEndpoint: parsed.wsEndpoint || '/api/mesh/ws',
      crossBuffer: Array.isArray(parsed.crossBuffer) ? parsed.crossBuffer : [],
      connectedPeers: Array.isArray(parsed.connectedPeers) ? parsed.connectedPeers : [],
    };
  }

  async postCrossBufferMessage(params: {
    id?: string;
    nodeId?: string;
    nodeLabel?: string;
    kind?: MeshNodeKind | 'hub';
    eventType?: MeshCrossEventType;
    objective?: string;
    message: string;
  }): Promise<{entry: MeshCrossMessage; crossBuffer: MeshCrossMessage[]}> {
    const res = await fetch('/api/mesh/buffer', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      entry: MeshCrossMessage;
      crossBuffer: MeshCrossMessage[];
      error?: string;
    }>(raw);
    if (!parsed || !res.ok) {
      throw new Error(parsed?.error || 'Falha ao publicar no buffer cruzado.');
    }
    return {
      entry: parsed.entry,
      crossBuffer: Array.isArray(parsed.crossBuffer) ? parsed.crossBuffer : [],
    };
  }

  async clearCrossBuffer(): Promise<void> {
    const res = await fetch('/api/mesh/buffer', {method: 'DELETE'});
    if (!res.ok) {
      throw new Error('Falha ao limpar buffer cruzado.');
    }
  }

  async runMeshCycle(params: {
    objective?: string;
    maxExchanges?: number;
    requireOnlineCheck?: boolean;
    resetFirst?: boolean;
  }): Promise<MeshCycleResponse> {
    const res = await fetch('/api/mesh/cycle', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<MeshCycleResponse & {error?: string}>(raw);
    if (!parsed || !res.ok) {
      throw new Error(
        parsed?.error || 'Falha ao executar ciclo roteado das 3 IAs.',
      );
    }
    this.storage.saveMeshLedger(parsed.ledger);
    return parsed;
  }

  async stopMeshCycle(): Promise<MeshLoopState> {
    const res = await fetch('/api/mesh/cycle/stop', {method: 'POST'});
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      loopState: MeshLoopState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.loopState) {
      throw new Error(parsed?.error || 'Falha ao parar ciclo 3-IAs.');
    }
    return parsed.loopState;
  }

  async resetMeshCycleCounter(maxExchanges = 10): Promise<MeshLoopState> {
    const res = await fetch('/api/mesh/cycle/reset', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({maxExchanges}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      loopState: MeshLoopState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.loopState) {
      throw new Error(parsed?.error || 'Falha ao zerar contador da malha.');
    }
    return parsed.loopState;
  }

  async clearMeshHistory(): Promise<{
    conversationHistory: MeshConversationEntry[];
    loopState: MeshLoopState;
  }> {
    const res = await fetch('/api/mesh/history', {method: 'DELETE'});
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      conversationHistory: MeshConversationEntry[];
      loopState: MeshLoopState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.loopState) {
      throw new Error(parsed?.error || 'Falha ao limpar histórico das 3 IAs.');
    }
    return {
      conversationHistory: Array.isArray(parsed.conversationHistory)
        ? parsed.conversationHistory
        : [],
      loopState: parsed.loopState,
    };
  }

  async purgeMeshBuffer(includeHistory = false): Promise<{
    crossBuffer: MeshCrossMessage[];
    conversationHistory: MeshConversationEntry[];
    loopState: MeshLoopState;
  }> {
    const res = await fetch('/api/mesh/buffer/purge', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({includeHistory}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      crossBuffer: MeshCrossMessage[];
      conversationHistory: MeshConversationEntry[];
      loopState: MeshLoopState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.loopState) {
      throw new Error(parsed?.error || 'Falha ao purgar buffer da malha.');
    }
    return {
      crossBuffer: Array.isArray(parsed.crossBuffer) ? parsed.crossBuffer : [],
      conversationHistory: Array.isArray(parsed.conversationHistory)
        ? parsed.conversationHistory
        : [],
      loopState: parsed.loopState,
    };
  }

  async fetchOfflineBases(): Promise<OfflineContextState> {
    try {
      const res = await fetch('/api/context/bases');
      const raw = await res.text();
      const parsed = safeParseJsonOrNull<OfflineContextState & {error?: string}>(raw);
      if (parsed && res.ok && parsed.bases) {
        this.storage.saveOfflineBases(parsed);
        return parsed;
      }
    } catch {
      // Fallback to static precached JSON if server is unreachable
    }
    const staticRes = await fetch('/offline-bases.json');
    const staticRaw = await staticRes.text();
    const staticParsed = safeParseJsonOrNull<OfflineContextState>(staticRaw);
    if (staticParsed?.bases) {
      this.storage.saveOfflineBases(staticParsed);
      return staticParsed;
    }
    const cached = this.storage.loadOfflineBases();
    if (cached) return cached;
    throw new Error('Não foi possível sincronizar bases offline Thomas e Real.');
  }

  async upsertOfflineBaseRecord(params: {
    id?: string;
    base: OfflineContextBaseId;
    key: string;
    content: string;
    tags?: string[];
  }): Promise<OfflineContextState> {
    const res = await fetch('/api/context/bases', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(params),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      state: OfflineContextState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.state) {
      throw new Error(parsed?.error || 'Falha ao salvar registro offline.');
    }
    this.storage.saveOfflineBases(parsed.state);
    return parsed.state;
  }

  async deleteOfflineBaseRecord(id: string): Promise<OfflineContextState> {
    const res = await fetch(`/api/context/bases/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      state: OfflineContextState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.state) {
      throw new Error(parsed?.error || 'Falha ao remover registro offline.');
    }
    this.storage.saveOfflineBases(parsed.state);
    return parsed.state;
  }

  async queryOfflineBases(
    query: string,
    base?: OfflineContextBaseId,
  ): Promise<{results: OfflineContextRecord[]; latencyMs: number}> {
    const t0 = performance.now();
    const localHits = this.storage.queryOfflineBasesLocal(query, base);
    if (localHits.length > 0) {
      return {results: localHits, latencyMs: Math.round(performance.now() - t0)};
    }
    const res = await fetch('/api/context/query', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query, ...(base ? {base} : {})}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      results: OfflineContextRecord[];
      latencyMs: number;
    }>(raw);
    if (!parsed || !res.ok) {
      return {results: [], latencyMs: Math.round(performance.now() - t0)};
    }
    return {
      results: Array.isArray(parsed.results) ? parsed.results : [],
      latencyMs: parsed.latencyMs ?? 0,
    };
  }

  async updateIsolatedEnvironment(
    patch: Partial<IsolatedEnvConfig>,
  ): Promise<OfflineContextState> {
    const res = await fetch('/api/context/environment', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(patch),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      state: OfflineContextState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.state) {
      throw new Error(parsed?.error || 'Falha ao alocar ambiente local isolado.');
    }
    this.storage.saveOfflineBases(parsed.state);
    return parsed.state;
  }

  async verifyOfflineIntegrity(): Promise<{
    integrity: OfflineBasesIntegrity;
    state: OfflineContextState;
  }> {
    const res = await fetch('/api/context/verify-integrity', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: '{}',
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      integrity: OfflineBasesIntegrity;
      state: OfflineContextState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.integrity || !parsed.state) {
      throw new Error(parsed?.error || 'Falha ao verificar integridade SHA-256.');
    }
    this.storage.saveOfflineBases(parsed.state);
    return {integrity: parsed.integrity, state: parsed.state};
  }

  async syncLiveMemory(memories: MemoryEntry[]): Promise<{
    syncedCount: number;
    integrity: OfflineBasesIntegrity;
    state: OfflineContextState;
  }> {
    const res = await fetch('/api/context/sync-live-memory', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({memories: memories.slice(-500)}),
    });
    const raw = await res.text();
    const parsed = safeParseJsonOrNull<{
      ok: boolean;
      syncedCount: number;
      integrity: OfflineBasesIntegrity;
      state: OfflineContextState;
      error?: string;
    }>(raw);
    if (!parsed || !res.ok || !parsed.integrity || !parsed.state) {
      throw new Error(parsed?.error || 'Falha ao sincronizar Memória Viva.');
    }
    this.storage.saveOfflineBases(parsed.state);
    return {
      syncedCount: parsed.syncedCount ?? 0,
      integrity: parsed.integrity,
      state: parsed.state,
    };
  }
}

export interface OwnershipCertificateResult {
  certificateId: string;
  protocol: string;
  loyaltyPact: string;
  ownerName: string;
  ownerEmail: string;
  aiIdentity: string;
  issuedAt: string;
  instanceUrl: string;
  key88Verified: boolean;
  canonicalPayload: string;
  sha256Fingerprint: string;
  algorithm: string;
  publicKeyPem: string;
  signatureBase64: string;
}

export interface DownloadCatalogItem {
  id: string;
  category: 'app' | 'mobile' | 'source' | 'certificate' | 'pwa-asset';
  title: string;
  subtitle: string;
  filename: string;
  url: string;
  format: string;
  zeroDeps: boolean;
  bytes: number;
  sha256: string;
}

export interface DownloadCatalogResponse {
  ok: boolean;
  generatedAt: string;
  serverOrigin: string;
  certificateId: string;
  ownerName: string;
  ownerEmail: string;
  totalCount: number;
  totalBytes: number;
  items: DownloadCatalogItem[];
}

export interface VisualApiEndpointInfo {
  id: string;
  label: string;
  command: string;
  model: string;
  route: string;
}

export interface VisualApiProvider {
  id: 'falai' | 'gemini' | 'key88';
  name: string;
  role: string;
  configured: boolean;
  dedicated?: boolean;
  activeMode: 'direct' | 'fallback' | 'dedicated' | 'shared' | 'missing';
  envVar: string;
  maskedHint: string | null;
  keyLength: number;
  fallbackLabel: string;
  endpoints: VisualApiEndpointInfo[];
}

export interface VisualApisResponse {
  ok: boolean;
  checkedAt: string;
  serverOrigin: string;
  providers: VisualApiProvider[];
}

export interface FalVerifyResult {
  ok: boolean;
  configured: boolean;
  authValid: boolean;
  fallbackActive: boolean;
  latencyMs: number;
  statusCode: number;
  checkedAt: string;
  message: string;
}

