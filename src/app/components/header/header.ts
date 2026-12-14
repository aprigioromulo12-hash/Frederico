import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import type {NoctConfig} from '../../models/noct.types';
import type {ServerHealth} from '../../services/noct-api';
import {
  detectVoicePresetId,
  VOICE_PRESETS,
} from '../../utils/noct-logic';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <header
      class="w-full min-w-0 overflow-hidden border-b border-[#1a2c22] bg-[#0d131a]"
      [style.background-color]="config().uiLayout.cardColor"
    >
      <!-- 3-zone Top Bar -->
      <div
        class="flex items-center justify-between gap-1.5 px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-2.5"
      >
        <div class="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0">
          <span
            class="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-[#00ff66] whitespace-nowrap shrink-0"
            [style.color]="config().uiLayout.accentColor"
          >
            NOCT V12
          </span>

          <button
            type="button"
            (click)="refreshKey88.emit()"
            [disabled]="refreshingKey88()"
            aria-label="Atualizar e validar Gemini Key 8.8 no servidor"
            title="Clique para atualizar e validar a Gemini Key 8.8 no servidor"
            class="inline-flex items-center gap-1 rounded-md border px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[30px]"
            [class]="
              serverHealth()?.key88DedicatedConfigured
                ? 'border-[#00e5ff]/60 bg-[#00e5ff]/15 text-[#00e5ff] hover:bg-[#00e5ff]/25'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:border-[#00e5ff]/50 hover:text-[#00e5ff]'
            "
          >
            <mat-icon class="!text-[13px] sm:!text-[14px] !w-3.5 !h-3.5 leading-none">
              {{ refreshingKey88() ? 'sync' : 'vpn_key' }}
            </mat-icon>
            <span class="sm:hidden">8.8</span>
            <span class="hidden sm:inline">
              {{
                refreshingKey88()
                  ? 'Atualizando...'
                  : serverHealth()?.key88DedicatedConfigured
                    ? 'Key 8.8'
                    : 'Ativar 8.8'
              }}
            </span>
          </button>
        </div>

        <nav
          aria-label="Navegação do terminal"
          class="hidden md:flex items-center gap-2 lg:gap-3 text-[11px] text-[#88b398]"
        >
          <span class="font-mono-tech tabular-nums whitespace-nowrap shrink-0">
            Memória {{ memoryCount() }}/500
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            (click)="openMemory.emit()"
            class="hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Banco Vivo
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            (click)="exportBackup.emit()"
            class="hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Backup .JSON
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            (click)="openSettings.emit()"
            class="hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ajustes
          </button>
        </nav>

        <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            (click)="toggleTerminal.emit()"
            [attr.aria-pressed]="terminalOpen()"
            aria-label="Alternar entre Chat e Terminal interativo NOCT-SH"
            class="inline-flex sm:hidden items-center justify-center rounded-md border p-1.5 text-xs transition-colors shrink-0 cursor-pointer min-h-[34px] min-w-[34px]"
            [class]="
              terminalOpen()
                ? 'border-[#00e5ff] bg-[#00e5ff] text-[#05080a]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#00e5ff]'
            "
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">terminal</mat-icon>
          </button>

          <button
            type="button"
            (click)="toggleVoice.emit()"
            [attr.aria-pressed]="config().cyberVoiceEnabled"
            aria-label="Ativar ou desativar voz nas respostas"
            class="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] sm:min-h-[36px]"
            [class]="
              config().cyberVoiceEnabled
                ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
            "
            [style.border-color]="
              config().cyberVoiceEnabled ? config().uiLayout.accentColor + '99' : null
            "
            [style.color]="
              config().cyberVoiceEnabled ? config().uiLayout.accentColor : null
            "
          >
            <mat-icon class="!text-[15px] sm:!text-[16px] !w-4 !h-4 leading-none shrink-0">
              {{ config().cyberVoiceEnabled ? 'volume_up' : 'volume_off' }}
            </mat-icon>
            <span class="hidden sm:inline">{{
              config().cyberVoiceEnabled ? 'Voz Ativa' : 'Voz Off'
            }}</span>
          </button>

          <button
            type="button"
            (click)="toggleUiEditor.emit()"
            [attr.aria-pressed]="uiEditorActive()"
            aria-label="Abrir ou recolher editor da interface"
            class="hidden sm:inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            [class]="
              uiEditorActive()
                ? 'border-[#1a2c22] bg-[#070a0e] text-[#e0f8e9]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
            "
            [style.border-color]="uiEditorActive() ? config().uiLayout.accentColor : null"
            [style.color]="uiEditorActive() ? config().uiLayout.accentColor : null"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">tune</mat-icon>
            <span>Editor UI</span>
          </button>

          <button
            type="button"
            (click)="openLive.emit()"
            aria-label="Abrir Streaming de Voz Gemini Live"
            class="inline-flex items-center gap-1 sm:gap-1.5 rounded-md border border-[#ff007f]/60 bg-[#ff007f]/15 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-[#ff70b8] hover:bg-[#ff007f]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] sm:min-h-[36px]"
          >
            <mat-icon class="!text-[15px] sm:!text-[16px] !w-4 !h-4 leading-none">graphic_eq</mat-icon>
            <span class="sm:hidden">Live</span>
            <span class="hidden sm:inline">Live Voz</span>
          </button>

          <button
            type="button"
            (click)="mobileToolsOpen.set(!mobileToolsOpen())"
            [attr.aria-expanded]="mobileToolsOpen()"
            aria-label="Expandir ferramentas e modos"
            class="inline-flex sm:hidden items-center justify-center rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors shrink-0 cursor-pointer min-h-[34px]"
            [class]="
              mobileToolsOpen()
                ? 'border-[#00ff66] bg-[#00ff66]/15 text-[#00ff66]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398]'
            "
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">
              {{ mobileToolsOpen() ? 'expand_less' : 'tune' }}
            </mat-icon>
          </button>
        </div>
      </div>

      <!-- Compact Mode & Voice Toolbar (collapsible on mobile, always clean on sm+) -->
      <div
        class="w-full min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[#1a2c22]/80 px-2.5 py-1.5 sm:flex sm:flex-wrap sm:overflow-visible sm:px-6"
        [class]="mobileToolsOpen() ? 'flex' : 'hidden sm:flex'"
        role="toolbar"
        aria-label="Modos operacionais e utilitários"
      >
        <button
          type="button"
          (click)="toggleLearn.emit()"
          [attr.aria-pressed]="config().learnMode"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            config().learnMode
              ? 'border-[#ff007f] bg-[#ff007f] text-white'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">school</mat-icon>
          <span>Aprender</span>
        </button>

        <button
          type="button"
          (click)="toggleDirect.emit()"
          [attr.aria-pressed]="config().directMode"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            config().directMode
              ? 'border-[#00ff66] bg-[#00ff66] text-[#05080a] font-semibold'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">bolt</mat-icon>
          <span>Modo Direto</span>
        </button>

        <button
          type="button"
          (click)="toggleWinVsRed.emit()"
          [attr.aria-pressed]="config().winVsRedMode"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            config().winVsRedMode
              ? 'border-[#ffaa00] bg-[#ffaa00] text-[#05080a] font-semibold'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">local_fire_department</mat-icon>
          <span>Win vs Red</span>
        </button>

        <button
          type="button"
          (click)="toggleKey88.emit()"
          [attr.aria-pressed]="config().specialKey88Mode"
          aria-label="Ativar ou desativar Uso Especial da Key 8.8"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            config().specialKey88Mode
              ? 'border-[#00e5ff] bg-[#00e5ff] text-[#05080a] font-semibold'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#00e5ff]'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">vpn_key</mat-icon>
          <span>Key 8.8</span>
        </button>

        <button
          type="button"
          (click)="toggleFastFallback.emit()"
          [attr.aria-pressed]="config().fastFallback"
          aria-label="Ativar ou desativar máxima de 3 segundos com transferência automática"
          title="Máxima de 3s para responder: se não responder, passa para o outro e alterna"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            config().fastFallback
              ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66] font-semibold'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">timer</mat-icon>
          <span>Modo 3s</span>
        </button>

        <select
          aria-label="Selecionar estilo de voz"
          [value]="activePresetId()"
          (change)="onPresetChange($event)"
          class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-2 py-1 text-xs text-[#e0f8e9] hover:border-[#2e4d3b] focus:border-[#00ff66] focus:outline-none shrink-0 cursor-pointer min-h-[32px]"
        >
          @for (preset of presets; track preset.id) {
            <option
              [value]="preset.id"
              [selected]="preset.id === activePresetId()"
              class="bg-[#0d131a] text-[#e0f8e9]"
            >
              {{ preset.label }}
            </option>
          }
          @if (activePresetId() === 'custom') {
            <option
              value="custom"
              [selected]="true"
              class="bg-[#0d131a] text-[#e0f8e9]"
            >
              Voz: Personalizada
            </option>
          }
        </select>

        <button
          type="button"
          (click)="toggleTerminal.emit()"
          [attr.aria-pressed]="terminalOpen()"
          aria-label="Alternar entre Chat e Terminal interativo NOCT-SH"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            terminalOpen()
              ? 'border-[#00e5ff] bg-[#00e5ff] text-[#05080a] font-semibold'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#00e5ff]'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">terminal</mat-icon>
          <span>Terminal</span>
        </button>

        <button
          type="button"
          (click)="openKeysMaintenance.emit()"
          aria-label="Abrir manutenção de chaves e nós da malha 3-IAs"
          title="Manutenção de Chaves & Nós (Local + IP + Server)"
          class="inline-flex items-center gap-1 rounded-md border border-[#00ff66]/50 bg-[#00ff66]/10 px-2.5 py-1 text-xs font-medium text-[#00ff66] hover:bg-[#00ff66]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">key</mat-icon>
          <span>Chaves</span>
        </button>

        <button
          type="button"
          (click)="openCertificate.emit()"
          aria-label="Abrir Certificado de Propriedade da IA 00_48"
          class="inline-flex items-center gap-1 rounded-md border border-[#ff007f]/45 bg-[#ff007f]/10 px-2.5 py-1 text-xs font-medium text-[#ff70b8] hover:bg-[#ff007f]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">verified_user</mat-icon>
          <span>Certificado</span>
        </button>

        @if (!isPwaInstalled()) {
          <button
            type="button"
            (click)="openPwaInstall.emit()"
            aria-label="Baixar e instalar NOCT V12 como aplicativo no celular"
            title="Baixar NOCT V12 no celular (App Mobile / Android APK Kit / WebAPK)"
            class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
            [class]="
              canNativeInstallPwa()
                ? 'border-[#00ff66] bg-[#00ff66] text-[#05080a] hover:bg-[#33ff85]'
                : 'border-[#00ff66]/55 bg-[#00ff66]/10 text-[#00ff66] hover:bg-[#00ff66]/20'
            "
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">
              {{ offlineReadyPwa() ? 'download_for_offline' : 'download' }}
            </mat-icon>
            <span>Baixar App</span>
          </button>
        }

        <a
          href="/downloads"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Abrir nova janela somente com todos os downloads e gerador sem dependências"
          title="Abrir nova janela dedicada aos downloads completos"
          class="inline-flex items-center gap-1 rounded-md border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-2.5 py-1 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">open_in_new</mat-icon>
          <span>Janela Downloads</span>
        </a>

        <button
          type="button"
          (click)="openApisVisual.emit()"
          aria-label="Ver minhas APIs visualmente (fal.ai e Gemini)"
          title="Abrir painel visual de APIs fal.ai, Gemini e Key 8.8"
          class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          [class]="
            serverHealth()?.falConfigured
              ? 'border-[#00ff66]/60 bg-[#00ff66]/10 text-[#00ff66] hover:bg-[#00ff66]/20'
              : 'border-[#00e5ff]/55 bg-[#00e5ff]/10 text-[#00e5ff] hover:bg-[#00e5ff]/20'
          "
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">hub</mat-icon>
          <span>APIs · fal.ai</span>
        </button>

        @if (isSpeaking()) {
          <button
            type="button"
            (click)="stopVoice.emit()"
            aria-label="Parar reprodução de voz"
            class="inline-flex items-center gap-1 rounded-md border border-[#ff007f]/60 bg-[#ff007f]/15 px-2.5 py-1 text-xs font-medium text-[#ff70b8] hover:bg-[#ff007f]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">stop</mat-icon>
            <span>Parar</span>
          </button>
        }

        <div class="ml-auto flex items-center gap-1.5 shrink-0 md:hidden">
          <button
            type="button"
            (click)="openMemory.emit()"
            aria-label="Abrir painel de memória"
            class="inline-flex items-center gap-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2 py-1 text-xs text-[#e0f8e9] whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">memory</mat-icon>
            <span class="font-mono-tech tabular-nums">{{ memoryCount() }}</span>
          </button>

          <button
            type="button"
            (click)="exportBackup.emit()"
            aria-label="Exportar backup em JSON"
            class="inline-flex items-center justify-center rounded-md border border-[#1a2c22] bg-[#070a0e] p-1.5 text-[#e0f8e9] shrink-0 cursor-pointer min-h-[32px] min-w-[32px]"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">download</mat-icon>
          </button>

          <button
            type="button"
            (click)="openSettings.emit()"
            aria-label="Abrir configurações"
            class="inline-flex items-center justify-center rounded-md border border-[#1a2c22] bg-[#070a0e] p-1.5 text-[#e0f8e9] shrink-0 cursor-pointer min-h-[32px] min-w-[32px]"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">settings</mat-icon>
          </button>
        </div>
      </div>
    </header>
  `,
})
export class Header {
  readonly config = input.required<NoctConfig>();
  readonly memoryCount = input.required<number>();
  readonly isSpeaking = input<boolean>(false);
  readonly uiEditorActive = input<boolean>(true);
  readonly serverHealth = input<ServerHealth | null>(null);
  readonly refreshingKey88 = input<boolean>(false);
  readonly isPwaInstalled = input<boolean>(false);
  readonly canNativeInstallPwa = input<boolean>(false);
  readonly offlineReadyPwa = input<boolean>(false);
  readonly terminalOpen = input<boolean>(false);

  readonly toggleLearn = output<void>();
  readonly toggleDirect = output<void>();
  readonly toggleWinVsRed = output<void>();
  readonly toggleKey88 = output<void>();
  readonly refreshKey88 = output<void>();
  readonly toggleFastFallback = output<void>();
  readonly toggleVoice = output<void>();
  readonly stopVoice = output<void>();
  readonly selectVoicePreset = output<string>();
  readonly toggleUiEditor = output<void>();
  readonly exportBackup = output<void>();
  readonly openMemory = output<void>();
  readonly openLive = output<void>();
  readonly openSettings = output<void>();
  readonly openPwaInstall = output<void>();
  readonly toggleTerminal = output<void>();
  readonly openCertificate = output<void>();
  readonly openApisVisual = output<void>();
  readonly openKeysMaintenance = output<void>();

  protected readonly mobileToolsOpen = signal(false);
  protected readonly presets = VOICE_PRESETS;
  protected readonly activePresetId = computed(() =>
    detectVoicePresetId(this.config()),
  );

  protected onPresetChange(event: Event): void {
    const selectEl = event.target as HTMLSelectElement | null;
    if (!selectEl?.value || selectEl.value === 'custom') return;
    this.selectVoicePreset.emit(selectEl.value);
  }
}
