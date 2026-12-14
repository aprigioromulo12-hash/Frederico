import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {
  LiveVoiceName,
  NoctConfig,
  NoctProfile,
} from '../../models/noct.types';
import {NoctApi, type ServerHealth} from '../../services/noct-api';
import {NoctAudio} from '../../services/noct-audio';
import {NoctPwa} from '../../services/noct-pwa';
import {NoctStorage} from '../../services/noct-storage';
import {DEFAULT_VOICE_STYLE} from '../../utils/noct-logic';
import {ApiTelemetryCharts} from '../api-telemetry-charts/api-telemetry-charts';

@Component({
  selector: 'app-settings-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, ApiTelemetryCharts],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        class="flex max-h-[90vh] w-full flex-col rounded-lg border border-[#00ff66]/45 bg-[#0d131a]"
        [class]="activeTab() === 'telemetry' ? 'max-w-3xl' : 'max-w-lg'"
      >
        <div
          class="flex items-center justify-between border-b border-[#1a2c22] px-5 py-3.5"
        >
          <div class="flex items-center gap-2 text-[#00ff66]">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">settings</mat-icon>
            <h2 id="settings-modal-title" class="font-display text-base font-semibold">
              Configurações do NOCT V12
            </h2>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            aria-label="Fechar configurações"
            class="rounded p-1.5 text-[#88b398] hover:text-white cursor-pointer"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
          </button>
        </div>

        <!-- Tabs: Geral & Voz vs Telemetria D3.js -->
        <div
          role="tablist"
          aria-label="Seções de configurações"
          class="flex items-center gap-2 border-b border-[#1a2c22] bg-[#0a0f14] px-5 py-2"
        >
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'general'"
            (click)="activeTab.set('general')"
            class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
            [class]="
              activeTab() === 'general'
                ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
            "
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">tune</mat-icon>
            <span>Geral &amp; Voz</span>
          </button>

          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'telemetry'"
            (click)="activeTab.set('telemetry')"
            class="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
            [class]="
              activeTab() === 'telemetry'
                ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
            "
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">monitoring</mat-icon>
            <span>Uso da API &amp; D3.js</span>
            <span class="font-mono-tech text-[10px] opacity-80">({{ telemetry().length }})</span>
          </button>
        </div>

        @if (activeTab() === 'telemetry') {
          <div class="flex-1 overflow-y-auto px-5 py-4">
            <app-api-telemetry-charts
              [records]="telemetry()"
              (clearTelemetry)="onClearTelemetry()"
            />
          </div>
          <div class="flex items-center justify-end border-t border-[#1a2c22] px-5 py-3">
            <button
              type="button"
              (click)="closeModal.emit()"
              class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-4 py-2 text-xs text-[#e0f8e9] hover:border-[#00ff66]/50 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        } @else {
          <form
            [formGroup]="form"
            (ngSubmit)="submit()"
            class="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs"
          >
          @if (health(); as h) {
            <div
              class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3 text-[#88b398] space-y-1.5"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="font-semibold text-[#e0f8e9]">
                  Integração do Servidor
                </div>
                <button
                  type="button"
                  (click)="refreshKey88()"
                  [disabled]="refreshingKey88()"
                  class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/50 bg-[#00e5ff]/10 px-2 py-0.5 text-[11px] font-medium text-[#00e5ff] hover:bg-[#00e5ff]/20 disabled:opacity-50 cursor-pointer"
                >
                  <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">
                    sync
                  </mat-icon>
                  <span>{{ refreshingKey88() ? 'Verificando...' : 'Atualizar Key 8.8' }}</span>
                </button>
              </div>
              <div class="flex items-center gap-2">
                <span>Gemini API (Secrets):</span>
                <span [class]="h.geminiConfigured ? 'text-[#00ff66]' : 'text-[#ffaa00]'">
                  {{ h.geminiConfigured ? 'Configurada no servidor' : 'Aguardando GEMINI_API_KEY' }}
                </span>
              </div>
              <div class="flex items-center gap-2">
                <span>Key 8.8 (Uso Especial):</span>
                <span
                  [class]="
                    h.key88DedicatedConfigured
                      ? 'text-[#00e5ff]'
                      : h.key88Ready
                        ? 'text-[#00ff66]'
                        : 'text-[#ffaa00]'
                  "
                >
                  {{
                    h.key88DedicatedConfigured
                      ? 'Dedicada (GEMINI_KEY_8_8)'
                      : h.key88Ready
                        ? 'Pronta via GEMINI_API_KEY (Secrets)'
                        : 'Aguardando chave no servidor'
                  }}
                </span>
              </div>
              <div class="flex items-center gap-2">
                <span>fal.ai FLUX/LLaVA (opcional):</span>
                <span [class]="h.falConfigured ? 'text-[#00ff66]' : 'text-[#88b398]'">
                  {{ h.falConfigured ? 'Ativa no servidor' : 'Fallback via Gemini Multimodal' }}
                </span>
              </div>
              <div class="pt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="openKeysMaintenance.emit()"
                  class="inline-flex items-center gap-1.5 rounded border border-[#00ff66]/60 bg-[#00ff66]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00ff66] hover:bg-[#00ff66]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">vpn_key</mat-icon>
                  <span>Manutenção de Chaves &amp; Nós (3 IAs)</span>
                </button>
                <button
                  type="button"
                  (click)="openApisVisual.emit()"
                  class="inline-flex items-center gap-1.5 rounded border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">hub</mat-icon>
                  <span>Ver Minhas APIs Visualmente (fal.ai / Gemini)</span>
                </button>
              </div>
              @if (key88StatusMsg()) {
                <div class="pt-1 text-[11px] text-[#00e5ff]">
                  {{ key88StatusMsg() }}
                </div>
              }
            </div>
          }

          <div
            class="flex items-center justify-between gap-3 rounded-md border border-[#1a2c22] bg-[#070a0e] p-3"
          >
            <div class="space-y-0.5">
              <div class="font-semibold text-[#e0f8e9]">
                App Local Offline (PWA)
              </div>
              <div class="text-[11px] text-[#88b398]">
                {{
                  pwa.isInstalled()
                    ? 'Instalado no dispositivo'
                    : pwa.offlineReady()
                      ? 'Cache local 100% (' + pwa.cachedResourcesCount() + ' arquivos)'
                      : 'Manifest e Service Worker ativos'
                }}
              </div>
            </div>
            <button
              type="button"
              (click)="openPwaInstall.emit()"
              class="inline-flex items-center gap-1 rounded border border-[#00ff66]/55 bg-[#00ff66]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#00ff66] hover:bg-[#00ff66]/20 shrink-0 cursor-pointer"
            >
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">install_mobile</mat-icon>
              <span>{{ pwa.isInstalled() ? 'Status PWA' : 'Baixar App' }}</span>
            </button>
          </div>

          <div class="space-y-1.5">
            <label for="cfg-persona" class="block font-semibold text-[#88b398]">
              Nome do Operador
            </label>
            <input
              id="cfg-persona"
              type="text"
              formControlName="personaName"
              placeholder="Faixa"
              class="w-full rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-sm text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
            />
          </div>

          <div class="space-y-1.5">
            <label for="cfg-profile" class="block font-semibold text-[#88b398]">
              Perfil de Resposta
            </label>
            <select
              id="cfg-profile"
              formControlName="profile"
              class="w-full rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-sm text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
            >
              <option value="faixa">Faixa (Direto, cru e protetor)</option>
              <option value="pedagoga">Pedagoga (Didático, aulas e reforço)</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="cfg-models" class="block font-semibold text-[#88b398]">
              Modelos de Texto (ordem de fallback)
            </label>
            <input
              id="cfg-models"
              type="text"
              formControlName="models"
              class="w-full rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-sm text-[#e0f8e9] font-mono-tech focus:border-[#00ff66] focus:outline-none"
            />
          </div>

          <div class="space-y-1.5">
            <label for="cfg-voice" class="block font-semibold text-[#88b398]">
              Voz do Gemini Live
            </label>
            <select
              id="cfg-voice"
              formControlName="liveVoice"
              class="w-full rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-sm text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
            >
              <option value="Puck">Puck (Masculina / Animada)</option>
              <option value="Fenrir">Fenrir (Masculina / Intensa)</option>
              <option value="Charon">Charon (Masculina / Grave)</option>
              <option value="Zephyr">Zephyr (Natural / Direta)</option>
              <option value="Kore">Kore (Neutra)</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label for="cfg-voice-style" class="block font-semibold text-[#88b398]">
                Direção da Voz e Sotaque (TTS / Live)
              </label>
              <button
                type="button"
                (click)="testVoice()"
                [disabled]="testingVoice()"
                class="inline-flex items-center gap-1 rounded border border-[#00ff66]/50 bg-[#00ff66]/10 px-2 py-0.5 text-[11px] font-medium text-[#00ff66] hover:bg-[#00ff66]/20 disabled:opacity-50 cursor-pointer"
              >
                <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">volume_up</mat-icon>
                <span>{{ testingVoice() ? 'Falando...' : 'Testar Voz' }}</span>
              </button>
            </div>
            <textarea
              id="cfg-voice-style"
              rows="3"
              formControlName="voiceStyle"
              class="w-full rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-xs leading-relaxed text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
            ></textarea>
          </div>

          <div class="space-y-2.5 pt-1">
            <label class="flex items-center gap-2.5 cursor-pointer text-[#e0f8e9]">
              <input
                type="checkbox"
                formControlName="fastFallback"
                class="h-4 w-4 accent-[#00ff66]"
              />
              <span>Modo 3s ativo (máx. 3s por modelo; se não responder, passa para o outro e alterna)</span>
            </label>

            <label class="flex items-center gap-2.5 cursor-pointer text-[#e0f8e9]">
              <input
                type="checkbox"
                formControlName="cyberVoiceEnabled"
                class="h-4 w-4 accent-[#00ff66]"
              />
              <span>Leitura automática em voz recifense nas respostas</span>
            </label>

            <label class="flex items-center gap-2.5 cursor-pointer text-[#00e5ff]">
              <input
                type="checkbox"
                formControlName="specialKey88Mode"
                class="h-4 w-4 accent-[#00e5ff]"
              />
              <span>Modo Especial Key 8.8 (raciocínio aprofundado e rota prioritária)</span>
            </label>
          </div>

          <div
            class="flex items-center justify-end gap-2.5 border-t border-[#1a2c22] pt-4"
          >
            <button
              type="button"
              (click)="closeModal.emit()"
              class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-4 py-2 text-xs text-[#88b398] hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="inline-flex items-center gap-1.5 rounded-md bg-[#00ff66] px-4 py-2 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">save</mat-icon>
              <span>Salvar Ajustes</span>
            </button>
          </div>
        </form>
        }
      </div>
    </div>
  `,
})
export class SettingsModal implements OnInit {
  private readonly api = inject(NoctApi);
  private readonly audio = inject(NoctAudio);
  private readonly storage = inject(NoctStorage);
  protected readonly pwa = inject(NoctPwa);

  readonly config = input.required<NoctConfig>();
  readonly saveConfig = output<NoctConfig>();
  readonly openPwaInstall = output<void>();
  readonly openApisVisual = output<void>();
  readonly openKeysMaintenance = output<void>();
  readonly closeModal = output<void>();

  protected readonly health = signal<ServerHealth | null>(null);
  protected readonly testingVoice = signal(false);
  protected readonly refreshingKey88 = signal(false);
  protected readonly key88StatusMsg = signal('');
  protected readonly activeTab = signal<'general' | 'telemetry'>('general');
  protected readonly telemetry = this.storage.telemetry;

  protected readonly form = new FormGroup({
    personaName: new FormControl<string>('Faixa', {nonNullable: true}),
    profile: new FormControl<NoctProfile>('faixa', {nonNullable: true}),
    models: new FormControl<string>('gemini-4-hydrogen, gemini-3.1-flash-lite', {
      nonNullable: true,
    }),
    liveVoice: new FormControl<LiveVoiceName>('Puck', {nonNullable: true}),
    voiceStyle: new FormControl<string>(DEFAULT_VOICE_STYLE, {nonNullable: true}),
    fastFallback: new FormControl<boolean>(true, {nonNullable: true}),
    cyberVoiceEnabled: new FormControl<boolean>(true, {nonNullable: true}),
    specialKey88Mode: new FormControl<boolean>(false, {nonNullable: true}),
  });

  ngOnInit(): void {
    const cfg = this.config();
    this.form.patchValue({
      personaName: cfg.personaName,
      profile: cfg.profile,
      models: cfg.models,
      liveVoice: cfg.liveVoice,
      voiceStyle: cfg.voiceStyle || DEFAULT_VOICE_STYLE,
      fastFallback: cfg.fastFallback,
      cyberVoiceEnabled: cfg.cyberVoiceEnabled,
      specialKey88Mode: cfg.specialKey88Mode,
    });

    void this.api.checkHealth().then((h) => this.health.set(h));
  }

  protected async refreshKey88(): Promise<void> {
    if (this.refreshingKey88()) return;
    this.refreshingKey88.set(true);
    this.key88StatusMsg.set('');
    try {
      const res = await this.api.refreshKey88();
      this.health.set({
        ok: res.ok,
        geminiConfigured: res.geminiConfigured,
        falConfigured: res.falConfigured,
        key88DedicatedConfigured: res.key88DedicatedConfigured,
        key88Ready: res.key88Ready,
      });
      if (res.verified) {
        this.form.patchValue({specialKey88Mode: true});
        this.key88StatusMsg.set(
          `Key 8.8 verificada (${res.model ?? 'gemini-4-hydrogen'} · ${res.latencyMs ?? 0}ms).`,
        );
      } else {
        this.key88StatusMsg.set(
          res.error || 'Falha ao validar Key 8.8 no servidor.',
        );
      }
    } finally {
      this.refreshingKey88.set(false);
    }
  }

  protected async testVoice(): Promise<void> {
    const val = this.form.getRawValue();
    this.testingVoice.set(true);
    try {
      await this.audio.speakPersona(
        'E aí, meu faixa! Aqui é NOCT direto do Recife, pronto pra resolver na hora, visse!',
        val.voiceStyle || DEFAULT_VOICE_STYLE,
        val.liveVoice,
        val.specialKey88Mode,
      );
    } finally {
      this.testingVoice.set(false);
    }
  }

  protected onClearTelemetry(): void {
    this.storage.clearTelemetry();
  }

  protected submit(): void {
    const val = this.form.getRawValue();
    this.saveConfig.emit({
      ...this.config(),
      personaName: val.personaName.trim() || 'Faixa',
      profile: val.profile,
      models: val.models.trim() || 'gemini-4-hydrogen, gemini-3.1-flash-lite',
      liveVoice: val.liveVoice,
      voiceStyle: val.voiceStyle.trim() || DEFAULT_VOICE_STYLE,
      fastFallback: val.fastFallback,
      crtEffect: false,
      cyberVoiceEnabled: val.cyberVoiceEnabled,
      specialKey88Mode: val.specialKey88Mode,
    });
    this.closeModal.emit();
  }
}
