export type NoctProfile = 'faixa' | 'pedagoga';

export type LiveVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export type ThinkMode =
  | 'normal'
  | 'key88'
  | 'pedagogo'
  | 'bussola'
  | 'aprender'
  | 'estrategia'
  | 'psicologia'
  | 'code'
  | 'matematica'
  | 'blindagem'
  | 'winvsred';

export type ApiKeySlot = 'standard' | 'key-8.8';

export type MessageRole = 'faixa' | 'luna' | 'sistema';

export interface CotSteps {
  target: string;
  memoryMatch: string;
  lethalStrategy: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  data?: string;
  preview?: string;
  text?: string;
}

export interface MemoryEntry {
  id: string;
  role: MessageRole;
  text: string;
  data: string;
  mode?: ThinkMode;
  model?: string;
  keySlot?: ApiKeySlot;
  fallback?: boolean;
  imageUrl?: string;
  cot?: CotSteps;
  sources?: WebSearchSource[];
}

export interface ChatMessage extends MemoryEntry {
  attachments?: AttachmentItem[];
  isError?: boolean;
}

export type UiDensity = 'compact' | 'normal' | 'comfortable';

export interface UiLayoutConfig {
  uiVersion?: number;
  accentColor: string;
  bgColor: string;
  cardColor: string;
  fontSizePx: number;
  containerWidthPx: number;
  fullWidth: boolean;
  borderRadiusPx: number;
  density: UiDensity;
  showQuickPrompts: boolean;
  editorPinned: boolean;
  editorExpanded: boolean;
}

export type ThinkingDepth = 'auto' | 'low' | 'medium' | 'high';

export type KeyRoutingPolicy =
  | 'auto'
  | 'force-standard'
  | 'force-key88'
  | 'local-first';

export interface AiControlConfig {
  temperature: number;
  maxOutputTokens: number;
  responseMaxLines: number;
  thinkingDepth: ThinkingDepth;
  contextWindow: number;
  strictTruthMode: boolean;
  selfFactCheck: boolean;
  offlineBasesEnabled: boolean;
  customSystemAddon: string;
}

export interface NoctConfig {
  models: string;
  liveModel: string;
  liveVoice: LiveVoiceName;
  fastFallback: boolean;
  crtEffect: boolean;
  directMode: boolean;
  learnMode: boolean;
  winVsRedMode: boolean;
  specialKey88Mode: boolean;
  cyberVoiceEnabled: boolean;
  voiceStyle: string;
  profile: NoctProfile;
  personaName: string;
  identityAnchor: 'Identidade 00_40';
  styleFilter: 'Direto, Rio de Janeiro, Sem IA';
  uiLayout: UiLayoutConfig;
  aiControl: AiControlConfig;
}

export type ApiUsageEndpoint = 'think' | 'image' | 'tts';

export interface ApiTokenUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface ApiTelemetryRecord {
  id: string;
  timestamp: string;
  label: string;
  endpoint: ApiUsageEndpoint;
  model: string;
  latencyMs: number;
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
  success: boolean;
  fallback?: boolean;
  keySlot?: ApiKeySlot;
}

export interface ThinkResponse {
  answer: string;
  cot?: CotSteps;
  model: string;
  fallback?: boolean;
  transfers?: number;
  keySlot?: ApiKeySlot;
  latencyMs?: number;
  usage?: ApiTokenUsage;
  contextInjection?: {
    protocol: string;
    basesHitCount: number;
    latencyMs: number;
    integritySha256: string;
  };
  sources?: WebSearchSource[];
}

export interface WebSearchSource {
  title: string;
  url: string;
}

export interface ImageResponse {
  url?: string;
  description?: string;
  model: string;
  keySlot?: ApiKeySlot;
  latencyMs?: number;
  usage?: ApiTokenUsage;
}

export interface BackupPayload {
  app: string;
  version: string;
  exportDate: string;
  mode: 'full' | 'context30' | 'filtered';
  totalMemories: number;
  activeContextCount: number;
  memories: MemoryEntry[];
}

export type ServerKeySlotId = 'gemini' | 'key88' | 'falai' | 'mesh_token';

export interface ServerKeySlotStatus {
  id: ServerKeySlotId;
  envVar: string;
  label: string;
  role: string;
  configured: boolean;
  enabled: boolean;
  maskedHint: string | null;
  length: number;
  status: 'active' | 'paused' | 'missing' | 'fallback';
}

export interface KeyMaintenanceResponse {
  ok: boolean;
  checkedAt: string;
  routingPolicy: KeyRoutingPolicy;
  disabledSlots: ServerKeySlotId[];
  slots: ServerKeySlotStatus[];
  secretsNotice: string;
}

export interface KeyProbeResponse {
  ok: boolean;
  slotId: ServerKeySlotId;
  statusCode: number;
  latencyMs: number;
  checkedAt: string;
  message: string;
}

export type MeshNodeKind = 'local' | 'ip' | 'remote';

export interface MeshNodeConfig {
  id: 'node-local' | 'node-ip' | 'node-remote';
  kind: MeshNodeKind;
  label: string;
  role: string;
  endpointUrl: string;
  model: string;
  enabled: boolean;
  timeoutMs: number;
  status?: 'online' | 'offline' | 'standby';
  lastLatencyMs?: number;
  lastError?: string;
}

export interface MeshProgressLedger {
  project: string;
  version: number;
  status: 'aligned' | 'degraded-aligned' | 'idle';
  activeObjective: string;
  decisions: string[];
  openTasks: string[];
  nextStep: string;
  updatedAt: string;
  checksum: string;
}

export interface MeshTranscriptTurn {
  nodeId: string;
  nodeLabel: string;
  kind: MeshNodeKind;
  status: 'ok' | 'offline' | 'fallback';
  latencyMs: number;
  model: string;
  message: string;
  timestamp: string;
}

export type MeshCrossEventType =
  | 'task:align'
  | 'peer:message'
  | 'checkpoint:sync'
  | 'peer:join'
  | 'peer:leave';

export interface MeshCrossMessage {
  id: string;
  seq: number;
  nodeId: string;
  nodeLabel: string;
  kind: MeshNodeKind | 'hub';
  eventType: MeshCrossEventType;
  objective?: string;
  message: string;
  timestamp: string;
  isoTime: string;
}

export interface MeshConnectedPeer {
  peerId: string;
  nodeId: string;
  nodeLabel: string;
  kind: MeshNodeKind | 'hub';
  connectedAt: string;
  lastSeenAt?: string;
}

export type MeshCycleStatus =
  | 'idle'
  | 'running'
  | 'stopped_max_limit'
  | 'stopped_manual'
  | 'completed'
  | 'error';

export interface MeshConversationEntry {
  id: string;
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
  timestamp: string;
}

export interface MeshLoopState {
  exchangeCount: number;
  maxExchanges: number;
  roundCount: number;
  status: MeshCycleStatus;
  stopReason?: string;
  currentSpeaker?: string;
  requireOnlineCheck: boolean;
  lastUpdatedAt: string;
}

export interface MeshStateResponse {
  ok: boolean;
  serverOrigin: string;
  wsEndpoint: string;
  nodes: MeshNodeConfig[];
  ledger: MeshProgressLedger;
  recentTurns: MeshTranscriptTurn[];
  crossBuffer: MeshCrossMessage[];
  connectedPeers: MeshConnectedPeer[];
  conversationHistory: MeshConversationEntry[];
  loopState: MeshLoopState;
}

export interface MeshAlignResponse {
  ok: boolean;
  roundId: string;
  alignedStatus: 'aligned' | 'degraded-aligned';
  turns: MeshTranscriptTurn[];
  ledger: MeshProgressLedger;
  crossBuffer: MeshCrossMessage[];
  summary: string;
}

export interface MeshCycleResponse {
  ok: boolean;
  roundId: string;
  stoppedByRule: boolean;
  loopState: MeshLoopState;
  conversationHistory: MeshConversationEntry[];
  nodes: MeshNodeConfig[];
  ledger: MeshProgressLedger;
  crossBuffer: MeshCrossMessage[];
  summary: string;
}

export type OfflineContextBaseId = 'Thomas' | 'Real';

export interface OfflineContextRecord {
  id: string;
  base: OfflineContextBaseId;
  key: string;
  content: string;
  tags: string[];
  updatedAt: string;
}

export interface OfflineBasesIntegrity {
  valid: boolean;
  thomasCount: number;
  realCount: number;
  thomasSha256: string;
  realSha256: string;
  combinedSha256: string;
  verifiedAt: string;
}

export interface IsolatedEnvConfig {
  isolatedMode: boolean;
  targetDirectory: string;
  memoryPoolMb: number;
  contextInjectionProtocol: 'thomas-real-hybrid-v1';
  zeroLatencyCacheEnabled: boolean;
  liveMemorySyncEnabled: boolean;
  syncedLiveMemoryCount: number;
  lastSyncedAt: string;
}

export interface OfflineContextState {
  syncedAt: string;
  identityAnchor: 'Identidade 00_40';
  styleFilter: 'Direto, Rio de Janeiro, Sem IA';
  selfFactCheck: true;
  bases: Record<OfflineContextBaseId, OfflineContextRecord[]>;
  integrity?: OfflineBasesIntegrity;
  environment?: IsolatedEnvConfig;
}


