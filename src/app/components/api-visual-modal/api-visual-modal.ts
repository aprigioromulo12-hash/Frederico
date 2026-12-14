import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  output,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {
  type FalVerifyResult,
  NoctApi,
  type VisualApiProvider,
  type VisualApisResponse,
} from '../../services/noct-api';
import {NoctStorage} from '../../services/noct-storage';
import {ApiTelemetryCharts} from '../api-telemetry-charts/api-telemetry-charts';

@Component({
  selector: 'app-api-visual-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ApiTelemetryCharts],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-visual-title"
    >
      <div
        class="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#00e5ff]/55 bg-[#0d131a]"
      >
        <!-- Header -->
        <div
          class="flex items-center justify-between gap-3 border-b border-[#1a2c22] px-4 py-3 sm:px-5 sm:py-3.5"
        >
          <div class="flex items-center gap-2 min-w-0 text-[#00e5ff]">
            <mat-icon class="!text-[20px] !w-5 !h-5 shrink-0">hub</mat-icon>
            <div class="min-w-0">
              <h2
                id="api-visual-title"
                class="font-display text-sm sm:text-base font-bold truncate"
              >
                Painel Visual de APIs · fal.ai &amp; Gemini
              </h2>
              <p class="text-[11px] text-[#88b398] truncate">
                Mapa de conexões, status mascarado de Secrets, testes ao vivo e gráficos D3.js
              </p>
            </div>
          </div>

          <button
            type="button"
            (click)="closeModal.emit()"
            aria-label="Fechar painel visual de APIs"
            class="rounded-md p-1.5 text-[#88b398] hover:text-white cursor-pointer shrink-0"
          >
            <mat-icon class="!text-[19px] !w-5 !h-5">close</mat-icon>
          </button>
        </div>

        <!-- Tabs + Live Action Strip -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] bg-[#0a0f14] px-4 py-2 sm:px-5"
        >
          <div role="tablist" aria-label="Visualizações das APIs" class="flex items-center gap-2">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'map'"
              (click)="activeTab.set('map')"
              class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
              [class]="
                activeTab() === 'map'
                  ? 'border-[#00e5ff]/60 bg-[#00e5ff]/15 text-[#00e5ff]'
                  : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
              "
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">schema</mat-icon>
              <span>Mapa fal.ai &amp; Rotas</span>
            </button>

            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'charts'"
              (click)="activeTab.set('charts')"
              class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
              [class]="
                activeTab() === 'charts'
                  ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]'
                  : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
              "
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">monitoring</mat-icon>
              <span>Gráficos D3.js ({{ telemetry().length }})</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="runFalVerify()"
              [disabled]="verifyingFal()"
              class="inline-flex items-center gap-1.5 rounded-md border border-[#00e5ff]/60 bg-[#00e5ff]/15 px-3 py-1.5 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/25 disabled:opacity-50 cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">
                {{ verifyingFal() ? 'sync' : 'bolt' }}
              </mat-icon>
              <span>{{ verifyingFal() ? 'Testando fal.ai...' : 'Testar fal.ai' }}</span>
            </button>

            <button
              type="button"
              (click)="runKey88Verify()"
              [disabled]="verifyingKey88()"
              class="inline-flex items-center gap-1.5 rounded-md border border-[#00ff66]/60 bg-[#00ff66]/10 px-3 py-1.5 text-xs font-semibold text-[#00ff66] hover:bg-[#00ff66]/20 disabled:opacity-50 cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">
                {{ verifyingKey88() ? 'sync' : 'vpn_key' }}
              </mat-icon>
              <span>{{ verifyingKey88() ? 'Testando 8.8...' : 'Testar Key 8.8' }}</span>
            </button>

            <button
              type="button"
              (click)="loadVisualApis()"
              [disabled]="loading()"
              aria-label="Atualizar mapa visual de APIs"
              class="inline-flex items-center gap-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#88b398] hover:text-[#e0f8e9] cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">
                refresh
              </mat-icon>
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-4 text-xs">
          @if (activeTab() === 'charts') {
            <app-api-telemetry-charts
              [records]="telemetry()"
              (clearTelemetry)="storage.clearTelemetry()"
            />
          } @else {
            @if (errorMsg()) {
              <div
                role="alert"
                class="rounded-lg border border-[#ff007f]/55 bg-[#ff007f]/10 px-3.5 py-2.5 text-[#ff70b8]"
              >
                {{ errorMsg() }}
              </div>
            }

            @if (falProbe(); as fp) {
              <div
                role="status"
                aria-live="polite"
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5"
                [class]="
                  fp.authValid
                    ? 'border-[#00ff66]/60 bg-[#00ff66]/10 text-[#00ff66]'
                    : fp.fallbackActive
                      ? 'border-[#ffaa00]/60 bg-[#ffaa00]/10 text-[#ffaa00]'
                      : 'border-[#ff007f]/60 bg-[#ff007f]/10 text-[#ff70b8]'
                "
              >
                <div class="flex items-center gap-2 min-w-0">
                  <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0">
                    {{ fp.authValid ? 'check_circle' : fp.fallbackActive ? 'alt_route' : 'warning' }}
                  </mat-icon>
                  <span>{{ fp.message }}</span>
                </div>
                <span class="font-mono-tech text-[11px] tabular-nums shrink-0">
                  {{ fp.latencyMs }} ms
                </span>
              </div>
            }

            @if (key88StatusMsg()) {
              <div
                role="status"
                aria-live="polite"
                class="rounded-lg border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-3.5 py-2 text-[#00e5ff]"
              >
                {{ key88StatusMsg() }}
              </div>
            }

            <!-- Visual SVG Topology Diagram -->
            <section
              class="rounded-xl border border-[#1a2c22] bg-[#070a0e] p-3.5 sm:p-4"
              aria-label="Diagrama visual das APIs conectadas"
            >
              <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span class="font-semibold text-[#e0f8e9]">
                  Topologia Visual em Tempo Real (Roteamento NOCT V12)
                </span>
                <span class="font-mono-tech text-[10px] text-[#88b398]">
                  Chaves nunca expostas ao navegador (apenas Secrets no servidor)
                </span>
              </div>

              <svg
                viewBox="0 0 760 210"
                class="w-full h-auto select-none"
                role="img"
                aria-label="Fluxo visual do NOCT V12 para fal.ai, Gemini API e Key 8.8"
              >
                <!-- Link lines from Core to 3 Providers -->
                <path
                  d="M 190 105 C 280 105, 310 38, 410 38"
                  fill="none"
                  [attr.stroke]="falVisualActive() ? '#00e5ff' : '#ffaa00'"
                  stroke-width="2.5"
                  [attr.stroke-dasharray]="falVisualActive() ? '0' : '6 5'"
                />
                <path
                  d="M 190 105 L 410 105"
                  fill="none"
                  [attr.stroke]="geminiProvider()?.configured ? '#00ff66' : '#ff007f'"
                  stroke-width="2.5"
                />
                <path
                  d="M 190 105 C 280 105, 310 172, 410 172"
                  fill="none"
                  [attr.stroke]="key88Provider()?.configured ? '#ff007f' : '#3a4f42'"
                  stroke-width="2.5"
                  [attr.stroke-dasharray]="key88Provider()?.dedicated ? '0' : '5 4'"
                />

                <!-- Core Node -->
                <rect
                  x="16"
                  y="68"
                  width="174"
                  height="74"
                  rx="10"
                  fill="#0d131a"
                  stroke="#00ff66"
                  stroke-width="2"
                />
                <text x="103" y="96" text-anchor="middle" fill="#00ff66" font-size="14" font-weight="700" font-family="monospace">
                  NOCT V12 CORE
                </text>
                <text x="103" y="116" text-anchor="middle" fill="#88b398" font-size="11" font-family="monospace">
                  Proxy Express Seguro
                </text>
                <text x="103" y="132" text-anchor="middle" fill="#00e5ff" font-size="10" font-family="monospace">
                  Rota /api/* + 00_48
                </text>

                <!-- Node 1: fal.ai -->
                <rect
                  x="410"
                  y="10"
                  width="334"
                  height="56"
                  rx="9"
                  fill="#0d131a"
                  [attr.stroke]="falVisualActive() ? '#00e5ff' : '#ffaa00'"
                  stroke-width="2"
                />
                <text x="426" y="33" fill="#00e5ff" font-size="13" font-weight="700" font-family="monospace">
                  fal.ai · FLUX.1 &amp; LLaVA
                </text>
                <text x="426" y="51" fill="#88b398" font-size="10.5" font-family="monospace">
                  {{ falSvgSubtitle() }}
                </text>
                <circle
                  cx="724"
                  cy="38"
                  r="7"
                  [attr.fill]="falVisualActive() ? '#00ff66' : '#ffaa00'"
                />

                <!-- Node 2: Gemini -->
                <rect
                  x="410"
                  y="77"
                  width="334"
                  height="56"
                  rx="9"
                  fill="#0d131a"
                  [attr.stroke]="geminiProvider()?.configured ? '#00ff66' : '#ff007f'"
                  stroke-width="2"
                />
                <text x="426" y="100" fill="#00ff66" font-size="13" font-weight="700" font-family="monospace">
                  Gemini API · Cérebro &amp; Live
                </text>
                <text x="426" y="118" fill="#88b398" font-size="10.5" font-family="monospace">
                  {{
                    geminiProvider()?.configured
                      ? 'GEMINI_API_KEY (' + (geminiProvider()?.maskedHint || '••••') + ') · Hydrogen / Live'
                      : 'Aguardando GEMINI_API_KEY em Secrets'
                  }}
                </text>
                <circle
                  cx="724"
                  cy="105"
                  r="7"
                  [attr.fill]="geminiProvider()?.configured ? '#00ff66' : '#ff007f'"
                />

                <!-- Node 3: Key 8.8 -->
                <rect
                  x="410"
                  y="144"
                  width="334"
                  height="56"
                  rx="9"
                  fill="#0d131a"
                  [attr.stroke]="key88Provider()?.configured ? '#ff007f' : '#3a4f42'"
                  stroke-width="2"
                />
                <text x="426" y="167" fill="#ff70b8" font-size="13" font-weight="700" font-family="monospace">
                  Gemini Key 8.8 · Uso Especial
                </text>
                <text x="426" y="185" fill="#88b398" font-size="10.5" font-family="monospace">
                  {{
                    key88Provider()?.dedicated
                      ? 'DEDICADA (' + (key88Provider()?.maskedHint || '••••') + ') · Modelos Extra'
                      : key88Provider()?.configured
                        ? 'COMPARTILHADA via GEMINI_API_KEY'
                        : 'Aguardando chave no servidor'
                  }}
                </text>
                <circle
                  cx="724"
                  cy="172"
                  r="7"
                  [attr.fill]="key88Provider()?.dedicated ? '#00e5ff' : key88Provider()?.configured ? '#00ff66' : '#ff007f'"
                />
              </svg>
            </section>

            <!-- Provider Visual Cards -->
            <div class="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              @for (prov of providers(); track prov.id) {
                <article
                  class="flex flex-col justify-between gap-3 rounded-xl border bg-[#070a0e] p-4"
                  [class]="
                    prov.id === 'falai'
                      ? 'border-[#00e5ff]/55'
                      : prov.id === 'gemini'
                        ? 'border-[#00ff66]/45'
                        : 'border-[#ff007f]/45'
                  "
                >
                  <div class="space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <div
                          class="font-display text-sm font-bold"
                          [class]="
                            prov.id === 'falai'
                              ? 'text-[#00e5ff]'
                              : prov.id === 'gemini'
                                ? 'text-[#00ff66]'
                                : 'text-[#ff70b8]'
                          "
                        >
                          {{ prov.name }}
                        </div>
                        <p class="mt-0.5 text-[11px] leading-snug text-[#88b398]">
                          {{ prov.role }}
                        </p>
                      </div>
                    </div>

                    <!-- Masked Secret Telemetry Strip -->
                    <div
                      class="rounded-md border border-[#1a2c22] bg-[#0d131a] p-2.5 font-mono-tech text-[11px] space-y-1"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[#88b398]">Variável:</span>
                        <span class="text-[#e0f8e9] font-semibold">{{ prov.envVar }}</span>
                      </div>
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[#88b398]">Estado:</span>
                        <span
                          class="font-semibold"
                          [class]="
                            prov.configured
                              ? 'text-[#00ff66]'
                              : prov.activeMode === 'fallback'
                                ? 'text-[#ffaa00]'
                                : 'text-[#ff70b8]'
                          "
                        >
                          {{ modeLabel(prov) }}
                        </span>
                      </div>
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[#88b398]">Chave Segura:</span>
                        <span class="text-[#00e5ff]">
                          {{
                            prov.maskedHint
                              ? prov.maskedHint + ' (' + prov.keyLength + ' chars)'
                              : 'Não definida'
                          }}
                        </span>
                      </div>
                    </div>

                    <!-- Endpoints list -->
                    <div class="space-y-1.5">
                      <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                        Modelos &amp; Rotas
                      </div>
                      @for (ep of prov.endpoints; track ep.id) {
                        <div
                          class="rounded border border-[#1a2c22] bg-[#0d131a]/70 px-2.5 py-1.5 text-[11px]"
                        >
                          <div class="flex items-center justify-between gap-1.5 font-semibold text-[#e0f8e9]">
                            <span>{{ ep.label }}</span>
                            <code class="text-[10px] text-[#00ff66]">{{ ep.command }}</code>
                          </div>
                          <div class="mt-0.5 font-mono-tech text-[10px] text-[#7da58d] truncate">
                            {{ ep.model }}
                          </div>
                        </div>
                      }
                    </div>
                  </div>

                  @if (prov.id === 'falai') {
                    <div class="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        (click)="triggerCommand('!imagem terminal cyberpunk verde neon NOCT 00_48')"
                        class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#00e5ff] px-3 py-2 text-[11px] font-bold text-[#05080a] hover:opacity-90 cursor-pointer whitespace-nowrap"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">auto_awesome</mat-icon>
                        <span>Gerar !imagem Teste</span>
                      </button>
                      <button
                        type="button"
                        (click)="runFalVerify()"
                        [disabled]="verifyingFal()"
                        class="inline-flex items-center justify-center gap-1 rounded-md border border-[#00e5ff]/60 bg-[#00e5ff]/10 px-2.5 py-2 text-[11px] font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/20 disabled:opacity-50 cursor-pointer"
                      >
                        <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">network_check</mat-icon>
                        <span>Ping</span>
                      </button>
                    </div>
                  }
                </article>
              }
            </div>

            <!-- Live Usage Summary Bar across fal.ai & Gemini -->
            <section
              class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1a2c22] bg-[#070a0e] p-3.5"
            >
              <div class="space-y-0.5">
                <div class="font-semibold text-[#e0f8e9]">
                  Histórico de Chamadas Registradas ({{ telemetry().length }})
                </div>
                <div class="text-[11px] text-[#88b398]">
                  Imagens / Visão fal.ai: <strong class="text-[#00e5ff] font-mono-tech tabular-nums">{{ imageCallsCount() }}</strong>
                  · Raciocínio Gemini: <strong class="text-[#00ff66] font-mono-tech tabular-nums">{{ thinkCallsCount() }}</strong>
                  · Voz TTS: <strong class="text-[#ff70b8] font-mono-tech tabular-nums">{{ ttsCallsCount() }}</strong>
                </div>
              </div>

              <button
                type="button"
                (click)="activeTab.set('charts')"
                class="inline-flex items-center gap-1.5 rounded-md border border-[#00ff66]/55 bg-[#00ff66]/10 px-3.5 py-2 text-xs font-semibold text-[#00ff66] hover:bg-[#00ff66]/20 cursor-pointer"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">monitoring</mat-icon>
                <span>Abrir Gráficos D3.js</span>
              </button>
            </section>
          }
        </div>

        <!-- Footer -->
        <div
          class="flex items-center justify-between gap-3 border-t border-[#1a2c22] px-4 py-3 sm:px-5"
        >
          <span class="text-[11px] text-[#88b398]">
            Configure ou troque <code class="text-[#00e5ff]">FAL_KEY</code> / <code class="text-[#00ff66]">GEMINI_API_KEY</code> em <strong>Settings &gt; Secrets</strong>.
          </span>
          <button
            type="button"
            (click)="closeModal.emit()"
            class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-4 py-2 text-xs font-medium text-[#e0f8e9] hover:border-[#00ff66]/50 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  `,
})
export class ApiVisualModal implements OnInit {
  private readonly api = inject(NoctApi);
  protected readonly storage = inject(NoctStorage);

  readonly runQuickCommand = output<string>();
  readonly closeModal = output<void>();

  protected readonly activeTab = signal<'map' | 'charts'>('map');
  protected readonly loading = signal(false);
  protected readonly verifyingFal = signal(false);
  protected readonly verifyingKey88 = signal(false);
  protected readonly errorMsg = signal('');
  protected readonly key88StatusMsg = signal('');
  protected readonly visualData = signal<VisualApisResponse | null>(null);
  protected readonly falProbe = signal<FalVerifyResult | null>(null);
  protected readonly telemetry = this.storage.telemetry;

  protected readonly providers = computed<VisualApiProvider[]>(
    () => this.visualData()?.providers ?? [],
  );

  protected readonly falProvider = computed(() =>
    this.providers().find((p) => p.id === 'falai') ?? null,
  );

  protected readonly falVisualActive = computed(() => {
    const prov = this.falProvider();
    const probe = this.falProbe();
    if (!prov?.configured) return false;
    if (probe && probe.configured && !probe.authValid) return false;
    return true;
  });

  protected readonly falSvgSubtitle = computed(() => {
    const prov = this.falProvider();
    const probe = this.falProbe();
    if (!prov?.configured) {
      return 'FAL_KEY ausente · Fallback Gemini Multimodal';
    }
    if (probe && !probe.authValid) {
      return 'FAL_KEY recusada (' + probe.statusCode + ') · Fallback Gemini ativo';
    }
    return 'FAL_KEY ATIVA (' + (prov.maskedHint || '••••') + ') · FLUX Schnell/Dev';
  });

  protected readonly geminiProvider = computed(() =>
    this.providers().find((p) => p.id === 'gemini') ?? null,
  );

  protected readonly key88Provider = computed(() =>
    this.providers().find((p) => p.id === 'key88') ?? null,
  );

  protected readonly imageCallsCount = computed(
    () => this.telemetry().filter((t) => t.endpoint === 'image').length,
  );

  protected readonly thinkCallsCount = computed(
    () => this.telemetry().filter((t) => t.endpoint === 'think').length,
  );

  protected readonly ttsCallsCount = computed(
    () => this.telemetry().filter((t) => t.endpoint === 'tts').length,
  );

  ngOnInit(): void {
    void this.loadVisualApis();
  }

  protected async loadVisualApis(): Promise<void> {
    this.loading.set(true);
    this.errorMsg.set('');
    try {
      const data = await this.api.fetchVisualApis();
      this.visualData.set(data);
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler o status visual das APIs.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected async runFalVerify(): Promise<void> {
    if (this.verifyingFal()) return;
    this.verifyingFal.set(true);
    try {
      const res = await this.api.verifyFalApi();
      this.falProbe.set(res);
      void this.loadVisualApis();
    } finally {
      this.verifyingFal.set(false);
    }
  }

  protected async runKey88Verify(): Promise<void> {
    if (this.verifyingKey88()) return;
    this.verifyingKey88.set(true);
    this.key88StatusMsg.set('');
    try {
      const res = await this.api.refreshKey88();
      if (res.verified) {
        this.key88StatusMsg.set(
          `Key 8.8 verificada (${res.model ?? 'gemini-4-hydrogen'} · ${res.latencyMs ?? 0}ms).`,
        );
      } else {
        this.key88StatusMsg.set(
          res.error || 'Falha ao verificar a Key 8.8 no servidor.',
        );
      }
      void this.loadVisualApis();
    } finally {
      this.verifyingKey88.set(false);
    }
  }

  protected triggerCommand(cmd: string): void {
    this.runQuickCommand.emit(cmd);
    this.closeModal.emit();
  }

  protected modeLabel(prov: VisualApiProvider): string {
    if (prov.id === 'falai') {
      const probe = this.falProbe();
      if (probe && prov.configured && !probe.authValid) {
        return 'Recusada (' + probe.statusCode + ') · Fallback';
      }
      if (probe && probe.authValid) {
        return 'Verificada (' + probe.latencyMs + 'ms)';
      }
    }
    switch (prov.activeMode) {
      case 'direct':
        return 'Ativa (Direto)';
      case 'dedicated':
        return 'Ativa (Dedicada)';
      case 'shared':
        return 'Pronta (Via Gemini)';
      case 'fallback':
        return 'Fallback Gemini';
      default:
        return 'Aguardando Secret';
    }
  }
}
