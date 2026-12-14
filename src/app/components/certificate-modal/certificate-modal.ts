import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {
  NoctApi,
  type OwnershipCertificateResult,
} from '../../services/noct-api';

@Component({
  selector: 'app-certificate-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-modal-title"
    >
      <div
        class="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg border border-[#00e5ff]/60 bg-[#0d131a]"
      >
        <div
          class="flex items-center justify-between border-b border-[#1a2c22] px-5 py-3.5"
        >
          <div class="flex items-center gap-2 text-[#00e5ff]">
            <mat-icon class="!text-[20px] !w-5 !h-5">verified_user</mat-icon>
            <h2 id="cert-modal-title" class="font-display text-base font-semibold">
              Certificado de Propriedade da IA (00_48)
            </h2>
          </div>
          <button
            type="button"
            (click)="closeModal.emit()"
            aria-label="Fechar certificado"
            class="rounded p-1.5 text-[#88b398] hover:text-white cursor-pointer"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
          </button>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs text-[#e0f8e9]">
          <form
            [formGroup]="form"
            (ngSubmit)="issueNewCertificate()"
            class="grid grid-cols-1 gap-3 rounded-md border border-[#1a2c22] bg-[#070a0e] p-3.5 sm:grid-cols-2"
          >
            <div class="space-y-1">
              <label for="cert-owner" class="block text-[11px] font-semibold text-[#88b398]">
                Titular / Dono da IA
              </label>
              <input
                id="cert-owner"
                type="text"
                formControlName="ownerName"
                class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
              />
            </div>

            <div class="space-y-1">
              <label for="cert-email" class="block text-[11px] font-semibold text-[#88b398]">
                E-mail / Registro de Posse
              </label>
              <input
                id="cert-email"
                type="email"
                formControlName="ownerEmail"
                class="w-full rounded border border-[#1a2c22] bg-[#0d131a] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                [disabled]="loading()"
                class="inline-flex items-center gap-1.5 rounded bg-[#00e5ff] px-3 py-1.5 text-xs font-bold text-[#05080a] hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">workspace_premium</mat-icon>
                <span>{{ loading() ? 'Assinando...' : 'Emitir / Atualizar Certificado' }}</span>
              </button>

              @if (certificate()) {
                <button
                  type="button"
                  (click)="verifyCurrent()"
                  [disabled]="verifying()"
                  class="inline-flex items-center gap-1.5 rounded border border-[#00ff66]/60 bg-[#00ff66]/10 px-3 py-1.5 text-xs font-semibold text-[#00ff66] hover:bg-[#00ff66]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">verified</mat-icon>
                  <span>{{ verifying() ? 'Validando...' : 'Verificar Assinatura' }}</span>
                </button>
              }
            </div>
          </form>

          @if (certificate(); as cert) {
            <div class="space-y-3 rounded-md border border-[#00ff66]/45 bg-[#070a0e] p-4">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2.5">
                <div>
                  <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                    ID Oficial do Certificado
                  </div>
                  <div class="font-mono-tech text-sm font-bold text-[#00ff66]">
                    {{ cert.certificateId }}
                  </div>
                </div>
                <span
                  class="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-bold"
                  [class]="
                    verifyStatus() === 'valid'
                      ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]'
                      : verifyStatus() === 'invalid'
                        ? 'border-[#ff007f] bg-[#ff007f]/15 text-[#ff70b8]'
                        : 'border-[#00e5ff]/50 bg-[#00e5ff]/10 text-[#00e5ff]'
                  "
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">
                    {{ verifyStatus() === 'invalid' ? 'error_outline' : 'lock' }}
                  </mat-icon>
                  <span>
                    {{
                      verifyStatus() === 'valid'
                        ? 'Assinatura ECDSA Válida'
                        : verifyStatus() === 'invalid'
                          ? 'Assinatura Inválida'
                          : 'Pacto ' + cert.loyaltyPact + ' · Assinado'
                    }}
                  </span>
                </span>
              </div>

              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                <div>
                  <span class="text-[#88b398]">Titular:</span>
                  <strong class="ml-1 text-[#e0f8e9]">{{ cert.ownerName }}</strong>
                </div>
                <div>
                  <span class="text-[#88b398]">Conta:</span>
                  <strong class="ml-1 text-[#e0f8e9]">{{ cert.ownerEmail }}</strong>
                </div>
                <div>
                  <span class="text-[#88b398]">Protocolo:</span>
                  <strong class="ml-1 text-[#00e5ff]">{{ cert.protocol }}</strong>
                </div>
                <div>
                  <span class="text-[#88b398]">Algoritmo:</span>
                  <strong class="ml-1 text-[#ff70b8]">{{ cert.algorithm }}</strong>
                </div>
              </div>

              <div class="space-y-1">
                <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                  Fingerprint SHA-256
                </div>
                <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-2 font-mono-tech text-[11px] text-[#00ff66] break-all">
                  {{ cert.sha256Fingerprint }}
                </div>
              </div>

              <div class="space-y-1">
                <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
                  Assinatura Criptográfica
                </div>
                <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-2 font-mono-tech text-[10px] text-[#ff70b8] break-all">
                  {{ cert.signatureBase64 }}
                </div>
              </div>

              <div class="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                <a
                  [href]="downloadHtmlUrl()"
                  download="certificado-propriedade-noct-v12.html"
                  class="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#00ff66] px-3 py-2 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] whitespace-nowrap"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">picture_as_pdf</mat-icon>
                  <span>Baixar Certificado (.html)</span>
                </a>

                <a
                  [href]="downloadJsonUrl()"
                  download="certificado-propriedade-noct-v12.json"
                  class="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#ff007f]/60 bg-[#ff007f]/15 px-3 py-2 text-xs font-semibold text-[#ff70b8] hover:bg-[#ff007f]/25 whitespace-nowrap"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 leading-none">code</mat-icon>
                  <span>Baixar Prova (.json)</span>
                </a>
              </div>
            </div>
          }

          @if (errorMsg()) {
            <div class="rounded border border-[#ff007f]/60 bg-[#ff007f]/10 p-3 text-[#ff70b8]">
              {{ errorMsg() }}
            </div>
          }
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
export class CertificateModal implements OnInit {
  private readonly api = inject(NoctApi);

  readonly defaultOwnerName = input<string>('Faixa');
  readonly closeModal = output<void>();

  protected readonly certificate = signal<OwnershipCertificateResult | null>(null);
  protected readonly loading = signal(false);
  protected readonly verifying = signal(false);
  protected readonly verifyStatus = signal<'pending' | 'valid' | 'invalid'>('pending');
  protected readonly errorMsg = signal('');

  protected readonly form = new FormGroup({
    ownerName: new FormControl<string>('Faixa', {nonNullable: true}),
    ownerEmail: new FormControl<string>('sasamariaoliveira4@gmail.com', {
      nonNullable: true,
    }),
  });

  protected readonly downloadHtmlUrl = computed(() => {
    const val = this.form.getRawValue();
    return `/api/download/certificate-html?ownerName=${encodeURIComponent(val.ownerName.trim() || 'Faixa')}&ownerEmail=${encodeURIComponent(val.ownerEmail.trim() || 'sasamariaoliveira4@gmail.com')}`;
  });

  protected readonly downloadJsonUrl = computed(() => {
    const val = this.form.getRawValue();
    return `/api/download/certificate-json?ownerName=${encodeURIComponent(val.ownerName.trim() || 'Faixa')}&ownerEmail=${encodeURIComponent(val.ownerEmail.trim() || 'sasamariaoliveira4@gmail.com')}`;
  });

  ngOnInit(): void {
    this.form.controls.ownerName.setValue(this.defaultOwnerName() || 'Faixa');
    void this.issueNewCertificate();
  }

  protected async issueNewCertificate(): Promise<void> {
    this.loading.set(true);
    this.errorMsg.set('');
    this.verifyStatus.set('pending');
    try {
      const val = this.form.getRawValue();
      const cert = await this.api.issueCertificate({
        ownerName: val.ownerName.trim() || 'Faixa',
        ownerEmail: val.ownerEmail.trim() || 'sasamariaoliveira4@gmail.com',
      });
      this.certificate.set(cert);
      const check = await this.api.verifyCertificate(cert);
      this.verifyStatus.set(check.valid ? 'valid' : 'invalid');
    } catch (err) {
      this.errorMsg.set(
        err instanceof Error ? err.message : 'Erro ao emitir certificado.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected async verifyCurrent(): Promise<void> {
    const cert = this.certificate();
    if (!cert) return;
    this.verifying.set(true);
    try {
      const check = await this.api.verifyCertificate(cert);
      this.verifyStatus.set(check.valid ? 'valid' : 'invalid');
    } finally {
      this.verifying.set(false);
    }
  }
}
