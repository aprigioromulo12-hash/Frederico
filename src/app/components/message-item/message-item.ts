import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import type {ChatMessage, LiveVoiceName, UiDensity} from '../../models/noct.types';
import {NoctAudio} from '../../services/noct-audio';
import {DEFAULT_VOICE_STYLE} from '../../utils/noct-logic';

@Component({
  selector: 'app-message-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <article
      class="flex w-full"
      [class.justify-end]="isFaixa()"
      [class.justify-start]="!isFaixa()"
    >
      <div
        class="max-w-[90%] sm:max-w-[78%] border leading-relaxed"
        [class]="containerClasses()"
        [style.border-radius.px]="borderRadiusPx()"
        [style.border-color]="isLuna() ? accentColor() + '55' : null"
      >
        <!-- Header Metadata (unboxed text with typographic separators) -->
        <div
          class="mb-2 flex items-center gap-2 border-b border-[#1a2c22]/80 pb-1.5 text-[11px]"
        >
          <span
            class="font-bold tracking-wide"
            [class]="senderColor()"
            [style.color]="isLuna() ? accentColor() : null"
          >
            {{ senderLabel() }}
          </span>
          <span aria-hidden="true" class="text-[#88b398]/50">·</span>
          <span class="font-mono-tech tabular-nums text-[#88b398]">
            {{ msg().data }}
          </span>
          @if (msg().mode && msg().mode !== 'normal') {
            <span aria-hidden="true" class="text-[#88b398]/50">·</span>
            <span class="text-[#ffaa00]">{{ msg().mode }}</span>
          }

          @if (isLuna()) {
            <div class="ml-auto flex items-center gap-1">
              @if (msg().cot) {
                <button
                  type="button"
                  (click)="toggleCot()"
                  [attr.aria-expanded]="showCot()"
                  aria-label="Inspecionar raciocínio em 3 passos"
                  class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#88b398] hover:text-[#00ff66] hover:bg-[#00ff66]/10 transition-colors cursor-pointer"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">
                    psychology
                  </mat-icon>
                  <span>CoT</span>
                </button>
              }
              <button
                type="button"
                (click)="speak()"
                aria-label="Ouvir resposta em voz cibernética"
                class="inline-flex items-center justify-center rounded p-1 text-[#88b398] hover:text-[#00ff66] hover:bg-[#00ff66]/10 transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">volume_up</mat-icon>
              </button>
            </div>
          }
        </div>

        <!-- Chain of Thought Disclosure -->
        @if (showCot() && msg().cot; as cot) {
          <div
            class="mb-3 rounded-md border border-[#1a2c22] bg-[#070a0e] p-2.5 text-xs text-[#88b398] space-y-1"
          >
            <div>
              <span class="text-[#00ff66] font-semibold">1. Alvo real:</span>
              {{ cot.target }}
            </div>
            <div>
              <span class="text-[#00ff66] font-semibold">2. Memória ativa:</span>
              {{ cot.memoryMatch }}
            </div>
            <div>
              <span class="text-[#00ff66] font-semibold">3. Equilíbrio e Ação:</span>
              {{ cot.lethalStrategy }}
            </div>
          </div>
        }

        <!-- Generated or Attached Image -->
        @if (msg().imageUrl) {
          <div class="mb-2.5 overflow-hidden rounded-md border border-[#1a2c22] bg-[#070a0e]">
            @if (!imageFailed()) {
              <img
                [src]="msg().imageUrl"
                alt="Imagem processada pelo Ødominio"
                referrerpolicy="no-referrer"
                (error)="imageFailed.set(true)"
                class="max-h-80 w-full object-contain block"
              />
            } @else {
              <div
                class="flex flex-col items-center justify-center gap-2 p-6 text-xs text-[#88b398]"
              >
                <mat-icon class="!text-2xl text-[#ffaa00]">broken_image</mat-icon>
                <span>Não foi possível carregar a visualização da imagem.</span>
              </div>
            }

            <div
              class="flex items-center justify-end gap-2 border-t border-[#1a2c22] px-2.5 py-1.5"
            >
              <a
                [href]="msg().imageUrl"
                download="odominio_imagem.png"
                class="inline-flex items-center gap-1 text-[11px] text-[#88b398] hover:text-[#00ff66] transition-colors"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">download</mat-icon>
                <span>Baixar</span>
              </a>
              <button
                type="button"
                (click)="requestModifyImage.emit(msg().imageUrl!)"
                class="inline-flex items-center gap-1 text-[11px] text-[#88b398] hover:text-[#ff007f] transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">auto_fix_high</mat-icon>
                <span>Modificar</span>
              </button>
            </div>
          </div>
        }

        <!-- Message Body -->
        <div
          class="whitespace-pre-wrap break-words text-[#e0f8e9]"
          [style.font-size.px]="fontSizePx()"
        >{{ msg().text }}</div>

        @if (msg().sources?.length) {
          <div class="mt-3 border-t border-[#1a2c22] pt-2 text-[11px]">
            <div class="mb-1 font-semibold text-[#00e5ff]">Fontes da busca</div>
            @for (source of msg().sources; track source.url) {
              <a
                [href]="source.url"
                target="_blank"
                rel="noopener noreferrer"
                referrerpolicy="no-referrer"
                class="block break-all text-[#88b398] underline hover:text-[#00e5ff]"
              >{{ source.title }}</a>
            }
          </div>
        }

        <!-- Model Metadata -->
        @if (msg().model) {
          <div class="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-[#88b398]">
            <span>{{ msg().model }}</span>
            @if (msg().keySlot === 'key-8.8' || msg().mode === 'key88') {
              <span aria-hidden="true">·</span>
              <span class="text-[#00e5ff] font-semibold">Key 8.8</span>
            }
            @if (msg().fallback) {
              <span aria-hidden="true">·</span>
              <span class="text-[#ffaa00]">transferência 3s</span>
            }
          </div>
        }
      </div>
    </article>
  `,
})
export class MessageItem {
  private readonly audio = inject(NoctAudio);

  readonly msg = input.required<ChatMessage>();
  readonly personaName = input<string>('Faixa');
  readonly voiceStyle = input<string>(DEFAULT_VOICE_STYLE);
  readonly liveVoice = input<LiveVoiceName>('Puck');
  readonly fontSizePx = input<number>(14);
  readonly borderRadiusPx = input<number>(8);
  readonly density = input<UiDensity>('normal');
  readonly accentColor = input<string>('#00ff66');
  readonly specialKey88Mode = input<boolean>(false);
  readonly requestModifyImage = output<string>();

  protected readonly showCot = signal(false);
  protected readonly imageFailed = signal(false);

  protected readonly isLuna = computed(() => this.msg().role === 'luna');
  protected readonly isFaixa = computed(() => this.msg().role === 'faixa');

  protected readonly senderLabel = computed(() => {
    if (this.isLuna()) return this.msg().model?.startsWith('Luma') ? 'LUMA' : 'ØDOMINIO 00_48';
    if (this.isFaixa()) return (this.personaName() || 'Faixa').toUpperCase();
    return 'SISTEMA';
  });

  protected readonly senderColor = computed(() => {
    if (this.isLuna()) return 'text-[#00ff66]';
    if (this.isFaixa()) return 'text-[#ff70b8]';
    return 'text-[#ffaa00]';
  });

  protected readonly paddingClasses = computed(() => {
    const d = this.density();
    if (d === 'compact') return 'px-3 py-2';
    if (d === 'comfortable') return 'px-5 py-4';
    return 'px-4 py-3';
  });

  protected readonly containerClasses = computed(() => {
    const pad = this.paddingClasses();
    if (this.isLuna()) {
      return `${pad} border-[#00ff66]/35 bg-[#0a1410]`;
    }
    if (this.isFaixa()) {
      return `${pad} border-[#ff007f]/40 bg-[#140d13]`;
    }
    if (this.msg().isError) {
      return `${pad} border-[#ff5555]/50 bg-[#1a0d0e]`;
    }
    return `${pad} border-[#ffaa00]/35 bg-[#12100a]`;
  });

  protected toggleCot(): void {
    this.showCot.update((v) => !v);
  }

  protected speak(): void {
    void this.audio.speakPersona(
      this.msg().text,
      this.voiceStyle(),
      this.liveVoice(),
      this.specialKey88Mode() || this.msg().keySlot === 'key-8.8',
    );
  }
}
