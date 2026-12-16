import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {AttachmentItem} from '../../models/noct.types';
import {formatBytes} from '../../utils/noct-logic';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: {error?: string}) => void) | null;
  onresult:
    | ((event: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void)
    | null;
  start: () => void;
  stop: () => void;
}

@Component({
  selector: 'app-composer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div
      class="border-t border-[#1a2c22] bg-[#0d131a] px-2.5 py-2 sm:px-6 sm:py-3"
      [style.background-color]="cardColor()"
    >
      @if (voiceNotice()) {
        <div
          role="status"
          class="mb-2 flex items-center justify-between rounded-md border border-[#ffaa00]/40 bg-[#12100a] px-3 py-1.5 text-xs text-[#ffaa00]"
        >
          <span>{{ voiceNotice() }}</span>
          <button
            type="button"
            (click)="voiceNotice.set('')"
            aria-label="Fechar aviso de microfone"
            class="ml-2 text-[#ffaa00] hover:text-white cursor-pointer"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">close</mat-icon>
          </button>
        </div>
      }

      @if (attachments().length > 0) {
        <div class="mb-2 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          @for (att of attachments(); track att.id) {
            <div
              class="flex items-center gap-2 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] shrink-0"
            >
              @if (att.preview) {
                <img
                  [src]="att.preview"
                  [alt]="att.name"
                  class="h-7 w-7 rounded object-cover"
                />
              } @else {
                <mat-icon class="!text-[16px] !w-4 !h-4 text-[#00ff66]">
                  description
                </mat-icon>
              }
              <div class="flex flex-col leading-tight">
                <span class="max-w-[140px] truncate font-medium">{{ att.name }}</span>
                <span class="font-mono-tech text-[10px] text-[#88b398]">
                  {{ formatSize(att.sizeBytes) }}
                </span>
              </div>
              <button
                type="button"
                (click)="removeAttachment(att.id)"
                [attr.aria-label]="'Remover anexo ' + att.name"
                class="ml-1 rounded p-0.5 text-[#88b398] hover:text-[#ff007f] cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">close</mat-icon>
              </button>
            </div>
          }
        </div>
      }

      <div class="flex items-end gap-1.5 sm:gap-2 min-w-0">
        <input
          #fileInput
          type="file"
          class="hidden"
          multiple
          accept="image/*,video/*,.txt,.csv,.json,.md,.log"
          (change)="onFilesSelected($event)"
        />

        <button
          type="button"
          (click)="openFilePicker()"
          aria-label="Anexar foto, vídeo ou documento"
          title="Anexar imagem ou documento"
          class="inline-flex items-center justify-center rounded-md border border-[#1a2c22] bg-[#070a0e] p-2 text-[#88b398] hover:border-[#00ff66]/50 hover:text-[#00ff66] transition-colors shrink-0 cursor-pointer min-h-[42px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px]"
        >
          <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 leading-none">attach_file</mat-icon>
        </button>

        <button
          type="button"
          (click)="toggleMic()"
          [attr.aria-pressed]="isRecording()"
          aria-label="Gravar comando de voz"
          title="Ditar por voz (pt-BR)"
          class="inline-flex items-center justify-center rounded-md border p-2 transition-colors shrink-0 cursor-pointer min-h-[42px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px]"
          [class]="
            isRecording()
              ? 'border-[#ff007f] bg-[#ff007f]/20 text-[#ff70b8]'
              : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:border-[#00ff66]/50 hover:text-[#00ff66]'
          "
        >
          <mat-icon class="!text-[19px] sm:!text-[20px] !w-5 !h-5 leading-none">
            {{ isRecording() ? 'mic_off' : 'mic' }}
          </mat-icon>
        </button>

        <div class="flex-1 min-w-0">
          <label for="noct-composer-input" class="sr-only">
            Mensagem ou comando para o Ødominio
          </label>
          <textarea
            #textArea
            id="noct-composer-input"
            rows="1"
            [formControl]="textControl"
            (keydown)="onKeyDown($event)"
            placeholder="Mensagem..."
            [style.background-color]="bgColor()"
            [style.font-size.px]="fontSizePx()"
            [style.border-radius.px]="borderRadiusPx()"
            class="block w-full min-w-0 resize-none border border-[#1a2c22] bg-[#070a0e] px-2.5 sm:px-3 py-2 text-sm leading-6 text-[#e0f8e9] placeholder-[#88b398]/60 focus:border-[#00ff66] focus:outline-none min-h-[42px] sm:min-h-[44px] max-h-36"
          ></textarea>
        </div>

        <button
          type="button"
          (click)="submit()"
          [disabled]="isThinking()"
          aria-label="Enviar mensagem"
          [style.background-color]="accentColor()"
          [style.border-radius.px]="borderRadiusPx()"
          class="inline-flex items-center gap-1.5 bg-[#00ff66] px-3 sm:px-4 py-2.5 text-xs font-bold text-[#05080a] hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0 cursor-pointer min-h-[42px] sm:min-h-[44px]"
        >
          <mat-icon class="!text-[17px] !w-4 !h-4 leading-none">send</mat-icon>
          <span>{{ isThinking() ? 'Enviando' : 'Enviar' }}</span>
        </button>
      </div>
    </div>
  `,
})
export class Composer {
  readonly isThinking = input<boolean>(false);
  readonly draftCommand = input<{text: string; nonce: number} | null>(null);
  readonly accentColor = input<string>('#00ff66');
  readonly cardColor = input<string>('#0d131a');
  readonly bgColor = input<string>('#070a0e');
  readonly fontSizePx = input<number>(14);
  readonly borderRadiusPx = input<number>(8);
  readonly send = output<{text: string; attachments: AttachmentItem[]}>();

  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private readonly textAreaRef = viewChild<ElementRef<HTMLTextAreaElement>>('textArea');

  protected readonly textControl = new FormControl<string>('', {nonNullable: true});
  protected readonly attachments = signal<AttachmentItem[]>([]);
  protected readonly isRecording = signal(false);
  protected readonly voiceNotice = signal('');

  private activeRecognition: BrowserSpeechRecognition | null = null;

  constructor() {
    effect(() => {
      const draft = this.draftCommand();
      if (!draft) return;
      this.textControl.setValue(draft.text);
      setTimeout(() => {
        this.textAreaRef()?.nativeElement.focus();
      }, 0);
    });
  }

  protected formatSize(bytes: number): string {
    return formatBytes(bytes);
  }

  protected openFilePicker(): void {
    this.fileInputRef()?.nativeElement.click();
  }

  protected removeAttachment(id: string): void {
    this.attachments.update((list) => list.filter((a) => a.id !== id));
  }

  protected onFilesSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const files = Array.from(inputEl.files ?? []);
    for (const file of files) {
      const isImage = file.type.startsWith('image/');
      const reader = new FileReader();
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      if (isImage) {
        reader.onload = (ev) => {
          const result = String(ev.target?.result ?? '');
          const b64 = result.split(',')[1] ?? '';
          this.attachments.update((prev) => [
            ...prev,
            {
              id,
              name: file.name,
              mime: file.type,
              sizeBytes: file.size,
              data: b64,
              preview: result,
            },
          ]);
        };
        reader.readAsDataURL(file);
      } else {
        reader.onload = (ev) => {
          const text = String(ev.target?.result ?? '');
          this.attachments.update((prev) => [
            ...prev,
            {
              id,
              name: file.name,
              mime: file.type || 'text/plain',
              sizeBytes: file.size,
              text,
            },
          ]);
        };
        reader.readAsText(file);
      }
    }
    inputEl.value = '';
  }

  protected toggleMic(): void {
    if (this.isRecording() && this.activeRecognition) {
      this.activeRecognition.stop();
      this.isRecording.set(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      this.voiceNotice.set(
        'Reconhecimento de voz indisponível neste navegador. Use Chrome ou digite sua mensagem.',
      );
      return;
    }

    this.voiceNotice.set('');
    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.continuous = false;
    rec.interimResults = false;

    rec.onstart = () => this.isRecording.set(true);
    rec.onend = () => {
      this.isRecording.set(false);
      this.activeRecognition = null;
    };
    rec.onerror = () => {
      this.isRecording.set(false);
      this.activeRecognition = null;
      this.voiceNotice.set('Não foi possível capturar áudio do microfone.');
    };
    rec.onresult = (evt) => {
      const transcript = evt.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        const current = this.textControl.value.trim();
        this.textControl.setValue(current ? `${current} ${transcript}` : transcript);
      }
    };

    this.activeRecognition = rec;
    rec.start();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.submit();
    }
  }

  protected submit(): void {
    const text = this.textControl.value.trim();
    const currentAttachments = this.attachments();
    if ((!text && currentAttachments.length === 0) || this.isThinking()) {
      return;
    }
    this.send.emit({text, attachments: currentAttachments});
    this.textControl.setValue('');
    this.attachments.set([]);
  }
}
