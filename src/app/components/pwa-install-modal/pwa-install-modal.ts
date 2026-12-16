import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {NoctPwa} from '../../services/noct-pwa';

@Component({
  selector: 'app-pwa-install-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterLink],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
    >
      <div
        class="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg border border-[#00ff66]/55 bg-[#0d131a]"
      >
        <div
          class="flex items-center justify-between border-b border-[#1a2c22] px-5 py-3.5"
        >
          <div class="flex items-center gap-2 text-[#00ff66]">
            <mat-icon class="!text-[19px] !w-5 !h-5">install_mobile</mat-icon>
            <h2 id="pwa-modal-title" class="font-display text-base font-semibold">
              Baixar App Ødominio (PWA Local)
            </h2>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            aria-label="Fechar janela de instalação PWA"
            class="rounded p-1.5 text-[#88b398] hover:text-white cursor-pointer"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
          </button>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs text-[#e0f8e9]">
          <!-- PWA Diagnostic Strip -->
          <div
            class="grid grid-cols-2 gap-2.5 rounded-md border border-[#1a2c22] bg-[#070a0e] p-3"
          >
            <div>
              <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                Manifest PWA
              </div>
              <div class="mt-0.5 font-semibold text-[#00ff66]">
                Ativo · Standalone
              </div>
            </div>

            <div>
              <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                Service Worker
              </div>
              <div
                class="mt-0.5 font-semibold"
                [class]="pwa.swRegistered() ? 'text-[#00ff66]' : 'text-[#ffaa00]'"
              >
                {{ pwa.swRegistered() ? 'Registrado (/service-worker.js)' : 'Ativando...' }}
              </div>
            </div>

            <div>
              <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                Pacote Local
              </div>
              <div class="mt-0.5 font-mono-tech font-semibold text-[#00e5ff] tabular-nums">
                {{
                  pwa.offlineReady()
                    ? '100% Offline (' + pwa.cachedResourcesCount() + ' arquivos)'
                    : 'Pronto para sincronizar'
                }}
              </div>
            </div>

            <div>
              <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                Conectividade
              </div>
              <div
                class="mt-0.5 font-semibold"
                [class]="pwa.isOnline() ? 'text-[#00ff66]' : 'text-[#ffaa00]'"
              >
                {{ pwa.isOnline() ? 'Online' : 'Modo Offline Local' }}
              </div>
            </div>
          </div>

          <!-- Direct File Downloads: Mobile App (.html) + Android Studio APK Kit (.zip) + Complete Server (.zip) -->
          <div class="space-y-2.5 rounded-md border border-[#00ff66]/35 bg-[#070a0e] p-3.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-[#00ff66]">
                Baixar Aplicativo Direto no Celular
              </span>
              <span class="font-mono-tech text-[10px] text-[#88b398]">
                App + Terminal + Certificado
              </span>
            </div>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <a
                href="/api/download/standalone-zero-deps"
                download="odominio-app-zero-deps.html"
                class="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#00ff66] px-3.5 py-2.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] transition-colors whitespace-nowrap min-h-[40px]"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4 leading-none shrink-0">bolt</mat-icon>
                <span>App Zero Dependências (.html)</span>
              </a>

              <a
                href="/api/download/zero-deps-app"
                download="odominio-zero-deps-server.zip"
                class="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#00e5ff]/60 bg-[#00e5ff]/15 px-3.5 py-2.5 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/25 transition-colors whitespace-nowrap min-h-[40px]"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4 leading-none shrink-0">dns</mat-icon>
                <span>Servidor Zero-Deps (.zip)</span>
              </a>

              <a
                href="/api/download/portable"
                download="odominio-mobile-app.html"
                class="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#0d131a] px-3.5 py-2 text-xs font-medium text-[#e0f8e9] hover:border-[#00ff66]/50 transition-colors whitespace-nowrap min-h-[38px]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none shrink-0">smartphone</mat-icon>
                <span>App Mobile Portátil (.html)</span>
              </a>

              <a
                href="/api/download/android-app"
                download="odominio-android-app.zip"
                class="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#1a2c22] bg-[#0d131a] px-3.5 py-2 text-xs font-medium text-[#e0f8e9] hover:border-[#00e5ff]/50 transition-colors whitespace-nowrap min-h-[38px]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none shrink-0">android</mat-icon>
                <span>Kit Android APK (.zip)</span>
              </a>

              <a
                href="/downloads"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#00ff66]/60 bg-[#00ff66]/15 px-3.5 py-2.5 text-xs font-bold text-[#00ff66] hover:bg-[#00ff66]/25 transition-colors whitespace-nowrap min-h-[40px]"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4 leading-none shrink-0">open_in_new</mat-icon>
                <span>Nova Janela Downloads (14 Itens)</span>
              </a>

              <a
                routerLink="/downloads"
                (click)="closeModal.emit()"
                class="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-3.5 py-2.5 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/20 transition-colors whitespace-nowrap min-h-[40px]"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4 leading-none shrink-0">folder_open</mat-icon>
                <span>Abrir Downloads Aqui</span>
              </a>

              <button
                type="button"
                (click)="openCertificate.emit()"
                class="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#ff007f]/60 bg-[#ff007f]/15 px-3.5 py-2 text-xs font-semibold text-[#ff70b8] hover:bg-[#ff007f]/25 transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none shrink-0">verified_user</mat-icon>
                <span>Certificado da Minha IA (ECDSA-P256)</span>
              </button>
            </div>

            <p class="text-[11px] leading-relaxed text-[#88b398]">
              • <strong class="text-[#e0f8e9]">App Zero Dependências (.html):</strong> 0 npm, 0 CDN — roda 100% offline com Chat, Terminal Ødominio-SH e verificador WebCrypto embutido.<br />
              • <strong class="text-[#e0f8e9]">Servidor Zero-Deps (.zip):</strong> servidor Node puro (<code class="text-[#00e5ff]">dependencies: &#123;&#125;</code>) sem <code class="text-[#00e5ff]">node_modules</code>.
            </p>
          </div>

          <!-- Primary Install & Cache Actions -->
          <div class="flex flex-wrap items-center gap-2">
            @if (pwa.canNativeInstall()) {
              <button
                type="button"
                (click)="triggerNativeInstall()"
                class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#00ff66] px-4 py-2.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer min-h-[40px]"
              >
                <mat-icon class="!text-[17px] !w-4 !h-4 leading-none">download</mat-icon>
                <span>Instalar WebAPK Android / App</span>
              </button>
            }

            <button
              type="button"
              (click)="syncFullApp()"
              [disabled]="pwa.cachingOffline()"
              class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#00e5ff]/60 bg-[#00e5ff]/15 px-4 py-2.5 text-xs font-semibold text-[#00e5ff] hover:bg-[#00e5ff]/25 disabled:opacity-50 cursor-pointer min-h-[40px]"
            >
              <mat-icon class="!text-[17px] !w-4 !h-4 leading-none">
                {{ pwa.cachingOffline() ? 'sync' : 'offline_pin' }}
              </mat-icon>
              <span>
                {{
                  pwa.cachingOffline()
                    ? 'Baixando arquivos locais...'
                    : 'Sincronizar Cache Offline 100%'
                }}
              </span>
            </button>
          </div>

          @if (pwa.isInIframe() && !pwa.canNativeInstall()) {
            <a
              [href]="pwa.standaloneUrl()"
              target="_blank"
              rel="noopener noreferrer"
              class="flex items-center justify-between gap-2 rounded-md border border-[#ffaa00]/50 bg-[#ffaa00]/10 px-3.5 py-2.5 text-[11px] text-[#ffaa00] hover:bg-[#ffaa00]/20 transition-colors"
            >
              <span>
                Para instalar como <strong class="text-[#e0f8e9]">WebAPK real do Android</strong> (não atalho), abra em aba direta fora da pré-visualização.
              </span>
              <span class="inline-flex items-center gap-1 font-bold shrink-0">
                <span>Abrir Aba</span>
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">open_in_new</mat-icon>
              </span>
            </a>
          }

          @if (statusNotice()) {
            <div
              class="rounded-md border border-[#00ff66]/40 bg-[#00ff66]/10 px-3 py-2 text-[11px] text-[#00ff66]"
            >
              {{ statusNotice() }}
            </div>
          }

          <!-- Platform Installation Instructions -->
          <div class="space-y-2 rounded-md border border-[#1a2c22] bg-[#070a0e] p-3.5">
            <div class="font-semibold text-[#e0f8e9]">
              Como instalar como aplicativo de verdade no celular:
            </div>

            @if (pwa.isIOS()) {
              <div class="space-y-1 text-[#88b398] leading-relaxed">
                <div class="font-semibold text-[#ff70b8]">iPhone / iPad (Safari):</div>
                <p>
                  1. Toque no botão <strong class="text-[#e0f8e9]">Compartilhar (↑)</strong> na barra do Safari.<br />
                  2. Role até <strong class="text-[#e0f8e9]">Adicionar à Tela de Início</strong> e toque em <strong class="text-[#e0f8e9]">Adicionar</strong>.
                </p>
              </div>
            } @else {
              <div class="space-y-1.5 text-[#88b398] leading-relaxed">
                <div>
                  <span class="font-semibold text-[#00ff66]">Android Chrome (WebAPK nativo):</span>
                  Abra a aba direta → menu <strong>⋮ → Instalar aplicativo</strong> (o Chrome empacota um app Android real na gaveta de aplicativos, sem barra de navegador).
                </div>
                <div>
                  <span class="font-semibold text-[#00e5ff]">APK Nativo (.apk):</span>
                  Baixe o <strong>Kit Android APK (.zip)</strong> acima e compile no Android Studio para gerar o arquivo <strong>.apk</strong> assinado.
                </div>
              </div>
            }
          </div>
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
      </div>
    </div>
  `,
})
export class PwaInstallModal {
  protected readonly pwa = inject(NoctPwa);
  readonly openCertificate = output<void>();
  readonly closeModal = output<void>();

  protected readonly statusNotice = signal('');

  protected async triggerNativeInstall(): Promise<void> {
    const outcome = await this.pwa.promptInstall();
    if (outcome === 'accepted') {
      this.statusNotice.set('Ødominio instalado no dispositivo com cache local 100%!');
    } else if (outcome === 'dismissed') {
      this.statusNotice.set('Instalação cancelada. Você pode tentar novamente quando quiser.');
    }
  }

  protected async syncFullApp(): Promise<void> {
    const res = await this.pwa.warmFullOfflineCache();
    this.statusNotice.set(
      `Download local concluído: ${res.cachedCount}/${res.totalCount} recursos em cache offline.`,
    );
  }
}
