import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import type {UiDensity, UiLayoutConfig} from '../../models/noct.types';
import {
  UI_THEME_PRESETS,
  type UiThemePreset,
} from '../../utils/noct-logic';

@Component({
  selector: 'app-ui-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <section
      aria-label="Editor manual da interface"
      class="relative z-30 border-b border-[#1a2c22] bg-[#0a0f14] text-xs text-[#e0f8e9]"
      [style.background-color]="ui().cardColor"
    >
      <!-- Compact Pinned Control Strip -->
      <div class="flex items-center justify-between gap-2 px-3 py-1.5 sm:px-6">
        <div class="flex items-center gap-1.5 min-w-0 truncate">
          <mat-icon
            class="!text-[15px] !w-4 !h-4 leading-none shrink-0"
            [style.color]="ui().accentColor"
          >
            tune
          </mat-icon>
          <span class="font-semibold tracking-wide whitespace-nowrap">
            Editor UI
          </span>
          <span class="hidden sm:inline text-[#88b398] whitespace-nowrap shrink-0">
            · {{ ui().editorPinned ? 'Fixado' : 'Solto' }}
          </span>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            (click)="resetDefaults()"
            aria-label="Resetar ajustes visuais para o padrão"
            class="inline-flex items-center gap-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2 py-1 text-[11px] text-[#88b398] hover:text-[#e0f8e9] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[28px]"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">restart_alt</mat-icon>
            <span class="hidden sm:inline">Resetar</span>
          </button>

          <button
            type="button"
            (click)="togglePin()"
            [attr.aria-pressed]="ui().editorPinned"
            aria-label="Fixar ou desafixar editor da interface"
            class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[28px]"
            [class]="
              ui().editorPinned
                ? 'border-[#1a2c22] bg-[#070a0e] text-[#e0f8e9]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
            "
            [style.border-color]="ui().editorPinned ? ui().accentColor : null"
            [style.color]="ui().editorPinned ? ui().accentColor : null"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">push_pin</mat-icon>
            <span>{{ ui().editorPinned ? 'Fixado' : 'Fixar' }}</span>
          </button>

          <button
            type="button"
            (click)="toggleExpand()"
            [attr.aria-expanded]="ui().editorExpanded"
            aria-label="Expandir ou recolher editor da interface"
            class="inline-flex items-center gap-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2 py-1 text-[11px] text-[#e0f8e9] hover:border-[#2e4d3b] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[28px]"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">
              {{ ui().editorExpanded ? 'expand_less' : 'expand_more' }}
            </mat-icon>
            <span>{{ ui().editorExpanded ? 'Fechar' : 'Ajeitar UI' }}</span>
          </button>
        </div>
      </div>

      <!-- Manual Controls Grid (overlays cleanly on mobile, inline on sm+) -->
      @if (ui().editorExpanded) {
        <div
          [style.background-color]="ui().cardColor"
          class="absolute inset-x-0 top-full z-30 grid max-h-[58dvh] overflow-y-auto border-b border-[#1a2c22] bg-[#0a0f14] shadow-lg sm:static sm:shadow-none sm:max-h-none grid-cols-1 gap-3 border-t border-[#1a2c22]/80 px-4 py-3 sm:grid-cols-2 lg:grid-cols-4 sm:px-6"
        >
          <!-- Colors & Theme -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] text-[#88b398]">
              <span>Cores &amp; Tema</span>
              <span class="font-mono-tech uppercase">{{ ui().accentColor }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              @for (preset of themePresets; track preset.id) {
                <button
                  type="button"
                  (click)="applyThemePreset(preset)"
                  [attr.aria-label]="'Tema ' + preset.label"
                  class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2 py-1 text-[11px] text-[#e0f8e9] hover:border-white/30 transition-colors cursor-pointer"
                  [style.border-color]="
                    ui().accentColor.toLowerCase() === preset.accentColor.toLowerCase()
                      ? preset.accentColor
                      : null
                  "
                >
                  <span
                    class="inline-block h-2.5 w-2.5 rounded-full"
                    [style.background-color]="preset.accentColor"
                  ></span>
                  <span>{{ preset.label }}</span>
                </button>
              }
              <label class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-1.5 py-0.5 text-[10px] text-[#88b398] cursor-pointer">
                <span>Destaque</span>
                <input
                  type="color"
                  aria-label="Cor de destaque manual"
                  [value]="ui().accentColor"
                  (input)="onColorChange('accentColor', $event)"
                  class="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-1.5 py-0.5 text-[10px] text-[#88b398] cursor-pointer">
                <span>Fundo</span>
                <input
                  type="color"
                  aria-label="Cor de fundo manual"
                  [value]="ui().bgColor"
                  (input)="onColorChange('bgColor', $event)"
                  class="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          <!-- Typography & Radius -->
          <div class="space-y-2">
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px] text-[#88b398]">
                <label for="ui-font-size">Fonte</label>
                <span class="font-mono-tech tabular-nums text-[#e0f8e9]">
                  {{ ui().fontSizePx }}px
                </span>
              </div>
              <input
                id="ui-font-size"
                type="range"
                min="12"
                max="18"
                step="1"
                aria-label="Tamanho da fonte"
                [value]="ui().fontSizePx"
                (input)="onRangeChange('fontSizePx', $event)"
                class="w-full cursor-pointer accent-[#00ff66]"
                [style.accent-color]="ui().accentColor"
              />
            </div>

            <div>
              <div class="mb-1 flex items-center justify-between text-[11px] text-[#88b398]">
                <label for="ui-radius">Cantos</label>
                <span class="font-mono-tech tabular-nums text-[#e0f8e9]">
                  {{ ui().borderRadiusPx }}px
                </span>
              </div>
              <input
                id="ui-radius"
                type="range"
                min="0"
                max="18"
                step="1"
                aria-label="Arredondamento das bordas"
                [value]="ui().borderRadiusPx"
                (input)="onRangeChange('borderRadiusPx', $event)"
                class="w-full cursor-pointer accent-[#00ff66]"
                [style.accent-color]="ui().accentColor"
              />
            </div>
          </div>

          <!-- Container Width & Density -->
          <div class="space-y-2">
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px] text-[#88b398]">
                <label for="ui-width">Largura</label>
                <div class="flex items-center gap-2">
                  <span class="font-mono-tech tabular-nums text-[#e0f8e9]">
                    {{ ui().fullWidth ? '100%' : ui().containerWidthPx + 'px' }}
                  </span>
                  <button
                    type="button"
                    (click)="toggleFullWidth()"
                    [attr.aria-pressed]="ui().fullWidth"
                    class="rounded border border-[#1a2c22] bg-[#070a0e] px-1.5 py-0.5 text-[10px] cursor-pointer"
                    [style.border-color]="ui().fullWidth ? ui().accentColor : null"
                    [style.color]="ui().fullWidth ? ui().accentColor : '#88b398'"
                  >
                    100%
                  </button>
                </div>
              </div>
              <input
                id="ui-width"
                type="range"
                min="640"
                max="1400"
                step="20"
                aria-label="Largura do terminal"
                [disabled]="ui().fullWidth"
                [value]="ui().containerWidthPx"
                (input)="onRangeChange('containerWidthPx', $event)"
                class="w-full cursor-pointer accent-[#00ff66] disabled:opacity-40"
                [style.accent-color]="ui().accentColor"
              />
            </div>

            <div>
              <div class="mb-1 text-[11px] text-[#88b398]">Espaçamento</div>
              <div class="grid grid-cols-3 gap-1">
                @for (opt of densityOptions; track opt.value) {
                  <button
                    type="button"
                    (click)="setDensity(opt.value)"
                    [attr.aria-pressed]="ui().density === opt.value"
                    class="rounded border border-[#1a2c22] bg-[#070a0e] px-2 py-1 text-[11px] transition-colors cursor-pointer"
                    [style.border-color]="
                      ui().density === opt.value ? ui().accentColor : null
                    "
                    [style.color]="
                      ui().density === opt.value ? ui().accentColor : '#88b398'
                    "
                  >
                    {{ opt.label }}
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Interface Elements Visibility -->
          <div class="space-y-1.5">
            <div class="text-[11px] text-[#88b398]">Blocos Visíveis</div>
            <div class="flex flex-col gap-1.5">
              <button
                type="button"
                (click)="toggleQuickPrompts()"
                [attr.aria-pressed]="ui().showQuickPrompts"
                class="flex items-center justify-between rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer"
              >
                <span>Atalhos Táticos</span>
                <span
                  class="font-semibold"
                  [style.color]="ui().showQuickPrompts ? ui().accentColor : '#88b398'"
                >
                  {{ ui().showQuickPrompts ? 'ON' : 'OFF' }}
                </span>
              </button>
            </div>
          </div>
        </div>
      }
    </section>
  `,
})
export class UiEditor {
  readonly ui = input.required<UiLayoutConfig>();

  readonly patchUi = output<Partial<UiLayoutConfig>>();
  readonly resetUi = output<void>();

  protected readonly themePresets = UI_THEME_PRESETS;
  protected readonly densityOptions: {value: UiDensity; label: string}[] = [
    {value: 'compact', label: 'Compacta'},
    {value: 'normal', label: 'Padrão'},
    {value: 'comfortable', label: 'Ampla'},
  ];

  protected togglePin(): void {
    this.patchUi.emit({editorPinned: !this.ui().editorPinned});
  }

  protected toggleExpand(): void {
    this.patchUi.emit({editorExpanded: !this.ui().editorExpanded});
  }

  protected resetDefaults(): void {
    this.resetUi.emit();
  }

  protected applyThemePreset(preset: UiThemePreset): void {
    this.patchUi.emit({
      accentColor: preset.accentColor,
      bgColor: preset.bgColor,
      cardColor: preset.cardColor,
    });
  }

  protected onColorChange(
    field: 'accentColor' | 'bgColor',
    event: Event,
  ): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl?.value) return;
    this.patchUi.emit({[field]: inputEl.value});
  }

  protected onRangeChange(
    field: 'fontSizePx' | 'containerWidthPx' | 'borderRadiusPx',
    event: Event,
  ): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const value = Number(inputEl.value);
    if (!Number.isFinite(value)) return;
    this.patchUi.emit({[field]: value});
  }

  protected toggleFullWidth(): void {
    this.patchUi.emit({fullWidth: !this.ui().fullWidth});
  }

  protected setDensity(density: UiDensity): void {
    this.patchUi.emit({density});
  }

  protected toggleQuickPrompts(): void {
    this.patchUi.emit({showQuickPrompts: !this.ui().showQuickPrompts});
  }
}
