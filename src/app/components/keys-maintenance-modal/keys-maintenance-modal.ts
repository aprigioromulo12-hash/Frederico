import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  output,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {
  KeyMaintenanceResponse,
  KeyProbeResponse,
  KeyRoutingPolicy,
  MeshNodeConfig,
  MeshStateResponse,
  ServerKeySlotId,
} from '../../models/noct.types';
import {NoctApi} from '../../services/noct-api';

@Component({
  selector: 'app-keys-maintenance-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="keys-maintenance-title"
    >
      <div
        class="flex max-h-[92vh] w-full max-w-4xl flex-col rounded border border-[#00ff66]/55 bg-[#070a0e] font-mono-tech text-[#e0f8e9]"
      >
        <!-- Header -->
        <div
          class="flex items-center justify-between gap-2 border-b border-[#1a2c22] bg-[#0d131a] px-4 py-3"
        >
          <div class="flex items-center gap-2 min-w-0">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#00ff66] shrink-0">
              vpn_key
            </mat-icon>
            <div class="min-w-0">
              <h2
                id="keys-maintenance-title"
                class="text-sm sm:text-base font-bold text-[#00ff66] truncate"
              >
                MANUTENÇÃO DE CHAVES &amp; NÓS (MALHA 3-IAs)
              </h2>
              <p class="text-[11px] text-[#7da58d] truncate">
                Controle de slots no servidor, política de roteamento e endpoints Local / IP / Server
              </p>
            </div>
          </div>

          <button
            type="button"
            (click)="closeModal.emit()"
            aria-label="Fechar janela de manutenção de chaves"
            class="rounded border border-[#1a2c22] bg-[#070a0e] p-1.5 text-[#88b398] hover:border-[#00ff66]/50 hover:text-white cursor-pointer shrink-0"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">close</mat-icon>
          </button>
        </div>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          @if (statusBanner()) {
            <div
              role="status"
              class="flex items-center justify-between gap-2 rounded border px-3 py-2 text-[11px]"
              [class]="
                statusBannerError()
                  ? 'border-[#ff007f]/60 bg-[#ff007f]/10 text-[#ff70b8]'
                  : 'border-[#00ff66]/55 bg-[#00ff66]/10 text-[#00ff66]'
              "
            >
              <span>{{ statusBanner() }}</span>
              <button
                type="button"
                (click)="statusBanner.set('')"
                class="text-[11px] underline cursor-pointer shrink-0"
              >
                ok
              </button>
            </div>
          }

          <!-- Notice sobre Secrets -->
          <div
            class="flex items-start gap-2 rounded border border-[#00e5ff]/35 bg-[#0d131a] p-3 text-[11px] text-[#88b398]"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 text-[#00e5ff] shrink-0 mt-0.5">
              shield
            </mat-icon>
            <div class="space-y-1">
              <div class="font-bold text-[#00e5ff]">
                Cofre Seguro Server-Side (Settings &gt; Secrets)
              </div>
              <p class="leading-relaxed">
                {{
                  keyData()?.secretsNotice ||
                    'Os valores brutos das chaves (GEMINI_API_KEY, GEMINI_KEY_8_8, FAL_KEY, MESH_SHARED_TOKEN) ficam protegidos exclusivamente nas variáveis de ambiente do servidor. Aqui você pausa/ativa slots, testa latência e altera rotas em tempo real.'
                }}
              </p>
            </div>
          </div>

          <!-- Bloco 1: Política de Roteamento & Slots -->
          <section class="rounded border border-[#1a2c22] bg-[#0d131a] p-3.5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2.5">
              <div class="font-bold text-[#00ff66]">
                1. SLOTS DE CHAVES NO SERVIDOR &amp; ROTEAMENTO
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="reloadAll()"
                  [disabled]="loading()"
                  class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1 text-[11px] text-[#e0f8e9] hover:border-[#00e5ff]/60 cursor-pointer disabled:opacity-50"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">
                    refresh
                  </mat-icon>
                  <span>Atualizar</span>
                </button>
                <button
                  type="button"
                  (click)="resetRouting()"
                  [disabled]="savingKeys()"
                  class="inline-flex items-center gap-1 rounded border border-[#ffaa00]/50 bg-[#ffaa00]/10 px-2.5 py-1 text-[11px] text-[#ffaa00] hover:bg-[#ffaa00]/20 cursor-pointer disabled:opacity-50"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">restart_alt</mat-icon>
                  <span>Resetar Rotas</span>
                </button>
              </div>
            </div>

            <!-- Routing Policy Bar -->
            <form
              [formGroup]="routingForm"
              (ngSubmit)="saveRoutingPolicy()"
              class="flex flex-wrap items-end gap-2.5 rounded border border-[#1a2c22] bg-[#070a0e] p-3"
            >
              <div class="flex-1 min-w-[220px] space-y-1">
                <label for="key-routing-policy" class="block text-[11px] font-bold text-[#88b398]">
                  POLÍTICA DE ROTEAMENTO DO MOTOR IA
                </label>
                <select
                  id="key-routing-policy"
                  formControlName="routingPolicy"
                  class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                >
                  <option value="auto">Automático (Key 8.8 sob demanda + Fallback 3s)</option>
                  <option value="force-standard">Forçar GEMINI_API_KEY Padrão</option>
                  <option value="force-key88">Forçar Key 8.8 em todas as chamadas</option>
                  <option value="local-first">Priorizar IA Local (Ollama) antes do Gemini</option>
                </select>
              </div>
              <button
                type="submit"
                [disabled]="savingKeys()"
                class="inline-flex items-center gap-1.5 rounded bg-[#00ff66] px-3 py-1.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer disabled:opacity-50"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">save</mat-icon>
                <span>{{ savingKeys() ? 'Aplicando...' : 'Aplicar Política' }}</span>
              </button>
            </form>

            <!-- Slots Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              @for (slot of keyData()?.slots ?? []; track slot.id) {
                <div
                  class="flex flex-col justify-between gap-2.5 rounded border border-[#1a2c22] bg-[#070a0e] p-3"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-bold text-[#e0f8e9] truncate">
                        {{ slot.label }}
                      </div>
                      <div class="text-[10px] text-[#7da58d] truncate">
                        ENV: {{ slot.envVar }} · {{ slot.role }}
                      </div>
                    </div>
                    <span
                      class="rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0"
                      [class]="slotBadgeClass(slot.status)"
                    >
                      {{ slotStatusLabel(slot.status) }}
                    </span>
                  </div>

                  <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#88b398]">
                    <span>
                      {{
                        slot.maskedHint
                          ? 'Máscara: ' + slot.maskedHint + ' (' + slot.length + ' chars)'
                          : 'Não definida em Secrets'
                      }}
                    </span>
                    <div class="flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="toggleSlot(slot.id)"
                        [disabled]="savingKeys()"
                        class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] cursor-pointer disabled:opacity-50"
                        [class]="
                          slot.enabled
                            ? 'border-[#ffaa00]/55 bg-[#ffaa00]/10 text-[#ffaa00] hover:bg-[#ffaa00]/20'
                            : 'border-[#00ff66]/55 bg-[#00ff66]/10 text-[#00ff66] hover:bg-[#00ff66]/20'
                        "
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">
                          {{ slot.enabled ? 'pause' : 'play_arrow' }}
                        </mat-icon>
                        <span>{{ slot.enabled ? 'Pausar' : 'Ativar' }}</span>
                      </button>

                      <button
                        type="button"
                        (click)="probeSlot(slot.id)"
                        [disabled]="probingSlot() === slot.id"
                        class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-2 py-1 text-[11px] text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer disabled:opacity-50"
                      >
                        <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">
                          {{ probingSlot() === slot.id ? 'sync' : 'network_check' }}
                        </mat-icon>
                        <span>Testar</span>
                      </button>
                    </div>
                  </div>

                  @if (probeResults()[slot.id]; as probe) {
                    <div
                      class="rounded border px-2 py-1 text-[10px]"
                      [class]="
                        probe.ok
                          ? 'border-[#00ff66]/45 bg-[#00ff66]/10 text-[#00ff66]'
                          : 'border-[#ff007f]/45 bg-[#ff007f]/10 text-[#ff70b8]'
                      "
                    >
                      {{ probe.message }}
                    </div>
                  }
                </div>
              }
            </div>
          </section>

          <!-- Bloco 2: Nós da Malha 3-IAs (Local + Subindo IP + Outro Server) -->
          <section class="rounded border border-[#1a2c22] bg-[#0d131a] p-3.5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2.5">
              <div>
                <div class="font-bold text-[#00e5ff]">
                  2. ENDEREÇOS DOS 3 NÓS DA MALHA (LOCAL + SUBINDO IP + OUTRO SERVER)
                </div>
                <div class="text-[11px] text-[#7da58d]">
                  Configure os endpoints HTTP/Ollama e baixe o script sem dependências para cada máquina.
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <a
                  href="/api/mesh/peer-script?kind=local"
                  class="inline-flex items-center gap-1 rounded border border-[#00ff66]/55 bg-[#00ff66]/10 px-2 py-1 text-[11px] text-[#00ff66] hover:bg-[#00ff66]/20"
                >
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">download</mat-icon>
                  <span>Script Local (.mjs)</span>
                </a>
                <a
                  href="/api/mesh/peer-script?kind=ip"
                  class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-2 py-1 text-[11px] text-[#00e5ff] hover:bg-[#00e5ff]/20"
                >
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">download</mat-icon>
                  <span>Script IP (.mjs)</span>
                </a>
              </div>
            </div>

            <form [formGroup]="nodesForm" (ngSubmit)="saveNodes()" class="space-y-3">
              <!-- Node 1: Local -->
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-3 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="inline-flex items-center gap-2 font-bold text-[#00ff66] cursor-pointer">
                    <input type="checkbox" formControlName="localEnabled" class="h-3.5 w-3.5 accent-[#00ff66]" />
                    <span>NÓ 1 · IA LOCAL (Ollama / Termux / PC)</span>
                  </label>
                  <span class="text-[10px] text-[#7da58d]">
                    {{ nodeStatusText('node-local') }}
                  </span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div class="sm:col-span-2">
                    <label for="node-local-url" class="block text-[10px] text-[#88b398] mb-0.5">Endpoint URL</label>
                    <input
                      id="node-local-url"
                      type="text"
                      formControlName="localEndpoint"
                      placeholder="http://127.0.0.1:11434/api/chat"
                      class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="node-local-model" class="block text-[10px] text-[#88b398] mb-0.5">Modelo</label>
                    <input
                      id="node-local-model"
                      type="text"
                      formControlName="localModel"
                      placeholder="gemma3:4b"
                      class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <!-- Node 2: Subindo IP -->
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-3 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="inline-flex items-center gap-2 font-bold text-[#00e5ff] cursor-pointer">
                    <input type="checkbox" formControlName="ipEnabled" class="h-3.5 w-3.5 accent-[#00e5ff]" />
                    <span>NÓ 2 · IA SUBINDO IP (VPS / Túnel / Peer IP)</span>
                  </label>
                  <span class="text-[10px] text-[#7da58d]">
                    {{ nodeStatusText('node-ip') }}
                  </span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div class="sm:col-span-2">
                    <label for="node-ip-url" class="block text-[10px] text-[#88b398] mb-0.5">Endpoint IP/HTTP</label>
                    <input
                      id="node-ip-url"
                      type="text"
                      formControlName="ipEndpoint"
                      placeholder="http://SEU-IP:3088/api/mesh/receive"
                      class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="node-ip-model" class="block text-[10px] text-[#88b398] mb-0.5">Modelo / Papel</label>
                    <input
                      id="node-ip-model"
                      type="text"
                      formControlName="ipModel"
                      placeholder="odominio-mesh-peer"
                      class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <!-- Node 3: Outro Server -->
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-3 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="inline-flex items-center gap-2 font-bold text-[#ff70b8] cursor-pointer">
                    <input type="checkbox" formControlName="remoteEnabled" class="h-3.5 w-3.5 accent-[#ff007f]" />
                    <span>NÓ 3 · IA OUTRO SERVER (Cloud / Hub Coordenador)</span>
                  </label>
                  <span class="text-[10px] text-[#7da58d]">
                    {{ nodeStatusText('node-remote') }}
                  </span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div class="sm:col-span-2">
                    <label for="node-remote-url" class="block text-[10px] text-[#88b398] mb-0.5">
                      Endpoint Remoto (vazio = arbitrar neste servidor)
                    </label>
                    <input
                      id="node-remote-url"
                      type="text"
                      formControlName="remoteEndpoint"
                      placeholder="https://outro-server.exemplo/api/mesh/receive"
                      class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#ff007f] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="node-remote-model" class="block text-[10px] text-[#88b398] mb-0.5">Modelo</label>
                    <input
                      id="node-remote-model"
                      type="text"
                      formControlName="remoteModel"
                      placeholder="gemini-4-hydrogen"
                      class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#ff007f] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  (click)="pingNodes()"
                  [disabled]="pingingNodes()"
                  class="inline-flex items-center gap-1.5 rounded border border-[#00e5ff]/60 bg-[#00e5ff]/10 px-3 py-1.5 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer disabled:opacity-50"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">
                    {{ pingingNodes() ? 'sync' : 'wifi_tethering' }}
                  </mat-icon>
                  <span>{{ pingingNodes() ? 'Testando 3 Nós...' : 'Testar 3 Nós (Ping)' }}</span>
                </button>

                <button
                  type="submit"
                  [disabled]="savingNodes()"
                  class="inline-flex items-center gap-1.5 rounded bg-[#00ff66] px-3.5 py-1.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer disabled:opacity-50"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">save</mat-icon>
                  <span>{{ savingNodes() ? 'Salvando...' : 'Salvar Nós' }}</span>
                </button>
              </div>
            </form>
          </section>
        </div>

        <!-- Footer -->
        <div
          class="flex items-center justify-between border-t border-[#1a2c22] bg-[#0d131a] px-4 py-2.5 text-[11px] text-[#7da58d]"
        >
          <span>Ødominio · Cofre Server-Side + Malha 3-IAs</span>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="rounded border border-[#1a2c22] bg-[#070a0e] px-3.5 py-1.5 text-xs text-[#e0f8e9] hover:border-[#00ff66]/60 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  `,
})
export class KeysMaintenanceModal implements OnInit {
  private readonly api = inject(NoctApi);

  readonly closeModal = output<void>();
  readonly stateChanged = output<void>();

  protected readonly loading = signal(false);
  protected readonly savingKeys = signal(false);
  protected readonly savingNodes = signal(false);
  protected readonly pingingNodes = signal(false);
  protected readonly probingSlot = signal<ServerKeySlotId | null>(null);
  protected readonly statusBanner = signal('');
  protected readonly statusBannerError = signal(false);

  protected readonly keyData = signal<KeyMaintenanceResponse | null>(null);
  protected readonly meshData = signal<MeshStateResponse | null>(null);
  protected readonly probeResults = signal<
    Partial<Record<ServerKeySlotId, KeyProbeResponse>>
  >({});

  protected readonly routingForm = new FormGroup({
    routingPolicy: new FormControl<KeyRoutingPolicy>('auto', {nonNullable: true}),
  });

  protected readonly nodesForm = new FormGroup({
    localEnabled: new FormControl<boolean>(true, {nonNullable: true}),
    localEndpoint: new FormControl<string>('', {nonNullable: true}),
    localModel: new FormControl<string>('gemma3:4b', {nonNullable: true}),
    ipEnabled: new FormControl<boolean>(true, {nonNullable: true}),
    ipEndpoint: new FormControl<string>('', {nonNullable: true}),
    ipModel: new FormControl<string>('odominio-mesh-peer', {nonNullable: true}),
    remoteEnabled: new FormControl<boolean>(true, {nonNullable: true}),
    remoteEndpoint: new FormControl<string>('', {nonNullable: true}),
    remoteModel: new FormControl<string>('gemini-4-hydrogen', {
      nonNullable: true,
    }),
  });

  ngOnInit(): void {
    void this.reloadAll();
  }

  protected async reloadAll(): Promise<void> {
    this.loading.set(true);
    try {
      const [keys, mesh] = await Promise.all([
        this.api.fetchKeyMaintenance(),
        this.api.fetchMeshState(),
      ]);
      this.keyData.set(keys);
      this.routingForm.patchValue({routingPolicy: keys.routingPolicy});
      this.meshData.set(mesh);
      this.patchNodesForm(mesh.nodes);
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Erro ao carregar chaves e nós.',
        true,
      );
    } finally {
      this.loading.set(false);
    }
  }

  private patchNodesForm(nodes: MeshNodeConfig[]): void {
    const local = nodes.find((n) => n.id === 'node-local');
    const ip = nodes.find((n) => n.id === 'node-ip');
    const remote = nodes.find((n) => n.id === 'node-remote');
    this.nodesForm.patchValue({
      localEnabled: local?.enabled ?? true,
      localEndpoint: local?.endpointUrl ?? '',
      localModel: local?.model ?? 'gemma3:4b',
      ipEnabled: ip?.enabled ?? true,
      ipEndpoint: ip?.endpointUrl ?? '',
      ipModel: ip?.model ?? 'odominio-mesh-peer',
      remoteEnabled: remote?.enabled ?? true,
      remoteEndpoint: remote?.endpointUrl ?? '',
      remoteModel: remote?.model ?? 'gemini-4-hydrogen',
    });
  }

  private setBanner(msg: string, isError = false): void {
    this.statusBanner.set(msg);
    this.statusBannerError.set(isError);
  }

  protected slotBadgeClass(status: string): string {
    if (status === 'active') {
      return 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]';
    }
    if (status === 'paused') {
      return 'border-[#ffaa00]/60 bg-[#ffaa00]/15 text-[#ffaa00]';
    }
    if (status === 'fallback') {
      return 'border-[#00e5ff]/60 bg-[#00e5ff]/15 text-[#00e5ff]';
    }
    return 'border-[#ff007f]/60 bg-[#ff007f]/15 text-[#ff70b8]';
  }

  protected slotStatusLabel(status: string): string {
    if (status === 'active') return 'ATIVO';
    if (status === 'paused') return 'PAUSADO';
    if (status === 'fallback') return 'FALLBACK';
    return 'AUSENTE';
  }

  protected nodeStatusText(id: MeshNodeConfig['id']): string {
    const node = this.meshData()?.nodes.find((n) => n.id === id);
    if (!node) return 'Carregando...';
    const base = (node.status || 'offline').toUpperCase();
    const lat = node.lastLatencyMs ? ` · ${node.lastLatencyMs}ms` : '';
    const err = node.lastError ? ` · ${node.lastError}` : '';
    return `${base}${lat}${err}`;
  }

  protected async saveRoutingPolicy(): Promise<void> {
    this.savingKeys.set(true);
    try {
      const policy = this.routingForm.controls.routingPolicy.getRawValue();
      const updated = await this.api.updateKeyMaintenance({
        routingPolicy: policy,
      });
      this.keyData.set(updated);
      this.setBanner(`Política de roteamento atualizada: ${policy}.`);
      this.stateChanged.emit();
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Falha ao salvar política.',
        true,
      );
    } finally {
      this.savingKeys.set(false);
    }
  }

  protected async toggleSlot(slotId: ServerKeySlotId): Promise<void> {
    const current = this.keyData();
    if (!current) return;
    this.savingKeys.set(true);
    try {
      const disabled = new Set(current.disabledSlots);
      if (disabled.has(slotId)) {
        disabled.delete(slotId);
      } else {
        disabled.add(slotId);
      }
      const updated = await this.api.updateKeyMaintenance({
        disabledSlots: Array.from(disabled),
      });
      this.keyData.set(updated);
      this.setBanner(`Slot "${slotId}" atualizado no servidor.`);
      this.stateChanged.emit();
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Erro ao alternar slot.',
        true,
      );
    } finally {
      this.savingKeys.set(false);
    }
  }

  protected async resetRouting(): Promise<void> {
    this.savingKeys.set(true);
    try {
      const updated = await this.api.updateKeyMaintenance({reset: true});
      this.keyData.set(updated);
      this.routingForm.patchValue({routingPolicy: updated.routingPolicy});
      this.setBanner('Rotas e slots restaurados para o modo automático.');
      this.stateChanged.emit();
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Erro ao resetar rotas.',
        true,
      );
    } finally {
      this.savingKeys.set(false);
    }
  }

  protected async probeSlot(slotId: ServerKeySlotId): Promise<void> {
    this.probingSlot.set(slotId);
    try {
      const res = await this.api.probeKeySlot(slotId);
      this.probeResults.update((prev) => ({...prev, [slotId]: res}));
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Falha ao testar chave.',
        true,
      );
    } finally {
      this.probingSlot.set(null);
    }
  }

  protected async saveNodes(): Promise<void> {
    this.savingNodes.set(true);
    try {
      const v = this.nodesForm.getRawValue();
      const updatedNodes = await this.api.saveMeshNodes([
        {
          id: 'node-local',
          enabled: v.localEnabled,
          endpointUrl: v.localEndpoint.trim(),
          model: v.localModel.trim() || 'gemma3:4b',
        },
        {
          id: 'node-ip',
          enabled: v.ipEnabled,
          endpointUrl: v.ipEndpoint.trim(),
          model: v.ipModel.trim() || 'odominio-mesh-peer',
        },
        {
          id: 'node-remote',
          enabled: v.remoteEnabled,
          endpointUrl: v.remoteEndpoint.trim(),
          model: v.remoteModel.trim() || 'gemini-4-hydrogen',
        },
      ]);
      this.meshData.update((prev) =>
        prev ? {...prev, nodes: updatedNodes} : prev,
      );
      this.setBanner('Endereços dos 3 nós salvos no servidor.');
      this.stateChanged.emit();
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Falha ao salvar nós.',
        true,
      );
    } finally {
      this.savingNodes.set(false);
    }
  }

  protected async pingNodes(): Promise<void> {
    this.pingingNodes.set(true);
    try {
      await this.saveNodes();
      const res = await this.api.pingMeshNodes();
      this.meshData.update((prev) =>
        prev ? {...prev, nodes: res.nodes} : prev,
      );
      const online = res.nodes.filter((n) => n.status === 'online').length;
      this.setBanner(`Ping concluído: ${online}/3 nós respondendo.`);
    } catch (err) {
      this.setBanner(
        err instanceof Error ? err.message : 'Erro ao testar nós.',
        true,
      );
    } finally {
      this.pingingNodes.set(false);
    }
  }
}
