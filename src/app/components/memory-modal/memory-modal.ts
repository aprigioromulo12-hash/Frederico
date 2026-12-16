import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {MemoryEntry, MessageRole} from '../../models/noct.types';
import {NoctStorage} from '../../services/noct-storage';
import {filterMemory} from '../../utils/noct-logic';

@Component({
  selector: 'app-memory-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-modal-title"
    >
      <div
        class="flex h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-[#00ff66]/45 bg-[#0d131a]"
      >
        <!-- Header -->
        <div
          class="flex items-center justify-between border-b border-[#1a2c22] px-5 py-3.5"
        >
          <div class="flex items-center gap-2 text-[#00ff66]">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">memory</mat-icon>
            <h2 id="memory-modal-title" class="font-display text-base font-semibold">
              Memória Viva ({{ memory().length }}/500)
            </h2>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            aria-label="Fechar painel de memória"
            class="rounded p-1.5 text-[#88b398] hover:text-white cursor-pointer"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
          </button>
        </div>

        <!-- Feedback Notice -->
        @if (notice()) {
          <div
            role="status"
            class="mx-5 mt-3 flex items-center justify-between rounded-md border border-[#00ff66]/40 bg-[#0a1410] px-3 py-2 text-xs text-[#00ff66]"
          >
            <span>{{ notice() }}</span>
            <button
              type="button"
              (click)="notice.set('')"
              aria-label="Fechar aviso"
              class="ml-2 text-[#88b398] hover:text-white cursor-pointer"
            >
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">close</mat-icon>
            </button>
          </div>
        }

        <!-- Backup & Actions Toolbar -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] px-5 py-3"
        >
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="exportEntries('full')"
              class="inline-flex items-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] hover:border-[#00ff66]/50 hover:text-[#00ff66] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">download</mat-icon>
              <span>Exportar .JSON</span>
            </button>

            <button
              type="button"
              (click)="exportEntries('context30')"
              class="inline-flex items-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] hover:border-[#00ff66]/50 hover:text-[#00ff66] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">history</mat-icon>
              <span>Últimos 30</span>
            </button>

            @if (searchQuery().trim() || roleFilter() !== 'all') {
              <button
                type="button"
                (click)="exportEntries('filtered')"
                class="inline-flex items-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#ffaa00] hover:border-[#ffaa00]/60 transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">filter_alt</mat-icon>
                <span>Filtradas ({{ filteredEntries().length }})</span>
              </button>
            }

            <input
              #importInput
              type="file"
              accept=".json,application/json"
              class="hidden"
              (change)="onImportFile($event)"
            />
            <button
              type="button"
              (click)="openImportPicker()"
              class="inline-flex items-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] hover:border-[#00ff66]/50 hover:text-[#00ff66] transition-colors cursor-pointer"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">upload_file</mat-icon>
              <span>Importar .JSON</span>
            </button>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            @if (!confirmingClear()) {
              <button
                type="button"
                (click)="confirmingClear.set(true)"
                class="inline-flex items-center gap-1.5 rounded-md border border-[#ff007f]/60 bg-[#ff007f]/15 px-2.5 py-1.5 text-xs font-semibold text-[#ff70b8] hover:bg-[#ff007f]/25 transition-colors cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">delete_outline</mat-icon>
                <span>Limpar Tudo</span>
              </button>
            } @else {
              <span class="text-xs text-[#ff70b8]">Confirmar?</span>
              <button
                type="button"
                (click)="confirmClear()"
                class="rounded-md bg-[#ff007f] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Sim, Apagar
              </button>
              <button
                type="button"
                (click)="confirmingClear.set(false)"
                class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-1.5 text-xs text-[#88b398] cursor-pointer"
              >
                Cancelar
              </button>
            }
          </div>
        </div>

        <!-- Search & Add Fact -->
        <div
          class="flex flex-col gap-2.5 border-b border-[#1a2c22] px-5 py-3 sm:flex-row sm:items-center"
        >
          <div class="relative flex-1">
            <label for="memory-search" class="sr-only">Buscar na memória</label>
            <mat-icon
              class="pointer-events-none absolute left-2.5 top-2.5 !text-[16px] !w-4 !h-4 text-[#88b398]"
            >
              search
            </mat-icon>
            <input
              id="memory-search"
              type="search"
              [formControl]="searchControl"
              placeholder="Buscar na memória viva..."
              class="w-full rounded-md border border-[#1a2c22] bg-[#070a0e] pl-8 pr-3 py-1.5 text-xs text-[#e0f8e9] placeholder-[#88b398]/60 focus:border-[#00ff66] focus:outline-none min-h-[36px]"
            />
          </div>

          <div
            class="flex items-center gap-1 rounded-md border border-[#1a2c22] bg-[#070a0e] p-1"
            role="group"
            aria-label="Filtrar por remetente"
          >
            <button
              type="button"
              (click)="roleFilter.set('all')"
              class="rounded px-2.5 py-1 text-xs transition-colors cursor-pointer"
              [class]="
                roleFilter() === 'all'
                  ? 'bg-[#1a2c22] text-[#00ff66] font-semibold'
                  : 'text-[#88b398] hover:text-white'
              "
            >
              Todas
            </button>
            <button
              type="button"
              (click)="roleFilter.set('faixa')"
              class="rounded px-2.5 py-1 text-xs transition-colors cursor-pointer"
              [class]="
                roleFilter() === 'faixa'
                  ? 'bg-[#1a2c22] text-[#ff70b8] font-semibold'
                  : 'text-[#88b398] hover:text-white'
              "
            >
              Faixa
            </button>
            <button
              type="button"
              (click)="roleFilter.set('luna')"
              class="rounded px-2.5 py-1 text-xs transition-colors cursor-pointer"
              [class]="
                roleFilter() === 'luna'
                  ? 'bg-[#1a2c22] text-[#00ff66] font-semibold'
                  : 'text-[#88b398] hover:text-white'
              "
            >
              Ødominio
            </button>
          </div>
        </div>

        <!-- Add Manual Fact -->
        <div class="flex items-center gap-2 border-b border-[#1a2c22] px-5 py-2.5">
          <label for="manual-fact" class="sr-only">Adicionar fato manual</label>
          <input
            id="manual-fact"
            type="text"
            [formControl]="manualFactControl"
            (keydown.enter)="addManualFact()"
            placeholder="Fixar fato manual na memória (ex: Meta diária R$ 250)..."
            class="flex-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-1.5 text-xs text-[#e0f8e9] placeholder-[#88b398]/60 focus:border-[#00ff66] focus:outline-none min-h-[36px]"
          />
          <button
            type="button"
            (click)="addManualFact()"
            class="inline-flex items-center gap-1 rounded-md bg-[#00ff66] px-3 py-1.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer min-h-[36px]"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">add</mat-icon>
            <span>Fixar</span>
          </button>
        </div>

        <!-- Memory List -->
        <div class="flex-1 space-y-2 overflow-y-auto px-5 py-3">
          @if (filteredEntries().length === 0) {
            <div class="py-12 text-center text-xs text-[#88b398]">
              @if (memory().length === 0) {
                Memória viva vazia. Envie mensagens ou importe um backup .json.
              } @else {
                Nenhum registro encontrado para esse filtro.
              }
            </div>
          } @else {
            @for (item of reversedFiltered(); track item.id) {
              <div
                class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-3.5 py-2.5 text-xs"
              >
                <div class="mb-1 flex items-center justify-between text-[11px]">
                  <span
                    class="font-bold"
                    [class]="item.role === 'faixa' ? 'text-[#ff70b8]' : 'text-[#00ff66]'"
                  >
                    {{ item.role === 'luna' ? 'ØDOMINIO' : item.role.toUpperCase() }}
                  </span>
                  <span class="font-mono-tech tabular-nums text-[#88b398]">
                    {{ item.data }}
                  </span>
                </div>
                <div class="whitespace-pre-wrap break-words text-[#e0f8e9]">{{ item.text }}</div>
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
})
export class MemoryModal {
  private readonly storage = inject(NoctStorage);

  readonly memory = input.required<MemoryEntry[]>();
  readonly updateMemory = output<MemoryEntry[]>();
  readonly clearMemory = output<void>();
  readonly closeModal = output<void>();

  private readonly importInputRef =
    viewChild<ElementRef<HTMLInputElement>>('importInput');

  protected readonly searchControl = new FormControl<string>('', {
    nonNullable: true,
  });
  protected readonly manualFactControl = new FormControl<string>('', {
    nonNullable: true,
  });

  protected readonly searchQuery = toSignal(this.searchControl.valueChanges, {
    initialValue: '',
  });
  protected readonly roleFilter = signal<'all' | MessageRole>('all');
  protected readonly confirmingClear = signal(false);
  protected readonly notice = signal('');

  protected readonly filteredEntries = computed(() =>
    filterMemory(this.memory(), this.searchQuery(), this.roleFilter()),
  );

  protected readonly reversedFiltered = computed(() =>
    [...this.filteredEntries()].reverse(),
  );

  protected exportEntries(mode: 'full' | 'context30' | 'filtered'): void {
    this.storage.exportJsonFile(
      this.memory(),
      mode,
      mode === 'filtered' ? this.filteredEntries() : undefined,
    );
    this.notice.set(`Arquivo .json (${mode}) exportado com sucesso.`);
  }

  protected openImportPicker(): void {
    this.importInputRef()?.nativeElement.click();
  }

  protected async onImportFile(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;

    try {
      const imported = await this.storage.readImportedJsonFile(file);
      this.updateMemory.emit(imported);
      this.notice.set(
        `Memória restaurada com ${imported.length} registros do arquivo.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro na importação.';
      this.notice.set(`Falha ao importar: ${msg}`);
    } finally {
      inputEl.value = '';
    }
  }

  protected addManualFact(): void {
    const text = this.manualFactControl.value.trim();
    if (!text) return;

    const entry: MemoryEntry = {
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'faixa',
      text,
      data: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    this.updateMemory.emit([...this.memory(), entry]);
    this.manualFactControl.setValue('');
    this.notice.set('Fato fixado na memória viva.');
  }

  protected confirmClear(): void {
    this.clearMemory.emit();
    this.confirmingClear.set(false);
    this.notice.set('Memória apagada com sucesso.');
  }
}
