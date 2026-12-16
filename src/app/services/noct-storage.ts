import {isPlatformBrowser} from '@angular/common';
import {inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import type {
  ApiTelemetryRecord,
  MemoryEntry,
  MeshProgressLedger,
  NoctConfig,
  OfflineContextBaseId,
  OfflineContextRecord,
  OfflineContextState,
} from '../models/noct.types';
import {
  buildBackupPayload,
  capMemory,
  capTelemetry,
  DEFAULT_AI_CONTROL,
  DEFAULT_CONFIG,
  DEFAULT_UI_LAYOUT,
  LOCKED_IDENTITY_ANCHOR,
  LOCKED_STYLE_FILTER,
  normalizeAiControl,
  normalizeUiLayout,
  parseImportedMemory,
} from '../utils/noct-logic';

const CONFIG_KEY = 'NOCT_V12_CONFIG';
const MEMORY_KEY = 'NOCT_MEM_V12';
const TELEMETRY_KEY = 'NOCT_TELEMETRY_V12';
const MESH_LEDGER_KEY = 'NOCT_MESH_LEDGER_V12';
const OFFLINE_BASES_KEY = 'NOCT_OFFLINE_BASES_V12';

@Injectable({providedIn: 'root'})
export class NoctStorage {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly telemetry = signal<ApiTelemetryRecord[]>(this.loadTelemetry());

  loadConfig(): NoctConfig {
    if (!this.isBrowser) {
      return {
        ...DEFAULT_CONFIG,
        uiLayout: {...DEFAULT_UI_LAYOUT},
        aiControl: {...DEFAULT_AI_CONTROL},
      };
    }
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) {
        return {
          ...DEFAULT_CONFIG,
          uiLayout: {...DEFAULT_UI_LAYOUT},
          aiControl: {...DEFAULT_AI_CONTROL},
        };
      }
      const parsed = JSON.parse(raw) as Partial<NoctConfig>;
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        crtEffect: false,
        identityAnchor: LOCKED_IDENTITY_ANCHOR,
        styleFilter: LOCKED_STYLE_FILTER,
        uiLayout: normalizeUiLayout(parsed.uiLayout),
        aiControl: normalizeAiControl(parsed.aiControl),
      };
    } catch {
      return {
        ...DEFAULT_CONFIG,
        uiLayout: {...DEFAULT_UI_LAYOUT},
        aiControl: {...DEFAULT_AI_CONTROL},
      };
    }
  }

  saveConfig(cfg: NoctConfig): void {
    if (!this.isBrowser) return;
    const pinned: NoctConfig = {
      ...cfg,
      crtEffect: false,
      identityAnchor: LOCKED_IDENTITY_ANCHOR,
      styleFilter: LOCKED_STYLE_FILTER,
    };
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(pinned));
    } catch {
      // Ignore storage quota errors
    }
  }

  loadMemory(): MemoryEntry[] {
    if (!this.isBrowser) return [];
    try {
      const raw = localStorage.getItem(MEMORY_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return capMemory(parsed as MemoryEntry[]);
    } catch {
      return [];
    }
  }

  saveMemory(entries: MemoryEntry[]): MemoryEntry[] {
    const capped = capMemory(entries);
    if (this.isBrowser) {
      try {
        localStorage.setItem(MEMORY_KEY, JSON.stringify(capped));
      } catch {
        // QuotaExceededError fallback: strip heavy inline base64 previews/data and trim older entries if needed
        const lightweight = capped.map((entry) => {
          const {imageUrl, ...rest} = entry;
          if (imageUrl && !imageUrl.startsWith('data:')) {
            return {...rest, imageUrl};
          }
          return rest;
        });
        try {
          localStorage.setItem(MEMORY_KEY, JSON.stringify(lightweight));
        } catch {
          try {
            localStorage.setItem(MEMORY_KEY, JSON.stringify(lightweight.slice(-150)));
          } catch {
            // Keep runtime state intact even when storage is completely full
          }
        }
      }
    }
    return capped;
  }

  loadTelemetry(): ApiTelemetryRecord[] {
    if (!this.isBrowser) return [];
    try {
      const raw = localStorage.getItem(TELEMETRY_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return capTelemetry(parsed as ApiTelemetryRecord[]);
    } catch {
      return [];
    }
  }

  appendTelemetry(record: ApiTelemetryRecord): ApiTelemetryRecord[] {
    const next = capTelemetry([...this.telemetry(), record]);
    this.telemetry.set(next);
    if (this.isBrowser) {
      try {
        localStorage.setItem(TELEMETRY_KEY, JSON.stringify(next));
      } catch {
        try {
          localStorage.setItem(TELEMETRY_KEY, JSON.stringify(next.slice(-30)));
        } catch {
          // Ignore storage quota errors
        }
      }
    }
    return next;
  }

  clearTelemetry(): ApiTelemetryRecord[] {
    this.telemetry.set([]);
    if (this.isBrowser) {
      localStorage.removeItem(TELEMETRY_KEY);
    }
    return [];
  }

  exportJsonFile(
    entries: MemoryEntry[],
    mode: 'full' | 'context30' | 'filtered',
    filteredEntries?: MemoryEntry[],
  ): void {
    if (!this.isBrowser) return;
    const payload = buildBackupPayload(entries, mode, filteredEntries);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = `${now.toISOString().slice(0, 10)}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `odominio_00_48_memoria_${mode}_${stamp}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  readImportedJsonFile(file: File): Promise<MemoryEntry[]> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const text = String(evt.target?.result ?? '');
          resolve(parseImportedMemory(text));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Erro ao ler JSON.'));
        }
      };
      reader.onerror = () => reject(new Error('Falha ao abrir arquivo.'));
      reader.readAsText(file);
    });
  }

  loadMeshLedger(): MeshProgressLedger | null {
    if (!this.isBrowser) return null;
    try {
      const raw = localStorage.getItem(MESH_LEDGER_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as MeshProgressLedger;
    } catch {
      return null;
    }
  }

  saveMeshLedger(ledger: MeshProgressLedger): void {
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(MESH_LEDGER_KEY, JSON.stringify(ledger));
    } catch {
      // Ignore storage quota errors
    }
  }

  loadOfflineBases(): OfflineContextState | null {
    if (!this.isBrowser) return null;
    try {
      const raw = localStorage.getItem(OFFLINE_BASES_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as OfflineContextState;
    } catch {
      return null;
    }
  }

  saveOfflineBases(state: OfflineContextState): void {
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(OFFLINE_BASES_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  queryOfflineBasesLocal(
    query: string,
    baseFilter?: OfflineContextBaseId,
  ): OfflineContextRecord[] {
    const state = this.loadOfflineBases();
    if (!state) return [];
    const pool: OfflineContextRecord[] = baseFilter
      ? state.bases[baseFilter] || []
      : [...(state.bases.Thomas || []), ...(state.bases.Real || [])];
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    if (terms.length === 0) return pool.slice(0, 8);
    return pool.filter((rec) => {
      const hay = `${rec.key} ${rec.content} ${rec.tags.join(' ')}`.toLowerCase();
      return terms.some((t) => hay.includes(t));
    });
  }
}
