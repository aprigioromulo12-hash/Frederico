import {ChangeDetectionStrategy, Component, output} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';

interface QuickPromptOption {
  label: string;
  command: string;
  icon: string;
  autoSend: boolean;
}

@Component({
  selector: 'app-quick-prompts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div
      class="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar sm:flex-wrap border-t border-[#1a2c22]/80 bg-[#0a0f14] px-2.5 py-1.5 sm:px-6"
      aria-label="Atalhos táticos"
    >
      @for (item of prompts; track item.label) {
        <button
          type="button"
          (click)="selectPrompt.emit({command: item.command, autoSend: item.autoSend})"
          class="inline-flex items-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1 text-[11px] text-[#88b398] hover:border-[#00ff66]/50 hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
        >
          <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">{{ item.icon }}</mat-icon>
          <span>{{ item.label }}</span>
        </button>
      }
    </div>
  `,
})
export class QuickPrompts {
  readonly selectPrompt = output<{command: string; autoSend: boolean}>();

  protected readonly prompts: QuickPromptOption[] = [
    {label: 'Surpresa da Luma', command: '!luma', icon: 'auto_awesome', autoSend: true},
    {label: 'Key 8.8', command: '!key88 ', icon: 'vpn_key', autoSend: false},
    {label: 'Estratégia', command: '!estrategia ', icon: 'route', autoSend: false},
    {label: 'Win vs Red', command: '!winvsred ', icon: 'local_fire_department', autoSend: false},
    {label: 'Psicologia', command: '!psicologia ', icon: 'psychology', autoSend: false},
    {label: 'Código', command: '!codigo ', icon: 'code', autoSend: false},
    {label: 'Matemática', command: '!matematica ', icon: 'calculate', autoSend: false},
    {label: 'Blindagem', command: '!blindagem ', icon: 'shield', autoSend: false},
    {label: 'Criar Imagem', command: '!imagem ', icon: 'image', autoSend: false},
    {label: 'Backup .JSON', command: '!backup', icon: 'download', autoSend: true},
    {label: 'Ajuda', command: '!ajuda', icon: 'help_outline', autoSend: true},
  ];
}
