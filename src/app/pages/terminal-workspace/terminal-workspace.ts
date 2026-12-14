import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {ApiVisualModal} from '../../components/api-visual-modal/api-visual-modal';
import {CertificateModal} from '../../components/certificate-modal/certificate-modal';
import {Composer} from '../../components/composer/composer';
import {Header} from '../../components/header/header';
import {KeysMaintenanceModal} from '../../components/keys-maintenance-modal/keys-maintenance-modal';
import {LiveModal} from '../../components/live-modal/live-modal';
import {MemoryModal} from '../../components/memory-modal/memory-modal';
import {MessageItem} from '../../components/message-item/message-item';
import {PwaInstallModal} from '../../components/pwa-install-modal/pwa-install-modal';
import {QuickPrompts} from '../../components/quick-prompts/quick-prompts';
import {SettingsModal} from '../../components/settings-modal/settings-modal';
import {TerminalPane} from '../../components/terminal-pane/terminal-pane';
import {UiEditor} from '../../components/ui-editor/ui-editor';
import type {
  AiControlConfig,
  AttachmentItem,
  ChatMessage,
  MemoryEntry,
  NoctConfig,
  UiLayoutConfig,
} from '../../models/noct.types';
import {NoctApi, type ServerHealth} from '../../services/noct-api';
import {NoctAudio} from '../../services/noct-audio';
import {NoctPwa} from '../../services/noct-pwa';
import {NoctStorage} from '../../services/noct-storage';
import {
  applyVoicePreset,
  COMMANDS_HELP,
  DEFAULT_CONFIG,
  DEFAULT_UI_LAYOUT,
  normalizeAiControl,
  normalizeUiLayout,
  parseCommand,
} from '../../utils/noct-logic';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-terminal-workspace',
  imports: [
    MatIconModule,
    Header,
    QuickPrompts,
    MessageItem,
    Composer,
    SettingsModal,
    MemoryModal,
    LiveModal,
    PwaInstallModal,
    CertificateModal,
    ApiVisualModal,
    KeysMaintenanceModal,
    TerminalPane,
    UiEditor,
  ],
  templateUrl: './terminal-workspace.html',
})
export class TerminalWorkspace implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly storage = inject(NoctStorage);
  private readonly api = inject(NoctApi);
  private readonly audio = inject(NoctAudio);
  protected readonly pwa = inject(NoctPwa);

  private readonly chatEndRef = viewChild<ElementRef<HTMLDivElement>>('chatEnd');

  protected readonly config = signal<NoctConfig>({...DEFAULT_CONFIG});
  protected readonly memory = signal<MemoryEntry[]>([]);
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly isThinking = signal(false);
  protected readonly isSpeaking = this.audio.isSpeaking;

  protected readonly showSettings = signal(false);
  protected readonly showMemory = signal(false);
  protected readonly showLive = signal(false);
  protected readonly showPwaInstall = signal(false);
  protected readonly showCertificate = signal(false);
  protected readonly showApisVisual = signal(false);
  protected readonly showKeysMaintenance = signal(false);
  protected readonly showTerminal = signal(false);
  protected readonly showFloatingEditor = signal(false);
  protected readonly ui = computed(() => this.config().uiLayout);
  protected readonly uiEditorVisible = computed(
    () => this.ui().editorPinned || this.showFloatingEditor(),
  );
  protected readonly uiEditorActive = computed(
    () =>
      (this.ui().editorPinned && this.ui().editorExpanded) ||
      (!this.ui().editorPinned && this.showFloatingEditor()),
  );

  protected readonly lastImageUrl = signal('');
  protected readonly serverHealth = signal<ServerHealth | null>(null);
  protected readonly refreshingKey88 = signal(false);
  protected readonly draftCommand = signal<{text: string; nonce: number} | null>(
    null,
  );

  ngOnInit(): void {
    if (!this.isBrowser) return;
    this.pwa.init();
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'terminal') {
      this.showTerminal.set(true);
    }
    const loadedCfg = this.storage.loadConfig();
    this.config.set(loadedCfg);
    const storedMemory = this.storage.loadMemory();
    this.memory.set(storedMemory);
    if (storedMemory.length > 0) {
      this.messages.set(storedMemory.slice(-20));
    }
    void this.api.checkHealth().then((health) => {
      this.serverHealth.set(health);
    });
    void this.api.fetchOfflineBases().catch(() => {
      // Offline cache fallback handled by NoctStorage
    });
  }

  private nowTime(): string {
    return new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private scrollToBottom(): void {
    if (!this.isBrowser) return;
    setTimeout(() => {
      this.chatEndRef()?.nativeElement.scrollIntoView({behavior: 'smooth'});
    }, 30);
  }

  private appendMessage(msg: ChatMessage, persistToMemory = false): void {
    this.messages.update((prev) => [...prev, msg]);
    if (persistToMemory && (msg.role === 'faixa' || msg.role === 'luna')) {
      const entry: MemoryEntry = {
        id: msg.id,
        role: msg.role,
        text: msg.text,
        data: msg.data,
        ...(msg.mode ? {mode: msg.mode} : {}),
        ...(msg.model ? {model: msg.model} : {}),
        ...(msg.keySlot ? {keySlot: msg.keySlot} : {}),
        ...(msg.fallback !== undefined ? {fallback: msg.fallback} : {}),
        ...(msg.imageUrl ? {imageUrl: msg.imageUrl} : {}),
        ...(msg.cot ? {cot: msg.cot} : {}),
        ...(msg.sources?.length ? {sources: msg.sources} : {}),
      };
      this.memory.update((prev) => this.storage.saveMemory([...prev, entry]));
    }
    this.scrollToBottom();
  }

  protected updateConfig(next: NoctConfig): void {
    this.config.set(next);
    this.storage.saveConfig(next);
  }

  protected handleUpdateAiControl(ctrl: AiControlConfig): void {
    const cfg = this.config();
    this.updateConfig({
      ...cfg,
      aiControl: normalizeAiControl(ctrl),
    });
  }

  protected refreshHealthNow(): void {
    void this.api.checkHealth().then((health) => {
      this.serverHealth.set(health);
    });
  }

  protected toggleLearnMode(): void {
    const cfg = this.config();
    this.updateConfig({...cfg, learnMode: !cfg.learnMode});
  }

  protected toggleDirectMode(): void {
    const cfg = this.config();
    this.updateConfig({...cfg, directMode: !cfg.directMode});
  }

  protected toggleWinVsRedMode(): void {
    const cfg = this.config();
    this.updateConfig({...cfg, winVsRedMode: !cfg.winVsRedMode});
  }

  protected toggleSpecialKey88Mode(): void {
    const cfg = this.config();
    this.updateConfig({...cfg, specialKey88Mode: !cfg.specialKey88Mode});
  }

  protected async handleRefreshKey88(): Promise<void> {
    if (this.refreshingKey88()) return;
    this.refreshingKey88.set(true);
    try {
      const res = await this.api.refreshKey88();
      this.serverHealth.set({
        ok: res.ok,
        geminiConfigured: res.geminiConfigured,
        falConfigured: res.falConfigured,
        key88DedicatedConfigured: res.key88DedicatedConfigured,
        key88Ready: res.key88Ready,
      });

      if (res.verified) {
        const cfg = this.config();
        if (!cfg.specialKey88Mode) {
          this.updateConfig({...cfg, specialKey88Mode: true});
        }
        const slotLabel = res.key88DedicatedConfigured
          ? 'Dedicada (GEMINI_KEY_8_8)'
          : 'GEMINI_API_KEY (Secrets)';
        this.appendMessage({
          id: `sys_${Date.now()}`,
          role: 'sistema',
          text: `Gemini Key 8.8 atualizada e verificada com sucesso (${slotLabel} · ${res.model ?? 'gemini-4-hydrogen'} · ${res.latencyMs ?? 0}ms).`,
          data: this.nowTime(),
        });
      } else {
        this.appendMessage({
          id: `err_${Date.now()}`,
          role: 'sistema',
          text: `Falha ao atualizar Gemini Key 8.8: ${res.error || 'verifique Settings > Secrets.'}`,
          data: this.nowTime(),
          isError: true,
        });
      }
    } finally {
      this.refreshingKey88.set(false);
    }
  }

  protected toggleFastFallbackMode(): void {
    const cfg = this.config();
    this.updateConfig({...cfg, fastFallback: !cfg.fastFallback});
  }

  protected toggleTerminal(): void {
    this.showTerminal.update((prev) => !prev);
  }

  protected async handleOpenPwaInstall(): Promise<void> {
    if (this.pwa.canNativeInstall()) {
      const outcome = await this.pwa.promptInstall();
      if (outcome === 'accepted') {
        this.appendMessage({
          id: `sys_${Date.now()}`,
          role: 'sistema',
          text: 'NOCT V12 instalado localmente no dispositivo como App PWA.',
          data: this.nowTime(),
        });
        return;
      }
    }
    this.showPwaInstall.set(true);
  }

  protected toggleVoiceMode(): void {
    const cfg = this.config();
    const nextEnabled = !cfg.cyberVoiceEnabled;
    if (!nextEnabled) {
      this.audio.stopSpeaking();
    }
    this.updateConfig({...cfg, cyberVoiceEnabled: nextEnabled});
  }

  protected stopVoicePlayback(): void {
    this.audio.stopSpeaking();
  }

  protected handleSelectVoicePreset(presetId: string): void {
    const updated = applyVoicePreset(this.config(), presetId);
    this.updateConfig(updated);
    if (updated.cyberVoiceEnabled) {
      void this.audio.speakPersona(
        'Voz atualizada, meu faixa!',
        updated.voiceStyle,
        updated.liveVoice,
        updated.specialKey88Mode,
      );
    }
  }

  protected patchUiLayout(patch: Partial<UiLayoutConfig>): void {
    const cfg = this.config();
    const nextUi = normalizeUiLayout({...cfg.uiLayout, ...patch});
    if (cfg.uiLayout.editorPinned && !nextUi.editorPinned) {
      this.showFloatingEditor.set(true);
    } else if (nextUi.editorPinned) {
      this.showFloatingEditor.set(false);
    }
    this.updateConfig({
      ...cfg,
      uiLayout: nextUi,
    });
  }

  protected resetUiLayout(): void {
    const cfg = this.config();
    this.updateConfig({
      ...cfg,
      crtEffect: false,
      uiLayout: {
        ...DEFAULT_UI_LAYOUT,
        editorPinned: cfg.uiLayout.editorPinned,
        editorExpanded: cfg.uiLayout.editorExpanded,
      },
    });
  }

  protected toggleUiEditorPanel(): void {
    const curr = this.ui();
    if (curr.editorPinned) {
      this.patchUiLayout({editorExpanded: !curr.editorExpanded});
      return;
    }
    const nextOpen = !this.showFloatingEditor();
    this.showFloatingEditor.set(nextOpen);
    if (nextOpen && !curr.editorExpanded) {
      this.patchUiLayout({editorExpanded: true});
    }
  }

  protected exportBackupNow(): void {
    this.storage.exportJsonFile(this.memory(), 'full');
    this.appendMessage({
      id: `sys_${Date.now()}`,
      role: 'sistema',
      text: `Backup .json exportado (${this.memory().length} registros).`,
      data: this.nowTime(),
    });
  }

  protected onUpdateMemory(next: MemoryEntry[]): void {
    this.memory.set(this.storage.saveMemory(next));
  }

  protected onClearMemory(): void {
    this.memory.set(this.storage.saveMemory([]));
  }

  protected handleQuickPrompt(evt: {command: string; autoSend: boolean}): void {
    if (evt.autoSend) {
      void this.handleSend({text: evt.command, attachments: []});
      return;
    }
    this.draftCommand.set({text: evt.command, nonce: Date.now()});
  }

  protected handleModifyFromMessage(imageUrl: string): void {
    this.lastImageUrl.set(imageUrl);
    this.draftCommand.set({text: '!modificar ', nonce: Date.now()});
  }

  protected async handleSend(payload: {
    text: string;
    attachments: AttachmentItem[];
  }): Promise<void> {
    const text = payload.text.trim();
    const attachments = payload.attachments;
    if ((!text && attachments.length === 0) || this.isThinking()) return;

    const timeStr = this.nowTime();
    const attachSummary =
      attachments.length > 0
        ? ` [Anexos: ${attachments.map((a) => a.name).join(', ')}]`
        : '';

    this.appendMessage(
      {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'faixa',
        text: `${text || '(anexo enviado)'}${attachSummary}`,
        data: timeStr,
        attachments,
      },
      true,
    );

    const parsed = parseCommand(text, this.config(), attachments.length > 0);

    if (parsed.kind === 'search') {
      this.isThinking.set(true);
      this.scrollToBottom();
      try {
        const cfg = this.config();
        const res = await this.api.sendThink({
          prompt: parsed.query,
          memory: [],
          mode: 'normal',
          models: cfg.models,
          fastFallback: cfg.fastFallback,
          specialKey88: cfg.specialKey88Mode,
          profile: cfg.profile,
          personaName: cfg.personaName,
          attachments: [],
          aiControl: cfg.aiControl,
          webSearch: true,
        });
        if (!res.sources?.length) {
          throw new Error('A busca não retornou fontes verificáveis. Tente novamente.');
        }
        this.appendMessage(
          {
            id: `luma_${Date.now()}`,
            role: 'luna',
            text: res.answer,
            model: `Luma · busca na web · ${res.model}`,
            sources: res.sources,
            data: this.nowTime(),
          },
          true,
        );
      } catch (err) {
        this.appendMessage({
          id: `search_err_${Date.now()}`,
          role: 'sistema',
          text: `Não consegui concluir a busca na web: ${err instanceof Error ? err.message : 'erro desconhecido'}`,
          data: this.nowTime(),
          isError: true,
        });
      } finally {
        this.isThinking.set(false);
      }
      return;
    }

    if (parsed.kind === 'local') {
      if (parsed.command === 'ajuda') {
        this.appendMessage({
          id: `sys_${Date.now()}`,
          role: 'sistema',
          text: COMMANDS_HELP,
          data: timeStr,
        });
      } else if (parsed.command === 'backup') {
        this.exportBackupNow();
      } else if (parsed.command === 'limpar') {
        this.onClearMemory();
        this.appendMessage({
          id: `sys_${Date.now()}`,
          role: 'sistema',
          text: 'Memória do NOCT resetada com sucesso.',
          data: timeStr,
        });
      }
      return;
    }

    if (parsed.kind === 'untriggered') {
      this.appendMessage({
        id: `sys_${Date.now()}`,
        role: 'sistema',
        text: 'Guardado na memória local. Use "!" no início (ex: !oi luna) ou ative o Modo Direto.',
        data: timeStr,
      });
      return;
    }

    if (parsed.kind === 'image') {
      await this.handleImageCommand(parsed.action, parsed.prompt, attachments);
      return;
    }

    const lowText = text.toLowerCase();
    if (
      lowText === '!thomas' ||
      lowText.startsWith('!thomas ') ||
      lowText === '!real' ||
      lowText.startsWith('!real ') ||
      lowText === '!base' ||
      lowText.startsWith('!base ')
    ) {
      const baseFilter = lowText.startsWith('!thomas')
        ? ('Thomas' as const)
        : lowText.startsWith('!real')
          ? ('Real' as const)
          : undefined;
      const queryTerm = text.replace(/^!(?:thomas|real|base)\s*/i, '').trim();
      const {results, latencyMs} = await this.api.queryOfflineBases(queryTerm, baseFilter);
      const formatted =
        results.length > 0
          ? results
              .map((r) => `[${r.base} · ${r.key}]\n${r.content}`)
              .join('\n\n')
          : 'não sei — nenhum registro encontrado nas bases offline Thomas/Real para esse termo.';
      this.appendMessage(
        {
          id: `luna_${Date.now()}`,
          role: 'luna',
          text: formatted,
          model: `offline-base:${baseFilter ?? 'Thomas+Real'} (${latencyMs}ms)`,
          data: this.nowTime(),
        },
        false,
      );
      return;
    }

    this.isThinking.set(true);
    this.scrollToBottom();
    try {
      const cfg = this.config();
      const useSpecialKey88 = Boolean(
        cfg.specialKey88Mode || parsed.mode === 'key88',
      );
      const res = await this.api.sendThink({
        prompt: parsed.cleanPrompt,
        memory: this.memory(),
        mode: parsed.mode,
        models: cfg.models,
        fastFallback: cfg.fastFallback,
        specialKey88: useSpecialKey88,
        profile: cfg.profile,
        personaName: cfg.personaName,
        attachments,
        aiControl: cfg.aiControl,
      });

      this.appendMessage(
        {
          id: `luna_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'luna',
          text: res.answer,
          mode: parsed.mode,
          model: res.model,
          keySlot: res.keySlot ?? (useSpecialKey88 ? 'key-8.8' : 'standard'),
          fallback: res.fallback,
          cot: res.cot,
          data: this.nowTime(),
        },
        true,
      );

      if (cfg.cyberVoiceEnabled) {
        void this.audio.speakPersona(
          res.answer,
          cfg.voiceStyle,
          cfg.liveVoice,
          useSpecialKey88,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao consultar o NOCT.';
      this.appendMessage({
        id: `err_${Date.now()}`,
        role: 'sistema',
        text: `Falha na resposta: ${msg}`,
        data: this.nowTime(),
        isError: true,
      });
    } finally {
      this.isThinking.set(false);
    }
  }

  private async handleImageCommand(
    action: 'create' | 'modify' | 'read',
    prompt: string,
    attachments: AttachmentItem[],
  ): Promise<void> {
    const firstImage = attachments.find((a) => a.mime.startsWith('image/'));
    if (
      (action === 'modify' || action === 'read') &&
      !firstImage?.data &&
      !this.lastImageUrl()
    ) {
      this.appendMessage({
        id: `err_${Date.now()}`,
        role: 'sistema',
        text: 'Anexe uma foto pelo botão de clipe ou gere uma imagem com !imagem antes de usar este comando.',
        data: this.nowTime(),
        isError: true,
      });
      return;
    }

    this.isThinking.set(true);
    this.scrollToBottom();
    try {
      const cfg = this.config();
      const res = await this.api.sendImage({
        action,
        prompt,
        imageData: firstImage?.data,
        mime: firstImage?.mime,
        imageUrl: firstImage ? undefined : this.lastImageUrl(),
        specialKey88: cfg.specialKey88Mode,
      });

      if (action === 'read') {
        const answer = res.description || 'Análise concluída.';
        this.appendMessage(
          {
            id: `luna_${Date.now()}`,
            role: 'luna',
            text: answer,
            model: res.model,
            keySlot: res.keySlot,
            data: this.nowTime(),
          },
          true,
        );
        if (cfg.cyberVoiceEnabled) {
          void this.audio.speakPersona(
            answer,
            cfg.voiceStyle,
            cfg.liveVoice,
            cfg.specialKey88Mode,
          );
        }
      } else if (res.url) {
        this.lastImageUrl.set(res.url);
        this.appendMessage(
          {
            id: `luna_${Date.now()}`,
            role: 'luna',
            text:
              action === 'create'
                ? `Imagem gerada: "${prompt}"`
                : `Imagem modificada: "${prompt}"`,
            imageUrl: res.url,
            model: res.model,
            keySlot: res.keySlot,
            data: this.nowTime(),
          },
          true,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro na operação de imagem.';
      this.appendMessage({
        id: `err_${Date.now()}`,
        role: 'sistema',
        text: `Falha de imagem: ${msg}`,
        data: this.nowTime(),
        isError: true,
      });
    } finally {
      this.isThinking.set(false);
    }
  }
}
