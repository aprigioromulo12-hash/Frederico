import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {
  type DownloadCatalogItem,
  type DownloadCatalogResponse,
  NoctApi,
} from '../../services/noct-api';
import {NoctPwa} from '../../services/noct-pwa';
import {NoctStorage} from '../../services/noct-storage';

type CategoryFilter =
  | 'all'
  | 'zero-deps'
  | 'mobile'
  | 'certificate'
  | 'pwa-asset';

@Component({
  selector: 'app-downloads-center',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  template: `
    <div
      class="min-h-dvh w-full min-w-0 overflow-x-hidden bg-[#070a0e] text-[#e0f8e9]"
    >
      <!-- Dedicated 3-Zone Top Bar (No chat, no distractions) -->
      <header
        class="sticky top-0 z-30 border-b border-[#1a2c22] bg-[#0d131a]/95 backdrop-blur-md"
      >
        <div
          class="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3"
        >
          <a
            routerLink="/downloads"
            class="font-display text-sm sm:text-lg font-bold tracking-tight text-[#00ff66] whitespace-nowrap shrink-0"
          >
            Ødominio · Downloads
          </a>

          <nav
            aria-label="Seções da central de downloads"
            class="hidden md:flex items-center gap-6 text-xs font-medium text-[#88b398]"
          >
            <a
              href="#gerador-zero-deps"
              class="hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0"
            >
              Gerar Zero-Deps
            </a>
            <a
              href="#catalogo-total"
              class="hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0"
            >
              Catálogo Total
            </a>
            <a
              href="#memoria-local"
              class="hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0"
            >
              Backup Local
            </a>
          </nav>

          <a
            routerLink="/"
            class="inline-flex items-center gap-1.5 rounded-lg border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold text-[#e0f8e9] hover:border-[#00ff66]/60 hover:text-[#00ff66] transition-colors whitespace-nowrap shrink-0 min-h-[38px] sm:min-h-[40px]"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">arrow_back</mat-icon>
            <span class="sm:hidden">Terminal</span>
            <span class="hidden sm:inline">Voltar ao Terminal</span>
          </a>
        </div>
      </header>

      <main
        class="mx-auto w-full max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-8"
      >
        <!-- Focal Header & Live Inventory Summary -->
        <section class="space-y-4">
          <div class="space-y-2 max-w-3xl">
            <p class="text-xs font-medium text-[#00e5ff]">
              Central Exclusiva de Downloads · Protocolo 00_48
            </p>
            <h1
              class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#e0f8e9] [text-wrap:balance]"
            >
              Todos os Downloads e Gerador de App Completo Sem Dependências
            </h1>
            <p class="text-sm leading-relaxed text-[#88b398]">
              Baixe o aplicativo autônomo em arquivo único (sem npm, sem CDNs, com Terminal Ødominio-SH e Certificado ECDSA P-256 verificável offline), o servidor Node.js puro sem node_modules, o kit nativo Android para compilar .apk e todos os arquivos PWA.
            </p>
          </div>

          @if (catalog(); as cat) {
            <div
              class="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-[#1a2c22] bg-[#0d131a] p-4"
            >
              <div>
                <div class="text-[11px] text-[#88b398]">Arquivos Disponíveis</div>
                <div
                  class="mt-1 font-mono-tech text-lg font-bold text-[#00ff66] tabular-nums"
                >
                  {{ cat.totalCount }} itens
                </div>
              </div>
              <div>
                <div class="text-[11px] text-[#88b398]">Sem Dependências</div>
                <div
                  class="mt-1 font-mono-tech text-lg font-bold text-[#00e5ff] tabular-nums"
                >
                  {{ zeroDepsCount() }} prontos
                </div>
              </div>
              <div>
                <div class="text-[11px] text-[#88b398]">Volume Total</div>
                <div
                  class="mt-1 font-mono-tech text-lg font-bold text-[#e0f8e9] tabular-nums"
                >
                  {{ formatBytes(cat.totalBytes) }}
                </div>
              </div>
              <div>
                <div class="text-[11px] text-[#88b398]">Certificado Vinculado</div>
                <div
                  class="mt-1 font-mono-tech text-xs font-semibold text-[#ff70b8] break-all"
                >
                  {{ cat.certificateId }}
                </div>
              </div>
            </div>
          } @else if (loading()) {
            <div
              class="flex items-center gap-2 rounded-xl border border-[#1a2c22] bg-[#0d131a] p-4 text-xs text-[#88b398]"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 text-[#00ff66]">sync</mat-icon>
              <span>Calculando tamanhos reais e assinaturas SHA-256 no servidor...</span>
            </div>
          } @else if (errorMsg()) {
            <div
              class="rounded-xl border border-[#ff007f]/50 bg-[#ff007f]/10 p-4 text-xs text-[#ff70b8]"
            >
              {{ errorMsg() }}
            </div>
          }
        </section>

        <!-- Section 1: Gerador Sob Demanda de App Completo Sem Dependências -->
        <section
          id="gerador-zero-deps"
          class="rounded-xl border border-[#00ff66]/40 bg-[#0d131a] p-5 sm:p-6 space-y-5"
        >
          <div
            class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1a2c22] pb-4"
          >
            <div>
              <h2 class="font-display text-lg font-bold text-[#00ff66]">
                Gerar App Completo Sem Dependências
              </h2>
              <p class="mt-1 text-xs text-[#88b398]">
                Personalize e gere na hora seu pacote 100% autônomo (0 npm, 0 CDNs, WebCrypto ECDSA embutido).
              </p>
            </div>
            <span class="font-mono-tech text-[11px] text-[#00e5ff] whitespace-nowrap">
              HTML Único ou Node.js Puro
            </span>
          </div>

          <form [formGroup]="genForm" class="space-y-4">
            <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label class="block space-y-1.5 text-xs">
                <span class="text-[#88b398]">Nome do Aplicativo</span>
                <input
                  type="text"
                  formControlName="appName"
                  class="w-full rounded-lg border border-[#1a2c22] bg-[#070a0e] px-3 py-2.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none min-h-[42px]"
                />
              </label>

              <label class="block space-y-1.5 text-xs">
                <span class="text-[#88b398]">Titular / Dono da IA</span>
                <input
                  type="text"
                  formControlName="ownerName"
                  class="w-full rounded-lg border border-[#1a2c22] bg-[#070a0e] px-3 py-2.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none min-h-[42px]"
                />
              </label>

              <label class="block space-y-1.5 text-xs">
                <span class="text-[#88b398]">E-mail / Registro de Posse</span>
                <input
                  type="email"
                  formControlName="ownerEmail"
                  class="w-full rounded-lg border border-[#1a2c22] bg-[#070a0e] px-3 py-2.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none min-h-[42px]"
                />
              </label>

              <label class="block space-y-1.5 text-xs">
                <span class="text-[#88b398]">
                  URL do Servidor Cérebro (opcional · deixe vazio para 100% local)
                </span>
                <input
                  type="url"
                  formControlName="serverOrigin"
                  placeholder="https://..."
                  class="w-full rounded-lg border border-[#1a2c22] bg-[#070a0e] px-3 py-2.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none min-h-[42px]"
                />
              </label>
            </div>

            <div class="flex flex-wrap items-center gap-5 text-xs text-[#e0f8e9]">
              <label class="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  formControlName="fast3sDefault"
                  class="h-4 w-4 accent-[#00ff66]"
                />
                <span>Modo 3s automático (transferência paralela)</span>
              </label>
            </div>

            <div class="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                (click)="generateAndDownload('html')"
                [disabled]="generating()"
                class="inline-flex flex-1 min-w-[240px] items-center justify-center gap-2 rounded-lg bg-[#00ff66] px-5 py-3 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">
                  {{ generatingFormat() === 'html' ? 'sync' : 'bolt' }}
                </mat-icon>
                <span>
                  {{
                    generatingFormat() === 'html'
                      ? 'Gerando Arquivo Único...'
                      : 'Gerar App Completo Sem Dependência (.html)'
                  }}
                </span>
              </button>

              <button
                type="button"
                (click)="generateAndDownload('zip')"
                [disabled]="generating()"
                class="inline-flex flex-1 min-w-[240px] items-center justify-center gap-2 rounded-lg border border-[#00e5ff]/70 bg-[#00e5ff]/15 px-5 py-3 text-xs font-bold text-[#00e5ff] hover:bg-[#00e5ff]/25 disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">
                  {{ generatingFormat() === 'zip' ? 'sync' : 'folder_zip' }}
                </mat-icon>
                <span>
                  {{
                    generatingFormat() === 'zip'
                      ? 'Gerando Pacote ZIP...'
                      : 'Gerar App + Servidor Zero Dependência (.zip)'
                  }}
                </span>
              </button>
            </div>
          </form>

          @if (lastGenerated(); as gen) {
            <div
              class="rounded-lg border border-[#00ff66]/45 bg-[#070a0e] p-3.5 text-xs space-y-1.5"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <strong class="text-[#00ff66]">
                  Gerado e baixado com sucesso: {{ gen.filename }}
                </strong>
                <span class="font-mono-tech text-[#00e5ff] tabular-nums">
                  {{ formatBytes(gen.bytes) }} · {{ gen.certId }}
                </span>
              </div>
              @if (gen.sha256) {
                <div class="font-mono-tech text-[11px] text-[#88b398] break-all">
                  SHA-256: {{ gen.sha256 }}
                </div>
              }
            </div>
          }
        </section>

        <!-- Section 2: Catálogo Completo com Todos os Downloads Disponíveis -->
        <section id="catalogo-total" class="space-y-4">
          <div
            class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
          >
            <div class="min-w-0">
              <h2 class="font-display text-lg font-bold text-[#e0f8e9]">
                Catálogo Total Disponível para Download
              </h2>
              <p class="text-xs text-[#88b398]">
                Todos os pacotes, apps portáteis, projeto nativo Android, certificados e recursos PWA.
              </p>
            </div>

            <!-- Interactive Category Filter Tabs -->
            <div
              class="flex flex-wrap items-center gap-1 rounded-lg border border-[#1a2c22] bg-[#0d131a] p-1 shrink-0"
              role="tablist"
              aria-label="Filtrar downloads por categoria"
            >
              @for (tab of filterTabs; track tab.id) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeFilter() === tab.id"
                  (click)="activeFilter.set(tab.id)"
                  class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px]"
                  [class]="
                    activeFilter() === tab.id
                      ? 'bg-[#00ff66] text-[#05080a] font-bold'
                      : 'text-[#88b398] hover:text-[#e0f8e9]'
                  "
                >
                  {{ tab.label }}
                </button>
              }
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            @for (item of filteredItems(); track item.id) {
              <article
                class="flex flex-col justify-between gap-4 rounded-xl border border-[#1a2c22] bg-[#0d131a] p-5 hover:border-[#00ff66]/45 transition-colors"
              >
                <div class="space-y-2 min-w-0">
                  <div
                    class="flex items-center gap-2 text-[11px] font-mono-tech text-[#88b398]"
                  >
                    <span class="text-[#00e5ff] font-semibold">{{ item.format }}</span>
                    <span aria-hidden="true">·</span>
                    <span class="tabular-nums">{{ formatBytes(item.bytes) }}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      [class]="item.zeroDeps ? 'text-[#00ff66]' : 'text-[#ffaa00]'"
                    >
                      {{ item.zeroDeps ? '0 Dependências' : 'Requer SDK / npm' }}
                    </span>
                  </div>

                  <h3 class="font-display text-base font-bold text-[#e0f8e9]">
                    {{ item.title }}
                  </h3>

                  <p class="text-xs leading-relaxed text-[#88b398]">
                    {{ item.subtitle }}
                  </p>

                  <div
                    class="rounded-md border border-[#1a2c22] bg-[#070a0e] px-3 py-2 font-mono-tech text-[10px] text-[#7da58d] break-all"
                  >
                    <div>Arquivo: {{ item.filename }}</div>
                    <div>SHA-256: {{ item.sha256 }}</div>
                  </div>
                </div>

                <a
                  [href]="buildDownloadUrl(item)"
                  [attr.download]="item.filename"
                  class="inline-flex items-center justify-center gap-2 rounded-lg border border-[#00ff66]/60 bg-[#00ff66]/10 px-4 py-2.5 text-xs font-bold text-[#00ff66] hover:bg-[#00ff66] hover:text-[#05080a] transition-colors min-h-[44px]"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none">
                    download
                  </mat-icon>
                  <span>Baixar {{ item.filename }}</span>
                </a>
              </article>
            }
          </div>
        </section>

        <!-- Section 3: Local Browser Memory Export & PWA Refresh -->
        <section
          id="memoria-local"
          class="flex flex-col gap-4 rounded-xl border border-[#1a2c22] bg-[#0d131a] p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="space-y-1">
            <h2 class="font-display text-base font-bold text-[#e0f8e9]">
              Dados Locais do Seu Aparelho (Memória Viva e Cache PWA)
            </h2>
            <p class="text-xs text-[#88b398]">
              Memória atual neste navegador:
              <strong class="font-mono-tech text-[#00ff66] tabular-nums">
                {{ localMemoryCount() }}/500 registros
              </strong>
              · Cache offline:
              <strong class="font-mono-tech text-[#00e5ff] tabular-nums">
                {{ pwa.cachedResourcesCount() }} arquivos
              </strong>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              (click)="exportLocalMemory()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-[#ff007f]/60 bg-[#ff007f]/15 px-4 py-2.5 text-xs font-semibold text-[#ff70b8] hover:bg-[#ff007f]/25 transition-colors cursor-pointer min-h-[44px]"
            >
              <mat-icon class="!text-[17px] !w-4 !h-4 leading-none">download</mat-icon>
              <span>Baixar Memória Viva (.json)</span>
            </button>

            <button
              type="button"
              (click)="reloadCatalog()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-[#1a2c22] bg-[#070a0e] px-4 py-2.5 text-xs font-medium text-[#e0f8e9] hover:border-[#00ff66]/60 cursor-pointer min-h-[44px]"
            >
              <mat-icon class="!text-[17px] !w-4 !h-4 leading-none">refresh</mat-icon>
              <span>Atualizar Catálogo</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  `,
})
export class DownloadsCenter implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly api = inject(NoctApi);
  private readonly storage = inject(NoctStorage);
  protected readonly pwa = inject(NoctPwa);

  protected readonly loading = signal(true);
  protected readonly errorMsg = signal('');
  protected readonly catalog = signal<DownloadCatalogResponse | null>(null);
  protected readonly activeFilter = signal<CategoryFilter>('all');
  protected readonly generatingFormat = signal<'html' | 'zip' | null>(null);
  protected readonly generating = computed(() => this.generatingFormat() !== null);
  protected readonly localMemoryCount = signal(0);
  protected readonly lastGenerated = signal<{
    filename: string;
    bytes: number;
    sha256: string;
    certId: string;
  } | null>(null);

  protected readonly filterTabs: {id: CategoryFilter; label: string}[] = [
    {id: 'all', label: 'Todos'},
    {id: 'zero-deps', label: 'Sem Dependências'},
    {id: 'mobile', label: 'Celular e APK'},
    {id: 'certificate', label: 'Certificados'},
    {id: 'pwa-asset', label: 'Recursos PWA'},
  ];

  protected readonly genForm = new FormGroup({
    appName: new FormControl<string>('Ødominio', {nonNullable: true}),
    ownerName: new FormControl<string>('Faixa', {nonNullable: true}),
    ownerEmail: new FormControl<string>('sasamariaoliveira4@gmail.com', {
      nonNullable: true,
    }),
    serverOrigin: new FormControl<string>('', {nonNullable: true}),
    fast3sDefault: new FormControl<boolean>(true, {nonNullable: true}),
  });

  protected readonly zeroDepsCount = computed(() => {
    const items = this.catalog()?.items ?? [];
    return items.filter((i) => i.zeroDeps).length;
  });

  protected readonly filteredItems = computed(() => {
    const items = this.catalog()?.items ?? [];
    const f = this.activeFilter();
    if (f === 'all') return items;
    if (f === 'zero-deps') return items.filter((i) => i.zeroDeps);
    return items.filter((i) => i.category === f);
  });

  ngOnInit(): void {
    if (!this.isBrowser) return;
    this.pwa.init();
    const cfg = this.storage.loadConfig();
    const mem = this.storage.loadMemory();
    this.localMemoryCount.set(mem.length);
    this.genForm.patchValue({
      ownerName: cfg.personaName || 'Faixa',
      serverOrigin: window.location.origin,
      fast3sDefault: cfg.fastFallback,
    });
    void this.reloadCatalog();
  }

  async reloadCatalog(): Promise<void> {
    this.loading.set(true);
    this.errorMsg.set('');
    try {
      const val = this.genForm.getRawValue();
      const cat = await this.api.fetchDownloadsCatalog({
        ownerName: val.ownerName,
        ownerEmail: val.ownerEmail,
      });
      this.catalog.set(cat);
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar catálogo de downloads.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected buildDownloadUrl(item: DownloadCatalogItem): string {
    if (!item.url.startsWith('/api/download/')) return item.url;
    const val = this.genForm.getRawValue();
    const params = new URLSearchParams();
    if (val.ownerName.trim()) params.set('ownerName', val.ownerName.trim());
    if (val.ownerEmail.trim()) params.set('ownerEmail', val.ownerEmail.trim());
    if (
      item.id === 'zero-deps-html' ||
      item.id === 'zero-deps-server'
    ) {
      if (val.appName.trim()) params.set('appName', val.appName.trim());
      params.set('serverOrigin', val.serverOrigin.trim());
      params.set('crt', '0');
      params.set('fast3s', val.fast3sDefault ? '1' : '0');
    }
    const qs = params.toString();
    return qs ? `${item.url}?${qs}` : item.url;
  }

  protected async generateAndDownload(format: 'html' | 'zip'): Promise<void> {
    if (this.generating()) return;
    this.generatingFormat.set(format);
    this.errorMsg.set('');
    try {
      const val = this.genForm.getRawValue();
      const result = await this.api.generateZeroDepsApp({
        format,
        appName: val.appName.trim() || 'Ødominio',
        ownerName: val.ownerName.trim() || 'Faixa',
        ownerEmail: val.ownerEmail.trim() || 'sasamariaoliveira4@gmail.com',
        serverOrigin: val.serverOrigin.trim(),
        crtDefault: false,
        fast3sDefault: val.fast3sDefault,
      });

      const objUrl = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);

      this.lastGenerated.set({
        filename: result.filename,
        bytes: result.blob.size,
        sha256: result.sha256,
        certId: result.certId || this.catalog()?.certificateId || 'ODOM-0048',
      });
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar aplicativo sem dependências.',
      );
    } finally {
      this.generatingFormat.set(null);
    }
  }

  protected exportLocalMemory(): void {
    const mem = this.storage.loadMemory();
    this.storage.exportJsonFile(mem, 'full');
  }

  protected formatBytes(bytes: number): string {
    if (!bytes || bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
