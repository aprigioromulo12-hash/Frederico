import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {NoctConfig} from '../../models/noct.types';
import {
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from '../../services/noct-audio';

interface LiveLogEntry {
  id: string;
  speaker: 'SISTEMA' | 'FAIXA' | 'ØDOMINIO';
  text: string;
}

@Component({
  selector: 'app-live-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-modal-title"
    >
      <div
        class="flex max-h-[88vh] w-full max-w-lg flex-col rounded-lg border border-[#ff007f]/60 bg-[#0d131a]"
      >
        <div
          class="flex items-center justify-between border-b border-[#1a2c22] px-5 py-3.5"
        >
          <div class="flex items-center gap-2 text-[#ff70b8]">
            <mat-icon class="!text-[19px] !w-5 !h-5">graphic_eq</mat-icon>
            <h2 id="live-modal-title" class="font-display text-base font-semibold">
              Gemini Live — Streaming de Voz
            </h2>
          </div>
          <button
            type="button"
            (click)="close()"
            aria-label="Fechar Gemini Live"
            class="rounded p-1.5 text-[#88b398] hover:text-white cursor-pointer"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
          </button>
        </div>

        <!-- Real Connection Telemetry -->
        <div class="border-b border-[#1a2c22] bg-[#070a0e] px-5 py-4 text-center">
          <div class="flex items-center justify-center gap-2">
            @if (isConnected() && micActive()) {
              <span
                class="h-2.5 w-2.5 rounded-full bg-[#00ff66]"
                aria-hidden="true"
              ></span>
            }
            <span
              class="text-sm font-bold tracking-wide"
              [class]="
                hasError()
                  ? 'text-[#ff70b8]'
                  : isConnected()
                    ? 'text-[#00ff66]'
                    : 'text-[#ffaa00]'
              "
            >
              {{ statusText() }}
            </span>
          </div>
          <p class="mt-1 text-[11px] text-[#88b398]">
            Modelo {{ config().liveModel }} · Voz {{ config().liveVoice }} · PCM 16kHz / 24kHz{{ config().specialKey88Mode ? ' · Key 8.8' : '' }}
          </p>

          <div class="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              (click)="toggleMic()"
              [disabled]="!isConnected()"
              class="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer min-h-[40px]"
              [class]="
                micActive()
                  ? 'bg-[#ff007f] text-white hover:bg-[#ff2b95]'
                  : 'bg-[#00ff66] text-[#05080a] hover:bg-[#33ff85]'
              "
            >
              <mat-icon class="!text-[17px] !w-4 !h-4 leading-none">
                {{ micActive() ? 'mic_off' : 'mic' }}
              </mat-icon>
              <span>{{ micActive() ? 'Pausar Microfone' : 'Ativar Microfone' }}</span>
            </button>

            @if (hasError()) {
              <button
                type="button"
                (click)="reconnect()"
                class="inline-flex items-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#0d131a] px-3 py-2 text-xs text-[#e0f8e9] hover:border-[#00ff66] cursor-pointer min-h-[40px]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">refresh</mat-icon>
                <span>Reconectar</span>
              </button>
            }
          </div>
        </div>

        <!-- Live Transcript Feed -->
        <div class="flex-1 space-y-2 overflow-y-auto px-5 py-3 text-xs min-h-[160px]">
          @for (entry of logs(); track entry.id) {
            <div class="rounded border border-[#1a2c22] bg-[#070a0e] px-3 py-2">
              <span
                class="mr-2 font-bold"
                [class]="
                  entry.speaker === 'ØDOMINIO'
                    ? 'text-[#00ff66]'
                    : entry.speaker === 'FAIXA'
                      ? 'text-[#ff70b8]'
                      : 'text-[#ffaa00]'
                "
              >
                {{ entry.speaker }}:
              </span>
              <span class="text-[#e0f8e9]">{{ entry.text }}</span>
            </div>
          }
        </div>

        <!-- Text Turn Input for Live Session -->
        <div
          class="flex items-center gap-2 border-t border-[#1a2c22] px-5 py-3"
        >
          <label for="live-text-turn" class="sr-only">
            Enviar texto na sessão Live
          </label>
          <input
            id="live-text-turn"
            type="text"
            [formControl]="liveTextControl"
            (keydown.enter)="sendTextTurn()"
            placeholder="Ou digite algo para o Ødominio responder em voz..."
            class="flex-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-xs text-[#e0f8e9] placeholder-[#88b398]/60 focus:border-[#ff007f] focus:outline-none min-h-[40px]"
          />
          <button
            type="button"
            (click)="sendTextTurn()"
            [disabled]="!isConnected()"
            class="inline-flex items-center gap-1 rounded-md bg-[#00ff66] px-3 py-2 text-xs font-bold text-[#05080a] disabled:opacity-40 cursor-pointer min-h-[40px]"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">send</mat-icon>
            <span>Falar</span>
          </button>
        </div>

        <div class="border-t border-[#1a2c22] px-5 py-3 text-center">
          <button
            type="button"
            (click)="close()"
            class="inline-flex items-center gap-1.5 rounded-md bg-[#ff007f] px-5 py-2 text-xs font-bold text-white hover:bg-[#ff2b95] cursor-pointer min-h-[40px]"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">call_end</mat-icon>
            <span>Encerrar Conversa</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class LiveModal implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly config = input.required<NoctConfig>();
  readonly closeModal = output<void>();

  protected readonly statusText = signal('CONECTANDO AO GEMINI LIVE...');
  protected readonly isConnected = signal(false);
  protected readonly micActive = signal(false);
  protected readonly hasError = signal(false);
  protected readonly logs = signal<LiveLogEntry[]>([]);

  protected readonly liveTextControl = new FormControl<string>('', {
    nonNullable: true,
  });

  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private nextPlayTime = 0;

  ngOnInit(): void {
    if (this.isBrowser) {
      this.connectWebSocket();
    }
  }

  ngOnDestroy(): void {
    this.cleanup();
  }

  protected reconnect(): void {
    this.cleanup();
    this.connectWebSocket();
  }

  protected close(): void {
    this.cleanup();
    this.closeModal.emit();
  }

  private pushLog(speaker: LiveLogEntry['speaker'], text: string): void {
    this.logs.update((prev) => [
      ...prev.slice(-40),
      {
        id: `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker,
        text,
      },
    ]);
  }

  private connectWebSocket(): void {
    this.hasError.set(false);
    this.isConnected.set(false);
    this.statusText.set('CONECTANDO AO GEMINI LIVE...');

    const cfg = this.config();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({
      voice: cfg.liveVoice,
      profile: cfg.profile,
      personaName: cfg.personaName,
      voiceStyle: cfg.voiceStyle,
      key88: cfg.specialKey88Mode ? '1' : '0',
    });
    const url = `${proto}//${window.location.host}/api/live?${qs.toString()}`;

    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.pushLog('SISTEMA', 'Canal WebSocket aberto. Iniciando sessão Gemini Live...');
    };

    socket.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as {
          type?: string;
          audio?: string;
          text?: string;
          error?: string;
          model?: string;
          voice?: string;
        };

        if (msg.type === 'ready') {
          this.isConnected.set(true);
          this.statusText.set('SESSÃO ATIVA — CLIQUE EM ATIVAR MICROFONE');
          this.pushLog(
            'SISTEMA',
            `Conectado em ${msg.model || cfg.liveModel} (voz ${msg.voice || cfg.liveVoice}).`,
          );
        } else if (msg.type === 'audio' && msg.audio) {
          this.playPcmChunk(msg.audio);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          this.pushLog('FAIXA', msg.text);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          this.pushLog('ØDOMINIO', msg.text);
        } else if (msg.type === 'interrupted') {
          this.nextPlayTime = 0;
        } else if (msg.type === 'error') {
          this.hasError.set(true);
          this.statusText.set('ERRO NA SESSÃO GEMINI LIVE');
          this.pushLog('SISTEMA', msg.error || 'Falha na conexão.');
        } else if (msg.type === 'closed') {
          this.isConnected.set(false);
          this.micActive.set(false);
          this.statusText.set('SESSÃO ENCERRADA');
        }
      } catch {
        // Ignore non-JSON frame
      }
    };

    socket.onerror = () => {
      this.hasError.set(true);
      this.isConnected.set(false);
      this.statusText.set('ERRO DE CONEXÃO WEBSOCKET');
      this.pushLog(
        'SISTEMA',
        'Não foi possível abrir o canal de streaming. Verifique GEMINI_API_KEY e tente reconectar.',
      );
    };

    socket.onclose = () => {
      this.isConnected.set(false);
      this.micActive.set(false);
    };
  }

  protected async toggleMic(): Promise<void> {
    if (this.micActive()) {
      this.stopMic();
      this.statusText.set('MICROFONE PAUSADO');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      this.micStream = stream;
      this.inputCtx = new AudioContext({sampleRate: 16000});
      if (!this.outputCtx) {
        this.outputCtx = new AudioContext({sampleRate: 24000});
      }

      const source = this.inputCtx.createMediaStreamSource(stream);
      const processor = this.inputCtx.createScriptProcessor(4096, 1, 1);
      this.processorNode = processor;

      processor.onaudioprocess = (event) => {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
        const floatData = event.inputBuffer.getChannelData(0);
        const base64 = float32ToPcm16Base64(floatData);
        this.ws.send(JSON.stringify({audio: base64}));
      };

      source.connect(processor);
      processor.connect(this.inputCtx.destination);

      this.micActive.set(true);
      this.statusText.set('OUVINDO EM TEMPO REAL');
      this.pushLog('SISTEMA', 'Microfone ativo (16kHz PCM). Pode falar.');
    } catch {
      this.hasError.set(true);
      this.statusText.set('MICROFONE BLOQUEADO OU INDISPONÍVEL');
      this.pushLog(
        'SISTEMA',
        'Permita o acesso ao microfone no navegador ou use o campo de texto abaixo.',
      );
    }
  }

  protected sendTextTurn(): void {
    const text = this.liveTextControl.value.trim();
    if (!text || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (!this.outputCtx) {
      this.outputCtx = new AudioContext({sampleRate: 24000});
    }
    this.ws.send(JSON.stringify({text}));
    this.pushLog('FAIXA', text);
    this.liveTextControl.setValue('');
  }

  private playPcmChunk(base64: string): void {
    if (!this.outputCtx) {
      this.outputCtx = new AudioContext({sampleRate: 24000});
    }
    const ctx = this.outputCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const float32 = pcm16Base64ToFloat32(base64);
    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now, this.nextPlayTime);
    source.start(startAt);
    this.nextPlayTime = startAt + buffer.duration;
  }

  private stopMic(): void {
    this.micActive.set(false);
    try {
      this.processorNode?.disconnect();
      this.processorNode = null;
      this.micStream?.getTracks().forEach((t) => t.stop());
      this.micStream = null;
      if (this.inputCtx) {
        void this.inputCtx.close();
        this.inputCtx = null;
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  private cleanup(): void {
    this.stopMic();
    try {
      if (this.outputCtx) {
        void this.outputCtx.close();
        this.outputCtx = null;
      }
      this.nextPlayTime = 0;
      if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
        this.ws.close();
      }
      this.ws = null;
    } catch {
      // Ignore cleanup errors
    }
  }
}
