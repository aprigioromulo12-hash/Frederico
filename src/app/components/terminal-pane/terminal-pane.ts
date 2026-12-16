import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {
  AiControlConfig,
  MemoryEntry,
  MeshConnectedPeer,
  MeshConversationEntry,
  MeshCrossEventType,
  MeshCrossMessage,
  MeshCycleStatus,
  MeshLoopState,
  MeshNodeConfig,
  MeshProgressLedger,
  MeshTranscriptTurn,
  NoctConfig,
  OfflineContextBaseId,
  OfflineContextRecord,
  OfflineContextState,
  ThinkingDepth,
} from '../../models/noct.types';
import {NoctApi, type ServerHealth} from '../../services/noct-api';
import {NoctPwa} from '../../services/noct-pwa';
import {NoctStorage} from '../../services/noct-storage';
import {
  ACODE_ACTIVATION_CODE,
  DEFAULT_AI_CONTROL,
  LOCAL_ACTIVATION_PROMPT,
  LOCKED_IDENTITY_ANCHOR,
  LOCKED_STYLE_FILTER,
  MESH_CODE_ACTIVATION,
  MESH_LINK_PROMPT,
  normalizeAiControl,
} from '../../utils/noct-logic';

export interface TerminalEntry {
  id: string;
  kind: 'cmd' | 'ok' | 'info' | 'warn' | 'err';
  text: string;
  meta?: string;
}

export type TerminalSubTab = 'shell' | 'mesh' | 'control';

@Component({
  selector: 'app-terminal-pane',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <section
      class="flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden rounded border border-[#00ff66]/45 bg-[#070a0e] font-mono-tech"
      aria-label="Janela de Terminal Funcional NOCT-SH 00_48"
    >
      <!-- Utilitarian Header Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] bg-[#0d131a] px-3 py-2"
      >
        <div class="flex items-center gap-2 text-xs min-w-0">
          <mat-icon class="!text-[16px] !w-4 !h-4 text-[#00ff66] shrink-0">terminal</mat-icon>
          <span class="font-bold text-[#00ff66] truncate">NOCT-SH // 00_48</span>
          <span class="text-[11px] text-[#7da58d] whitespace-nowrap">
            · {{ pwa.isOnline() ? 'CONECTADO' : 'OFFLINE LOCAL' }}
          </span>
        </div>

        <!-- 3 Functional Sub-Tabs + Chaves + Certificado -->
        <div class="flex w-full sm:w-auto min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            (click)="activeSubTab.set('shell')"
            [attr.aria-pressed]="activeSubTab() === 'shell'"
            class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
            [class]="
              activeSubTab() === 'shell'
                ? 'border-[#00ff66] bg-[#00ff66] text-[#05080a]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#e0f8e9]'
            "
          >
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">terminal</mat-icon>
            <span>Terminal</span>
          </button>

          <button
            type="button"
            (click)="switchToMeshTab()"
            [attr.aria-pressed]="activeSubTab() === 'mesh'"
            class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
            [class]="
              activeSubTab() === 'mesh'
                ? 'border-[#00e5ff] bg-[#00e5ff] text-[#05080a]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#00e5ff]'
            "
          >
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">hub</mat-icon>
            <span>Malha 3-IAs</span>
          </button>

          <button
            type="button"
            (click)="activeSubTab.set('control')"
            [attr.aria-pressed]="activeSubTab() === 'control'"
            class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
            [class]="
              activeSubTab() === 'control'
                ? 'border-[#ffaa00] bg-[#ffaa00] text-[#05080a]'
                : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398] hover:text-[#ffaa00]'
            "
          >
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">tune</mat-icon>
            <span>Controle IA</span>
          </button>

          <button
            type="button"
            (click)="openKeysMaintenance.emit()"
            class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-2 py-1 text-[11px] text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">vpn_key</mat-icon>
            <span>Chaves</span>
          </button>

          <button
            type="button"
            (click)="openCertificate.emit()"
            class="inline-flex items-center gap-1 rounded border border-[#ff007f]/50 bg-[#ff007f]/10 px-2 py-1 text-[11px] text-[#ff70b8] hover:bg-[#ff007f]/20 cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">verified</mat-icon>
            <span>Certificado</span>
          </button>
        </div>
      </div>

      <!-- TAB 1: TERMINAL SHELL -->
      @if (activeSubTab() === 'shell') {
        <div
          class="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#1a2c22] bg-[#090e13] px-3 py-1.5"
        >
          @for (q of quickCommands; track q) {
            <button
              type="button"
              (click)="executeCommand(q)"
              class="rounded border border-[#1a2c22] bg-[#070a0e] px-2 py-0.5 text-[11px] text-[#00e5ff] hover:border-[#00e5ff]/60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {{ q }}
            </button>
          }
        </div>

        <div
          #scrollBox
          class="flex-1 min-h-0 min-w-0 w-full overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-3 space-y-2 text-[11px] sm:text-xs leading-relaxed"
        >
          @for (entry of entries(); track entry.id) {
            <div class="min-w-0 whitespace-pre-wrap break-all sm:break-words">
              @if (entry.kind === 'cmd') {
                <div class="font-bold text-[#00e5ff]">{{ entry.text }}</div>
              } @else if (entry.kind === 'ok') {
                <div class="text-[#00ff66]">{{ entry.text }}</div>
              } @else if (entry.kind === 'warn') {
                <div class="text-[#ffaa00]">{{ entry.text }}</div>
              } @else if (entry.kind === 'err') {
                <div class="text-[#ff70b8]">{{ entry.text }}</div>
              } @else {
                <div class="text-[#e0f8e9]">{{ entry.text }}</div>
              }
              @if (entry.meta) {
                <div class="mt-0.5 text-[10px] text-[#7da58d]">{{ entry.meta }}</div>
              }
            </div>
          }

          @if (running()) {
            <div class="inline-flex items-center gap-1.5 text-[#00ff66]">
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5">hourglass_top</mat-icon>
              <span>Executando no núcleo NOCT...</span>
            </div>
          }
        </div>

        <form
          [formGroup]="form"
          (ngSubmit)="onSubmit()"
          class="flex w-full min-w-0 items-center gap-1.5 sm:gap-2 border-t border-[#1a2c22] bg-[#0d131a] px-2.5 sm:px-3.5 py-2.5"
        >
          <label
            for="noct-terminal-input"
            class="text-[11px] sm:text-xs font-bold text-[#00ff66] shrink-0 max-w-[145px] sm:max-w-none truncate"
          >
            {{ promptPrefix() }}
          </label>
          <input
            id="noct-terminal-input"
            type="text"
            formControlName="cmd"
            autocomplete="off"
            spellcheck="false"
            (keydown)="onKeyDown($event)"
            placeholder="help, status, keys, ctrl, mesh ping, mesh align ..."
            class="min-w-0 w-0 flex-1 bg-transparent text-xs text-[#e0f8e9] placeholder-[#7da58d]/70 focus:outline-none"
          />
          <button
            type="submit"
            [disabled]="running()"
            aria-label="Executar comando no terminal"
            class="inline-flex items-center gap-1 rounded bg-[#00ff66] px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">keyboard_return</mat-icon>
            <span class="hidden sm:inline">Executar</span>
          </button>
        </form>
      }

      <!-- TAB 2: MALHA 3-IAs (LOCAL + IP + OUTRO SERVER + PROGRESSO EM PÉ) -->
      @if (activeSubTab() === 'mesh') {
        <div class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4 text-xs">
          @if (meshBanner()) {
            <div
              class="rounded border px-3 py-2 text-[11px]"
              [class]="
                meshBannerErr()
                  ? 'border-[#ff007f]/60 bg-[#ff007f]/10 text-[#ff70b8]'
                  : 'border-[#00ff66]/55 bg-[#00ff66]/10 text-[#00ff66]'
              "
            >
              {{ meshBanner() }}
            </div>
          }

          <!-- Action Bar -->
          <div class="flex flex-wrap items-center justify-between gap-2 rounded border border-[#1a2c22] bg-[#0d131a] p-2.5">
            <div class="text-[11px] text-[#88b398]">
              Malha de 3 IAs conectadas para alinhamento mútuo e continuidade do projeto.
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                (click)="pingMesh()"
                [disabled]="meshBusy()"
                class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/60 bg-[#00e5ff]/10 px-2.5 py-1 text-[11px] font-bold text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer disabled:opacity-50"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">
                  wifi_tethering
                </mat-icon>
                <span>Testar Conexão</span>
              </button>

              <button
                type="button"
                (click)="openKeysMaintenance.emit()"
                class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1 text-[11px] text-[#e0f8e9] hover:border-[#00ff66]/60 cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">vpn_key</mat-icon>
                <span>Editar Nós / Chaves</span>
              </button>

              <a
                href="/api/mesh/peer-script?kind=local"
                class="inline-flex items-center gap-1 rounded border border-[#00ff66]/50 bg-[#00ff66]/10 px-2.5 py-1 text-[11px] text-[#00ff66] hover:bg-[#00ff66]/20"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">download</mat-icon>
                <span>Peer Local .mjs</span>
              </a>

              <a
                href="/api/mesh/peer-script?kind=ip"
                class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/50 bg-[#00e5ff]/10 px-2.5 py-1 text-[11px] text-[#00e5ff] hover:bg-[#00e5ff]/20"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">download</mat-icon>
                <span>Peer IP .mjs</span>
              </a>
            </div>
          </div>

          <!-- 3 Nodes Grid -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            @for (node of meshNodes(); track node.id) {
              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-[#e0f8e9] truncate">{{ node.label }}</span>
                  <span
                    class="rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0"
                    [class]="nodeBadgeClass(node.status)"
                  >
                    {{ node.status || 'standby' }}
                  </span>
                </div>
                <div class="text-[10px] text-[#7da58d]">{{ node.role }}</div>
                <div class="text-[11px] text-[#00e5ff] break-all">
                  {{ node.endpointUrl || '(interno neste server)' }}
                </div>
                <div class="flex items-center justify-between text-[10px] text-[#88b398] pt-1 border-t border-[#1a2c22]">
                  <span>Modelo: {{ node.model }}</span>
                  <span class="tabular-nums">{{ node.lastLatencyMs ? node.lastLatencyMs + 'ms' : '--' }}</span>
                </div>
                @if (node.lastError) {
                  <div class="text-[10px] text-[#ff70b8]">{{ node.lastError }}</div>
                }
              </div>
            }
          </div>

          <!-- Painel das 5 Ferramentas & Contador Auto-Stop (Máx 10 Trocas) -->
          <div class="rounded border border-[#00ff66]/55 bg-[#0d131a] p-3 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="flex flex-wrap items-center gap-2">
                <mat-icon class="!text-[16px] !w-4 !h-4 text-[#00ff66]">repeat</mat-icon>
                <span class="font-bold text-[#00ff66]">
                  CONTADOR DE RODADAS & REGRA AUTO-STOP (MÁX {{ loopState().maxExchanges }} TROCAS)
                </span>
              </div>
              <span
                class="rounded border px-2 py-0.5 text-[10px] font-bold uppercase"
                [class]="loopStatusBadgeClass(loopState().status)"
              >
                {{ loopStatusLabel(loopState().status) }}
              </span>
            </div>

            <!-- Counter + Progress Bar -->
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span class="font-bold text-[#e0f8e9] tabular-nums">
                  Trocas: <span class="text-[#00ff66]">{{ loopState().exchangeCount }}</span> / {{ loopState().maxExchanges }}
                  · Rodadas completas: <span class="text-[#00e5ff]">{{ loopState().roundCount }}</span>
                </span>
                <span class="text-[10px] text-[#88b398]">
                  Rota: {{ loopState().currentSpeaker || 'Coordenador → IA 1 → IA 2 → IA 3 → Coordenador' }}
                </span>
              </div>
              <div class="h-2.5 w-full overflow-hidden rounded border border-[#1a2c22] bg-[#070a0e]">
                <div
                  class="h-full bg-[#00ff66]"
                  [style.width.%]="loopProgressPercent()"
                ></div>
              </div>
              @if (loopState().stopReason) {
                <div class="text-[10px] text-[#ffaa00]">
                  {{ loopState().stopReason }}
                </div>
              }
            </div>

            <!-- 5 Tools Live Status Grid -->
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px]">
              <div class="rounded border border-[#00ff66]/40 bg-[#070a0e] p-1.5">
                <div class="font-bold text-[#00ff66]">1. Roteamento</div>
                <div class="text-[#88b398]">Coord→1→2→3</div>
              </div>
              <div class="rounded border border-[#00e5ff]/40 bg-[#070a0e] p-1.5">
                <div class="font-bold text-[#00e5ff]">2. Histórico</div>
                <div class="text-[#88b398] tabular-nums">{{ conversationHistory().length }} msg(s)</div>
              </div>
              <div class="rounded border border-[#ffaa00]/40 bg-[#070a0e] p-1.5">
                <div class="font-bold text-[#ffaa00]">3. Auto-Stop</div>
                <div class="text-[#88b398] tabular-nums">{{ loopState().exchangeCount }}/{{ loopState().maxExchanges }} limite</div>
              </div>
              <div class="rounded border border-[#00ff66]/40 bg-[#070a0e] p-1.5">
                <div class="font-bold text-[#00ff66]">4. Validação</div>
                <div class="text-[#88b398] tabular-nums">{{ onlineMeshCount() }}/3 online</div>
              </div>
              <div class="rounded border border-[#00e5ff]/40 bg-[#070a0e] p-1.5 col-span-2 sm:col-span-1">
                <div class="font-bold text-[#00e5ff]">5. Limpar Buffer</div>
                <div class="text-[#88b398] tabular-nums">{{ crossBuffer().length }} na fila</div>
              </div>
            </div>

            <!-- Cycle Controls -->
            <form [formGroup]="cycleForm" (ngSubmit)="runRoutedMeshCycle()" class="space-y-2.5">
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div class="sm:col-span-3">
                  <label for="cycle-obj" class="block text-[10px] text-[#88b398] mb-1">
                    Objetivo do Ciclo (Coordenador → IA 1 → IA 2 → IA 3 → Coordenador)
                  </label>
                  <input
                    id="cycle-obj"
                    type="text"
                    formControlName="objective"
                    placeholder="Ex: Alinhar estado do projeto e definir próximo passo..."
                    class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="cycle-max" class="block text-[10px] text-[#88b398] mb-1">
                    Parar após (1–10 trocas)
                  </label>
                  <input
                    id="cycle-max"
                    type="number"
                    min="1"
                    max="10"
                    formControlName="maxExchanges"
                    class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#00ff66] font-bold focus:border-[#00ff66] focus:outline-none"
                  />
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="inline-flex items-center gap-2 text-[11px] text-[#e0f8e9] cursor-pointer">
                  <input
                    type="checkbox"
                    formControlName="requireOnlineCheck"
                    class="h-3.5 w-3.5 accent-[#00ff66]"
                  />
                  <span>Validar se cada IA está online antes de enviar (desmarcar usa Ponte Standby)</span>
                </label>

                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    type="submit"
                    [disabled]="cycleBusy()"
                    class="inline-flex items-center gap-1 rounded bg-[#00ff66] px-3 py-1.5 text-[11px] font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer disabled:opacity-50"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">
                      {{ cycleBusy() ? 'hourglass_top' : 'play_arrow' }}
                    </mat-icon>
                    <span>{{ cycleBusy() ? 'Conversando...' : 'Iniciar Ciclo (Auto-Stop 10)' }}</span>
                  </button>

                  <button
                    type="button"
                    (click)="stopCycleNow()"
                    class="inline-flex items-center gap-1 rounded border border-[#ff007f]/60 bg-[#ff007f]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#ff70b8] hover:bg-[#ff007f]/25 cursor-pointer"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">stop_circle</mat-icon>
                    <span>Parar</span>
                  </button>

                  <button
                    type="button"
                    (click)="resetCycleCounterNow()"
                    class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-[11px] text-[#e0f8e9] hover:border-[#00e5ff]/60 cursor-pointer"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">restart_alt</mat-icon>
                    <span>Zerar (0/10)</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          <!-- Shared Conversation History (Tool 2) -->
          <div class="rounded border border-[#00e5ff]/45 bg-[#0d131a] p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="font-bold text-[#00e5ff]">
                HISTÓRICO DA CONVERSA ENTRE AS 3 IAs ({{ conversationHistory().length }})
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  (click)="clearHistoryNow()"
                  class="inline-flex items-center gap-1 rounded border border-[#ff007f]/40 bg-[#ff007f]/10 px-2 py-0.5 text-[10px] text-[#ff70b8] hover:bg-[#ff007f]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[12px] !w-3 !h-3 leading-none">delete</mat-icon>
                  <span>Limpar Histórico</span>
                </button>
                <button
                  type="button"
                  (click)="purgeAllMeshBuffers()"
                  class="inline-flex items-center gap-1 rounded border border-[#ffaa00]/45 bg-[#ffaa00]/10 px-2 py-0.5 text-[10px] text-[#ffaa00] hover:bg-[#ffaa00]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[12px] !w-3 !h-3 leading-none">cleaning_services</mat-icon>
                  <span>Limpar Buffer + Histórico</span>
                </button>
              </div>
            </div>

            @if (conversationHistory().length > 0) {
              <div class="max-h-64 overflow-y-auto space-y-2 pr-1">
                @for (item of conversationHistory(); track item.id) {
                  <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2.5 space-y-1">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span class="font-bold text-[#00ff66]">
                        Troca #{{ item.exchangeNumber }}/{{ loopState().maxExchanges }} · {{ item.senderLabel }} → {{ item.targetLabel }}
                      </span>
                      <span class="text-[#7da58d] tabular-nums">
                        [{{ item.status.toUpperCase() }}] · {{ item.model }} · {{ item.latencyMs }}ms · {{ item.timestamp }}
                      </span>
                    </div>
                    <div class="text-xs text-[#e0f8e9] whitespace-pre-wrap">{{ item.message }}</div>
                  </div>
                }
              </div>
            } @else {
              <div class="rounded border border-dashed border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-[11px] text-[#7da58d]">
                Histórico vazio. Clique em "Iniciar Ciclo (Auto-Stop 10)" para as 3 IAs conversarem em sequência.
              </div>
            }
          </div>

          <!-- Align 3 IAs Quick Single-Pass Form -->
          <form
            [formGroup]="alignForm"
            (ngSubmit)="runMeshAlign()"
            class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-2.5"
          >
            <div class="font-bold text-[#00e5ff]">
              RODADA ÚNICA RÁPIDA DE ALINHAMENTO (1 PASSO POR NÓ)
            </div>
            <div class="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                formControlName="objective"
                placeholder="Objetivo para as 3 IAs discutirem e alinharem..."
                class="flex-1 rounded border border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
              />
              <button
                type="submit"
                [disabled]="aligning()"
                class="inline-flex items-center justify-center gap-1.5 rounded bg-[#00e5ff] px-4 py-2 text-xs font-bold text-[#05080a] hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">
                  {{ aligning() ? 'hourglass_top' : 'bolt' }}
                </mat-icon>
                <span>{{ aligning() ? 'Alinhando 3 IAs...' : 'Alinhar 3 IAs (1 Passo)' }}</span>
              </button>
            </div>
          </form>

          <!-- Live Transcript -->
          @if (meshTurns().length > 0) {
            <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-2">
              <div class="font-bold text-[#00ff66]">
                TRANSCRIÇÃO DA RODADA ({{ meshTurns().length }} NÓS)
              </div>
              <div class="space-y-2">
                @for (t of meshTurns(); track t.nodeId + '_' + $index) {
                  <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2.5 space-y-1">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span class="font-bold text-[#00e5ff]">
                        {{ t.nodeLabel }} · [{{ t.model }}]
                      </span>
                      <span class="text-[#7da58d] tabular-nums">
                        {{ t.status.toUpperCase() }} · {{ t.latencyMs }}ms · {{ t.timestamp }}
                      </span>
                    </div>
                    <div class="text-xs text-[#e0f8e9] whitespace-pre-wrap">{{ t.message }}</div>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Persistent Cross-Message WebSocket Buffer -->
          <div class="rounded border border-[#00ff66]/45 bg-[#0d131a] p-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="flex flex-wrap items-center gap-2">
                <mat-icon class="!text-[15px] !w-4 !h-4 text-[#00ff66]">podcasts</mat-icon>
                <span class="font-bold text-[#00ff66]">
                  ESCUTA WEBSOCKET (/api/mesh/ws) · BUFFER CRUZADO ({{ crossBuffer().length }})
                </span>
                <span
                  class="rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase"
                  [class]="
                    wsStatus() === 'connected'
                      ? 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]'
                      : wsStatus() === 'connecting'
                        ? 'border-[#ffaa00]/60 bg-[#ffaa00]/15 text-[#ffaa00]'
                        : 'border-[#ff007f]/60 bg-[#ff007f]/15 text-[#ff70b8]'
                  "
                >
                  {{ wsStatus() === 'connected' ? 'WS ONLINE' : wsStatus() === 'connecting' ? 'CONECTANDO' : 'WS DESCONECTADO' }}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] text-[#7da58d]">
                  Peers WS ativos: <strong class="text-[#00e5ff]">{{ connectedPeers().length }}</strong>
                  @if (wsQueueCount() > 0) {
                    · Fila offline: {{ wsQueueCount() }}
                  }
                </span>
                <button
                  type="button"
                  (click)="reconnectMeshWs()"
                  class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2 py-0.5 text-[10px] text-[#00e5ff] hover:border-[#00e5ff]/60 cursor-pointer"
                >
                  <mat-icon class="!text-[12px] !w-3 !h-3 leading-none">refresh</mat-icon>
                  <span>Reconectar WS</span>
                </button>
                <button
                  type="button"
                  (click)="clearWsBuffer()"
                  class="inline-flex items-center gap-1 rounded border border-[#ff007f]/40 bg-[#ff007f]/10 px-2 py-0.5 text-[10px] text-[#ff70b8] hover:bg-[#ff007f]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[12px] !w-3 !h-3 leading-none">delete_sweep</mat-icon>
                  <span>Limpar Buffer</span>
                </button>
              </div>
            </div>

            @if (connectedPeers().length > 0) {
              <div class="flex flex-wrap gap-1.5">
                @for (peer of connectedPeers(); track peer.peerId) {
                  <span class="rounded border border-[#1a2c22] bg-[#070a0e] px-2 py-0.5 text-[10px] text-[#88b398]">
                    {{ peer.nodeLabel }} ({{ peer.kind }})
                  </span>
                }
              </div>
            }

            <form [formGroup]="wsMsgForm" (ngSubmit)="sendWsCrossMessage()" class="flex flex-col sm:flex-row gap-2">
              <select
                formControlName="eventType"
                aria-label="Tipo de evento WebSocket"
                class="rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-[11px] text-[#00e5ff] focus:border-[#00ff66] focus:outline-none"
              >
                <option value="task:align">task:align</option>
                <option value="peer:message">peer:message</option>
                <option value="checkpoint:sync">checkpoint:sync</option>
              </select>
              <input
                type="text"
                formControlName="message"
                placeholder="Enviar tarefa ou mensagem cruzada para todas as IAs conectadas..."
                class="flex-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
              />
              <button
                type="submit"
                class="inline-flex items-center justify-center gap-1 rounded bg-[#00ff66] px-3 py-1.5 text-[11px] font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer shrink-0"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">send</mat-icon>
                <span>Enviar p/ Buffer WS</span>
              </button>
            </form>

            @if (crossBuffer().length > 0) {
              <div class="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                @for (item of crossBuffer().slice(-15); track item.id) {
                  <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2 space-y-0.5">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span class="font-bold text-[#00e5ff]">
                        #{{ item.seq }} · {{ item.nodeLabel }} [{{ item.eventType }}]
                      </span>
                      <span class="text-[#7da58d] tabular-nums">{{ item.timestamp }}</span>
                    </div>
                    @if (item.objective) {
                      <div class="text-[10px] text-[#ffaa00]">Obj: {{ item.objective }}</div>
                    }
                    <div class="text-[11px] text-[#e0f8e9] whitespace-pre-wrap">{{ item.message }}</div>
                  </div>
                }
              </div>
            } @else {
              <div class="rounded border border-dashed border-[#1a2c22] bg-[#070a0e] px-3 py-2 text-[11px] text-[#7da58d]">
                Buffer cruzado vazio. Envie uma tarefa acima ou dispare "Alinhar 3 IAs Agora".
              </div>
            }
          </div>

          <!-- Persistent Progress Ledger ("Manter o Progresso em Pé") -->
          <form
            [formGroup]="ledgerForm"
            (ngSubmit)="saveLedger()"
            class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-2.5"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="font-bold text-[#00ff66]">
                PROGRESSO EM PÉ (CHECKPOINT COMPARTILHADO)
              </div>
              @if (meshLedger(); as l) {
                <span class="text-[10px] text-[#7da58d] tabular-nums">
                  v{{ l.version }} · {{ l.status.toUpperCase() }} · SHA {{ l.checksum }}
                </span>
              }
            </div>

            <div class="space-y-1">
              <label for="ledger-obj" class="block text-[10px] text-[#88b398]">Objetivo Ativo</label>
              <input
                id="ledger-obj"
                type="text"
                formControlName="activeObjective"
                class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
              />
            </div>

            <div class="space-y-1">
              <label for="ledger-next" class="block text-[10px] text-[#88b398]">Próximo Passo</label>
              <input
                id="ledger-next"
                type="text"
                formControlName="nextStep"
                class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
              />
            </div>

            <div class="space-y-1">
              <label for="ledger-tasks" class="block text-[10px] text-[#88b398]">
                Tarefas em Aberto (1 por linha)
              </label>
              <textarea
                id="ledger-tasks"
                rows="3"
                formControlName="openTasksText"
                class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
              ></textarea>
            </div>

            @if (meshLedger()?.decisions?.length) {
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2 space-y-1">
                <div class="text-[10px] font-bold text-[#88b398]">Últimas Decisões Registradas:</div>
                @for (d of meshLedger()!.decisions.slice(-5); track d) {
                  <div class="text-[11px] text-[#e0f8e9]">· {{ d }}</div>
                }
              </div>
            }

            <div class="flex justify-end">
              <button
                type="submit"
                [disabled]="savingLedger()"
                class="inline-flex items-center gap-1.5 rounded bg-[#00ff66] px-3 py-1.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer disabled:opacity-50"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">save</mat-icon>
                <span>{{ savingLedger() ? 'Gravando...' : 'Salvar Checkpoint em Pé' }}</span>
              </button>
            </div>
          </form>

          <!-- Prompt de Ligação + Código de Ativação + Código Acode (Android) -->
          <div class="rounded border border-[#00e5ff]/45 bg-[#0d131a] p-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="font-bold text-[#00e5ff]">
                PROMPT DE LIGAÇÃO & CÓDIGO DE ATIVAÇÃO (JS + ACODE ANDROID)
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  (click)="activeSnippetTab.set('link')"
                  class="rounded border px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                  [class]="activeSnippetTab() === 'link' ? 'border-[#00ff66] bg-[#00ff66] text-[#05080a]' : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398]'"
                >
                  Prompt Ligação
                </button>
                <button
                  type="button"
                  (click)="activeSnippetTab.set('code')"
                  class="rounded border px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                  [class]="activeSnippetTab() === 'code' ? 'border-[#00e5ff] bg-[#00e5ff] text-[#05080a]' : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398]'"
                >
                  Código JS
                </button>
                <button
                  type="button"
                  (click)="activeSnippetTab.set('acode')"
                  class="rounded border px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                  [class]="activeSnippetTab() === 'acode' ? 'border-[#ffaa00] bg-[#ffaa00] text-[#05080a]' : 'border-[#1a2c22] bg-[#070a0e] text-[#88b398]'"
                >
                  Código Acode
                </button>
                <button
                  type="button"
                  (click)="copyActiveMeshSnippet()"
                  class="inline-flex items-center gap-1 rounded border border-[#00ff66]/55 bg-[#00ff66]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#00ff66] hover:bg-[#00ff66]/20 cursor-pointer"
                >
                  <mat-icon class="!text-[12px] !w-3 !h-3 leading-none">
                    {{ meshSnippetCopied() ? 'check' : 'content_copy' }}
                  </mat-icon>
                  <span>{{ meshSnippetCopied() ? 'Copiado!' : 'Copiar Selecionado' }}</span>
                </button>
              </div>
            </div>
            <pre class="max-h-56 overflow-y-auto rounded border border-[#1a2c22] bg-[#070a0e] p-2.5 text-[11px] leading-relaxed text-[#e0f8e9] whitespace-pre-wrap select-all">{{ activeMeshSnippetText() }}</pre>
          </div>
        </div>
      }

      <!-- TAB 3: CONTROLE TOTAL IA + BASES OFFLINE + MIGRAÇÃO LOCAL -->
      @if (activeSubTab() === 'control') {
        <div class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3.5 text-xs">
          <!-- Locked Checkpoint 00_48 Banner -->
          <div class="rounded border border-[#00ff66]/45 bg-[#0d131a] p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-[#00ff66]">
                CHECKPOINT KERNEL 00_48 TRAVADO (SEM DERIVAÇÃO)
              </div>
              <button
                type="button"
                (click)="openKeysMaintenance.emit()"
                class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/55 bg-[#00e5ff]/10 px-2.5 py-1 text-[11px] text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">vpn_key</mat-icon>
                <span>Manutenção de Chaves</span>
              </button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2">
                <div class="text-[10px] text-[#7da58d]">Ajuste de Persona Fixo</div>
                <div class="font-bold text-[#e0f8e9]">{{ lockedIdentityAnchor }}</div>
              </div>
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2">
                <div class="text-[10px] text-[#7da58d]">Filtro de Estilo Global</div>
                <div class="font-bold text-[#00e5ff]">{{ lockedStyleFilter }}</div>
              </div>
              <div class="rounded border border-[#1a2c22] bg-[#070a0e] p-2">
                <div class="text-[10px] text-[#7da58d]">Sincronização Zero Latência</div>
                <div class="font-bold text-[#ffaa00]">
                  Thomas ({{ thomasCount() }}) · Real ({{ realCount() }})
                </div>
              </div>
            </div>
          </div>

          <form
            [formGroup]="controlForm"
            (ngSubmit)="saveControl()"
            class="space-y-3.5"
          >
            @if (controlSavedMsg()) {
              <div class="rounded border border-[#00ff66]/55 bg-[#00ff66]/10 px-3 py-2 text-[11px] text-[#00ff66]">
                {{ controlSavedMsg() }}
              </div>
            }

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
                <div class="flex items-center justify-between">
                  <label for="ctrl-temp" class="font-bold text-[#88b398]">Temperatura (0.0 – 1.5)</label>
                  <span class="text-[#00ff66] tabular-nums">{{ controlForm.controls.temperature.value }}</span>
                </div>
                <input
                  id="ctrl-temp"
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  formControlName="temperature"
                  class="w-full accent-[#00ff66]"
                />
                <div class="text-[10px] text-[#7da58d]">Menor = mais exato e determinístico.</div>
              </div>

              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
                <label for="ctrl-tokens" class="block font-bold text-[#88b398]">
                  Max Output Tokens (256 – 8192)
                </label>
                <input
                  id="ctrl-tokens"
                  type="number"
                  min="256"
                  max="8192"
                  step="128"
                  formControlName="maxOutputTokens"
                  class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                />
              </div>

              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
                <label for="ctrl-lines" class="block font-bold text-[#88b398]">
                  Limite de Linhas por Resposta (0 = livre, até 30)
                </label>
                <input
                  id="ctrl-lines"
                  type="number"
                  min="0"
                  max="30"
                  step="1"
                  formControlName="responseMaxLines"
                  class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                />
              </div>

              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
                <label for="ctrl-depth" class="block font-bold text-[#88b398]">
                  Profundidade de Raciocínio
                </label>
                <select
                  id="ctrl-depth"
                  formControlName="thinkingDepth"
                  class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                >
                  <option value="auto">Automático (padrão por comando)</option>
                  <option value="low">Rápido (Baixo)</option>
                  <option value="medium">Equilibrado (Médio)</option>
                  <option value="high">Profundo (Alto)</option>
                </select>
              </div>

              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
                <label for="ctrl-ctx" class="block font-bold text-[#88b398]">
                  Janela de Memória Viva (5 – 100 registros)
                </label>
                <input
                  id="ctrl-ctx"
                  type="number"
                  min="5"
                  max="100"
                  step="5"
                  formControlName="contextWindow"
                  class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
                />
              </div>

              <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-2">
                <label class="flex items-start gap-2 cursor-pointer text-[#e0f8e9]">
                  <input
                    type="checkbox"
                    formControlName="strictTruthMode"
                    class="mt-0.5 h-4 w-4 accent-[#00ff66]"
                  />
                  <span>
                    <strong class="block text-[#00ff66]">Verdade Estrita + Auto-Checagem</strong>
                    <span class="text-[10px] text-[#7da58d]">
                      Valida fatos antes de cada saída sem verificação externa.
                    </span>
                  </span>
                </label>
                <label class="flex items-start gap-2 cursor-pointer text-[#e0f8e9]">
                  <input
                    type="checkbox"
                    formControlName="offlineBasesEnabled"
                    class="mt-0.5 h-4 w-4 accent-[#00e5ff]"
                  />
                  <span>
                    <strong class="block text-[#00e5ff]">Bases Offline Thomas & Real</strong>
                    <span class="text-[10px] text-[#7da58d]">
                      Injeta contexto offline em latência zero nas chamadas.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div class="rounded border border-[#1a2c22] bg-[#0d131a] p-3 space-y-1.5">
              <label for="ctrl-addon" class="block font-bold text-[#88b398]">
                Diretriz Extra de Sistema (Anexada em todas as chamadas)
              </label>
              <textarea
                id="ctrl-addon"
                rows="2"
                formControlName="customSystemAddon"
                placeholder="Ex: Responda direto em bullet points técnicos sem introdução..."
                class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00ff66] focus:outline-none"
              ></textarea>
            </div>

            <div class="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                (click)="resetControl()"
                class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-3 py-1.5 text-xs text-[#88b398] hover:text-white cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">restart_alt</mat-icon>
                <span>Resetar Padrão</span>
              </button>
              <button
                type="submit"
                class="inline-flex items-center gap-1.5 rounded bg-[#00ff66] px-4 py-1.5 text-xs font-bold text-[#05080a] hover:bg-[#33ff85] cursor-pointer"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">save</mat-icon>
                <span>Aplicar Controle IA</span>
              </button>
            </div>
          </form>

          <!-- Offline Bases Manager ('Thomas' & 'Real') -->
          <div class="rounded border border-[#00e5ff]/45 bg-[#0d131a] p-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="font-bold text-[#00e5ff]">
                SINCRONIZAÇÃO OFFLINE: BASES "THOMAS" & "REAL" (LATÊNCIA ZERO)
              </div>
              <button
                type="button"
                (click)="syncOfflineBasesNow()"
                class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/50 bg-[#00e5ff]/10 px-2.5 py-1 text-[10px] text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer"
              >
                <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">sync</mat-icon>
                <span>Sincronizar Agora</span>
              </button>
            </div>

            <form [formGroup]="offlineRecordForm" (ngSubmit)="saveOfflineRecord()" class="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                formControlName="base"
                aria-label="Selecionar base offline"
                class="rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#00e5ff] focus:border-[#00e5ff] focus:outline-none"
              >
                <option value="Thomas">Base Thomas</option>
                <option value="Real">Base Real</option>
              </select>
              <input
                type="text"
                formControlName="key"
                placeholder="Título / Chave do fato..."
                class="rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
              />
              <input
                type="text"
                formControlName="content"
                placeholder="Conteúdo factual confirmado..."
                class="sm:col-span-2 rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#00e5ff] focus:outline-none"
              />
              <div class="sm:col-span-4 flex flex-wrap items-center justify-between gap-2">
                <span class="text-[10px] text-[#7da58d]">
                  Disponível offline via /offline-bases.json + cache local. Use "!thomas &lt;termo&gt;" ou "!real &lt;termo&gt;".
                </span>
                <button
                  type="submit"
                  class="inline-flex items-center gap-1 rounded bg-[#00e5ff] px-3 py-1.5 text-[11px] font-bold text-[#05080a] hover:opacity-90 cursor-pointer"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">add_circle</mat-icon>
                  <span>Gravar na Base Offline</span>
                </button>
              </div>
            </form>

            @if (offlineRecordsList().length > 0) {
              <div class="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                @for (rec of offlineRecordsList(); track rec.id) {
                  <div class="flex items-start justify-between gap-2 rounded border border-[#1a2c22] bg-[#070a0e] p-2">
                    <div class="min-w-0 space-y-0.5">
                      <div class="text-[10px] font-bold text-[#00ff66]">
                        [{{ rec.base }}] {{ rec.key }}
                      </div>
                      <div class="text-[11px] text-[#e0f8e9]">{{ rec.content }}</div>
                    </div>
                    <button
                      type="button"
                      (click)="removeOfflineRecord(rec.id)"
                      aria-label="Remover registro"
                      class="rounded border border-[#ff007f]/35 bg-[#ff007f]/10 p-1 text-[#ff70b8] hover:bg-[#ff007f]/20 cursor-pointer shrink-0"
                    >
                      <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">delete</mat-icon>
                    </button>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Isolated Local Environment & Context Injection Migration -->
          <form
            [formGroup]="migrationForm"
            (ngSubmit)="downloadMigrationZip()"
            class="rounded border border-[#ffaa00]/50 bg-[#0d131a] p-3 space-y-2.5"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="font-bold text-[#ffaa00]">
                AMBIENTE LOCAL ISOLADO · INTEGRIDADE & INJEÇÃO (THOMAS/REAL)
              </div>
              @if (integrityInfo(); as integ) {
                <span
                  class="rounded border px-2 py-0.5 text-[10px] font-bold"
                  [class]="integ.valid ? 'border-[#00ff66]/50 bg-[#00ff66]/10 text-[#00ff66]' : 'border-[#ff007f]/50 bg-[#ff007f]/10 text-[#ff70b8]'"
                >
                  {{ integ.valid ? 'SHA-256 ÍNTEGRO' : 'ERRO DE INTEGRIDADE' }} · {{ integ.combinedSha256 }}
                </span>
              }
            </div>

            <div class="text-[11px] text-[#7da58d]">
              Alocação de recursos para motor híbrido offline (<strong class="text-[#e0f8e9]">thomas-real-hybrid-v1</strong>), verificação criptográfica SHA-256 e sincronização da Memória Viva em latência zero.
            </div>

            @if (integrityInfo(); as integ) {
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded border border-[#1a2c22] bg-[#070a0e] p-2 text-[10px]">
                <div>
                  <span class="text-[#7da58d]">Thomas SHA:</span>
                  <strong class="ml-1 text-[#00e5ff]">{{ integ.thomasSha256 }}</strong>
                  <span class="text-[#7da58d]">({{ integ.thomasCount }})</span>
                </div>
                <div>
                  <span class="text-[#7da58d]">Real SHA:</span>
                  <strong class="ml-1 text-[#00ff66]">{{ integ.realSha256 }}</strong>
                  <span class="text-[#7da58d]">({{ integ.realCount }})</span>
                </div>
                <div>
                  <span class="text-[#7da58d]">Memória Sync:</span>
                  <strong class="ml-1 text-[#ffaa00]">{{ envInfo()?.syncedLiveMemoryCount ?? 0 }}/{{ memory().length }}</strong>
                </div>
              </div>
            }

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="sm:col-span-2">
                <label for="mig-target-dir" class="block text-[10px] text-[#88b398] mb-1">
                  Diretório de Destino Isolado
                </label>
                <input
                  id="mig-target-dir"
                  type="text"
                  formControlName="targetDir"
                  placeholder="Ex: ~/noct-00_48-local ou /opt/noct-00_48"
                  class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#e0f8e9] focus:border-[#ffaa00] focus:outline-none"
                />
              </div>
              <div>
                <label for="mig-ram-pool" class="block text-[10px] text-[#88b398] mb-1">
                  Pool RAM Motor (128–8192 MB)
                </label>
                <input
                  id="mig-ram-pool"
                  type="number"
                  min="128"
                  max="8192"
                  step="128"
                  formControlName="memoryPoolMb"
                  class="w-full rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-xs text-[#ffaa00] focus:border-[#ffaa00] focus:outline-none"
                />
              </div>
            </div>

            <div class="flex flex-wrap gap-4 text-[11px] text-[#e0f8e9]">
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" formControlName="isolatedMode" class="h-3.5 w-3.5 accent-[#ffaa00]" />
                <span>Ambiente Local Isolado</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" formControlName="zeroLatencyCacheEnabled" class="h-3.5 w-3.5 accent-[#00e5ff]" />
                <span>Cache Latência Zero</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" formControlName="liveMemorySyncEnabled" class="h-3.5 w-3.5 accent-[#00ff66]" />
                <span>Sync Memória Viva</span>
              </label>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                (click)="saveIsolatedEnvironment()"
                class="inline-flex items-center gap-1 rounded border border-[#00ff66]/50 bg-[#00ff66]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#00ff66] hover:bg-[#00ff66]/20 cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">memory</mat-icon>
                <span>Aplicar Alocação</span>
              </button>
              <button
                type="button"
                (click)="verifyBasesIntegrityNow()"
                class="inline-flex items-center gap-1 rounded border border-[#00e5ff]/50 bg-[#00e5ff]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#00e5ff] hover:bg-[#00e5ff]/20 cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">verified_user</mat-icon>
                <span>Verificar SHA-256</span>
              </button>
              <button
                type="button"
                (click)="syncLiveMemoryNow()"
                class="inline-flex items-center gap-1 rounded border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-[11px] text-[#e0f8e9] hover:border-[#00ff66]/50 cursor-pointer"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">cloud_sync</mat-icon>
                <span>Sincronizar Memória Viva</span>
              </button>
              <button
                type="submit"
                class="ml-auto inline-flex items-center justify-center gap-1.5 rounded bg-[#ffaa00] px-3.5 py-1.5 text-xs font-bold text-[#05080a] hover:opacity-90 cursor-pointer shrink-0"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4 leading-none">folder_zip</mat-icon>
                <span>Baixar Pacote Isolado</span>
              </button>
            </div>
          </form>

          <!-- Prompt de Ativação Local -->
          <div class="rounded border border-[#00ff66]/45 bg-[#0d131a] p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a2c22] pb-2">
              <div class="font-bold text-[#00ff66]">
                PROMPT PARA ATIVAÇÃO LOCAL (NOCT 00_48)
              </div>
              <button
                type="button"
                (click)="copyLocalActivationPrompt()"
                class="inline-flex items-center gap-1 rounded border border-[#00ff66]/55 bg-[#00ff66]/10 px-2.5 py-1 text-[11px] font-bold text-[#00ff66] hover:bg-[#00ff66]/20 cursor-pointer"
              >
                <mat-icon class="!text-[13px] !w-3.5 !h-3.5 leading-none">
                  {{ promptCopied() ? 'check' : 'content_copy' }}
                </mat-icon>
                <span>{{ promptCopied() ? 'Copiado' : 'Copiar Prompt' }}</span>
              </button>
            </div>
            <p class="text-[11px] text-[#7da58d]">
              Cole este prompt no Ollama, LM Studio ou Peer Local para ativar o NOCT 00_48 com raciocínio profundo, integridade e equilíbrio:
            </p>
            <pre class="max-h-56 overflow-y-auto rounded border border-[#1a2c22] bg-[#070a0e] p-2.5 text-[11px] leading-relaxed text-[#e0f8e9] whitespace-pre-wrap select-all">{{ localActivationPrompt }}</pre>
          </div>
        </div>
      }
    </section>
  `,
})
export class TerminalPane implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly api = inject(NoctApi);
  private readonly storage = inject(NoctStorage);
  protected readonly pwa = inject(NoctPwa);
  protected readonly lockedIdentityAnchor = LOCKED_IDENTITY_ANCHOR;
  protected readonly lockedStyleFilter = LOCKED_STYLE_FILTER;
  protected readonly localActivationPrompt = LOCAL_ACTIVATION_PROMPT;
  protected readonly promptCopied = signal(false);

  private readonly scrollBox = viewChild<ElementRef<HTMLDivElement>>('scrollBox');

  readonly config = input.required<NoctConfig>();
  readonly memory = input.required<MemoryEntry[]>();
  readonly serverHealth = input<ServerHealth | null>(null);

  readonly exportBackup = output<void>();
  readonly clearMemory = output<void>();
  readonly openCertificate = output<void>();
  readonly refreshKey88 = output<void>();
  readonly openPwaInstall = output<void>();
  readonly openKeysMaintenance = output<void>();
  readonly updateAiControl = output<AiControlConfig>();

  protected readonly activeSubTab = signal<TerminalSubTab>('shell');

  protected readonly quickCommands = [
    'help',
    'cycle',
    'cycle stop',
    'cycle reset',
    'history',
    'prompt local',
    'prompt ligacao',
    'codigo acode',
    'status',
    'env status',
    'verify db',
    'ws status',
    'buffer',
    'base thomas',
    'base real',
    'keys',
    'ctrl',
    'mesh ping',
    'mesh align',
    'cert',
    'mem stats',
    'clear',
  ];

  protected readonly entries = signal<TerminalEntry[]>([
    {
      id: 'boot_1',
      kind: 'ok',
      text: 'NOCT-SH v12.00_48 :: Terminal Funcional · Identidade 00_40 · Direto, Rio de Janeiro, Sem IA.',
    },
    {
      id: 'boot_2',
      kind: 'info',
      text: 'Comandos: help | cycle | cycle stop | cycle reset | history | ws status | buffer | mesh ping | clear\nAbas acima: [Terminal] [Malha 3-IAs] [Controle IA] + [Chaves]',
    },
  ]);
  protected readonly running = signal(false);
  protected readonly history = signal<string[]>([]);
  private historyIndex = -1;

  // Mesh + WebSocket state signals
  protected readonly meshNodes = signal<MeshNodeConfig[]>([]);
  protected readonly meshLedger = signal<MeshProgressLedger | null>(null);
  protected readonly meshTurns = signal<MeshTranscriptTurn[]>([]);
  protected readonly crossBuffer = signal<MeshCrossMessage[]>([]);
  protected readonly conversationHistory = signal<MeshConversationEntry[]>([]);
  protected readonly loopState = signal<MeshLoopState>({
    exchangeCount: 0,
    maxExchanges: 10,
    roundCount: 0,
    status: 'idle',
    stopReason: 'Pronto para iniciar ciclo Coordenador → IA 1 → IA 2 → IA 3.',
    requireOnlineCheck: true,
    lastUpdatedAt: '',
  });
  protected readonly connectedPeers = signal<MeshConnectedPeer[]>([]);
  protected readonly wsStatus = signal<'disconnected' | 'connecting' | 'connected'>('disconnected');
  protected readonly wsQueueCount = signal(0);
  protected readonly meshBusy = signal(false);
  protected readonly aligning = signal(false);
  protected readonly cycleBusy = signal(false);
  protected readonly savingLedger = signal(false);
  protected readonly meshBanner = signal('');
  protected readonly meshBannerErr = signal(false);
  protected readonly controlSavedMsg = signal('');
  protected readonly activeSnippetTab = signal<'link' | 'code' | 'acode'>('link');
  protected readonly meshSnippetCopied = signal(false);

  protected readonly onlineMeshCount = computed(
    () => this.meshNodes().filter((n) => n.status === 'online').length,
  );
  protected readonly loopProgressPercent = computed(() => {
    const st = this.loopState();
    const max = Math.max(1, st.maxExchanges || 10);
    return Math.min(100, Math.round((st.exchangeCount / max) * 100));
  });
  protected readonly activeMeshSnippetText = computed(() => {
    const tab = this.activeSnippetTab();
    if (tab === 'code') return MESH_CODE_ACTIVATION;
    if (tab === 'acode') return ACODE_ACTIVATION_CODE;
    return MESH_LINK_PROMPT;
  });

  // Offline Bases ('Thomas' & 'Real') + Isolated Environment signals
  protected readonly offlineBases = signal<OfflineContextState | null>(null);
  protected readonly thomasCount = computed(
    () => this.offlineBases()?.bases.Thomas.length ?? 0,
  );
  protected readonly realCount = computed(
    () => this.offlineBases()?.bases.Real.length ?? 0,
  );
  protected readonly integrityInfo = computed(
    () => this.offlineBases()?.integrity ?? null,
  );
  protected readonly envInfo = computed(
    () => this.offlineBases()?.environment ?? null,
  );
  protected readonly offlineRecordsList = computed<OfflineContextRecord[]>(() => {
    const st = this.offlineBases();
    if (!st) return [];
    return [...(st.bases.Thomas || []), ...(st.bases.Real || [])];
  });

  private meshSocket: WebSocket | null = null;
  private wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingWsQueue: Record<string, unknown>[] = [];
  private destroyed = false;

  protected readonly form = new FormGroup({
    cmd: new FormControl<string>('', {nonNullable: true}),
  });

  protected readonly alignForm = new FormGroup({
    objective: new FormControl<string>(
      'Sincronizar progresso do projeto NOCT V12 entre os 3 nós',
      {nonNullable: true},
    ),
  });

  protected readonly cycleForm = new FormGroup({
    objective: new FormControl<string>(
      'Alinhar progresso do projeto entre IA 1 Local, IA 2 IP e IA 3 Server',
      {nonNullable: true},
    ),
    maxExchanges: new FormControl<number>(10, {nonNullable: true}),
    requireOnlineCheck: new FormControl<boolean>(true, {nonNullable: true}),
  });

  protected readonly wsMsgForm = new FormGroup({
    eventType: new FormControl<MeshCrossEventType>('task:align', {
      nonNullable: true,
    }),
    message: new FormControl<string>('', {nonNullable: true}),
  });

  protected readonly offlineRecordForm = new FormGroup({
    base: new FormControl<OfflineContextBaseId>('Thomas', {nonNullable: true}),
    key: new FormControl<string>('', {nonNullable: true}),
    content: new FormControl<string>('', {nonNullable: true}),
  });

  protected readonly migrationForm = new FormGroup({
    targetDir: new FormControl<string>('~/noct-00_48-local', {nonNullable: true}),
    memoryPoolMb: new FormControl<number>(512, {nonNullable: true}),
    isolatedMode: new FormControl<boolean>(true, {nonNullable: true}),
    zeroLatencyCacheEnabled: new FormControl<boolean>(true, {nonNullable: true}),
    liveMemorySyncEnabled: new FormControl<boolean>(true, {nonNullable: true}),
  });

  protected readonly ledgerForm = new FormGroup({
    activeObjective: new FormControl<string>('', {nonNullable: true}),
    nextStep: new FormControl<string>('', {nonNullable: true}),
    openTasksText: new FormControl<string>('', {nonNullable: true}),
  });

  protected readonly controlForm = new FormGroup({
    temperature: new FormControl<number>(DEFAULT_AI_CONTROL.temperature, {
      nonNullable: true,
    }),
    maxOutputTokens: new FormControl<number>(
      DEFAULT_AI_CONTROL.maxOutputTokens,
      {nonNullable: true},
    ),
    responseMaxLines: new FormControl<number>(
      DEFAULT_AI_CONTROL.responseMaxLines,
      {nonNullable: true},
    ),
    thinkingDepth: new FormControl<ThinkingDepth>(
      DEFAULT_AI_CONTROL.thinkingDepth,
      {nonNullable: true},
    ),
    contextWindow: new FormControl<number>(DEFAULT_AI_CONTROL.contextWindow, {
      nonNullable: true,
    }),
    strictTruthMode: new FormControl<boolean>(
      DEFAULT_AI_CONTROL.strictTruthMode,
      {nonNullable: true},
    ),
    selfFactCheck: new FormControl<boolean>(
      DEFAULT_AI_CONTROL.selfFactCheck,
      {nonNullable: true},
    ),
    offlineBasesEnabled: new FormControl<boolean>(
      DEFAULT_AI_CONTROL.offlineBasesEnabled,
      {nonNullable: true},
    ),
    customSystemAddon: new FormControl<string>(
      DEFAULT_AI_CONTROL.customSystemAddon,
      {nonNullable: true},
    ),
  });

  protected readonly promptPrefix = computed(() => {
    const clean = (this.config().personaName || 'faixa')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    return `${clean || 'faixa'}@noct-v12:~/00_48$`;
  });

  constructor() {
    effect(() => {
      const ctrl = normalizeAiControl(this.config().aiControl);
      this.controlForm.patchValue(ctrl, {emitEvent: false});
    });
  }

  ngOnInit(): void {
    this.scrollToBottom();
    const cachedLedger = this.storage.loadMeshLedger();
    if (cachedLedger) {
      this.applyLedgerToUi(cachedLedger);
    }
    const cachedBases = this.storage.loadOfflineBases();
    if (cachedBases) {
      this.offlineBases.set(cachedBases);
    }
    void this.loadMeshState();
    void this.syncOfflineBasesNow();
    if (this.isBrowser) {
      this.connectMeshWs();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.meshSocket) {
      try {
        this.meshSocket.close();
      } catch {
        // Ignore close errors on destroy
      }
      this.meshSocket = null;
    }
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.scrollBox()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 20);
  }

  private push(kind: TerminalEntry['kind'], text: string, meta?: string): void {
    this.entries.update((prev) => [
      ...prev.slice(-180),
      {
        id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        text,
        ...(meta ? {meta} : {}),
      },
    ]);
    this.scrollToBottom();
  }

  protected switchToMeshTab(): void {
    this.activeSubTab.set('mesh');
    void this.loadMeshState();
    if (this.isBrowser && this.wsStatus() === 'disconnected') {
      this.connectMeshWs();
    }
  }

  protected reconnectMeshWs(): void {
    if (!this.isBrowser) return;
    if (this.meshSocket) {
      try {
        this.meshSocket.close();
      } catch {
        // Ignore
      }
      this.meshSocket = null;
    }
    this.connectMeshWs();
  }

  private connectMeshWs(): void {
    if (!this.isBrowser || this.destroyed) return;
    if (
      this.meshSocket &&
      (this.meshSocket.readyState === WebSocket.OPEN ||
        this.meshSocket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }

    this.wsStatus.set('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/mesh/ws?nodeId=hub-ui&nodeLabel=Console+NOCT&kind=hub&silent=1`;

    try {
      const ws = new WebSocket(wsUrl);
      this.meshSocket = ws;

      ws.onopen = () => {
        if (this.destroyed) return;
        this.wsStatus.set('connected');
        while (this.pendingWsQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = this.pendingWsQueue.shift();
          if (item) ws.send(JSON.stringify(item));
        }
        this.wsQueueCount.set(this.pendingWsQueue.length);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data || '{}')) as {
            type?: string;
            nodes?: MeshNodeConfig[];
            ledger?: MeshProgressLedger;
            crossBuffer?: MeshCrossMessage[];
            conversationHistory?: MeshConversationEntry[];
            loopState?: MeshLoopState;
            connectedPeers?: MeshConnectedPeer[];
          };
          if (Array.isArray(msg.nodes)) {
            this.meshNodes.set(msg.nodes);
          }
          if (msg.ledger) {
            this.applyLedgerToUi(msg.ledger);
            this.storage.saveMeshLedger(msg.ledger);
          }
          if (Array.isArray(msg.crossBuffer)) {
            this.crossBuffer.set(msg.crossBuffer);
          }
          if (Array.isArray(msg.conversationHistory)) {
            this.conversationHistory.set(msg.conversationHistory);
          }
          if (msg.loopState) {
            this.loopState.set(msg.loopState);
          }
          if (Array.isArray(msg.connectedPeers)) {
            this.connectedPeers.set(msg.connectedPeers);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (this.meshSocket === ws) {
          this.meshSocket = null;
        }
        this.wsStatus.set('disconnected');
        if (!this.destroyed) {
          this.wsReconnectTimer = setTimeout(() => this.connectMeshWs(), 3500);
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // Ignore
        }
      };
    } catch {
      this.wsStatus.set('disconnected');
      if (!this.destroyed) {
        this.wsReconnectTimer = setTimeout(() => this.connectMeshWs(), 3500);
      }
    }
  }

  protected async sendWsCrossMessage(): Promise<void> {
    const raw = this.wsMsgForm.getRawValue();
    const message = raw.message.trim();
    if (!message) return;

    this.wsMsgForm.controls.message.setValue('');
    const payload = {
      type: raw.eventType,
      id: `ui_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nodeId: 'hub-ui',
      nodeLabel: `${this.config().personaName || 'Faixa'} · Console`,
      kind: 'hub' as const,
      objective:
        raw.eventType === 'task:align'
          ? this.alignForm.controls.objective.getRawValue().trim() || undefined
          : undefined,
      message,
    };

    if (this.meshSocket && this.meshSocket.readyState === WebSocket.OPEN) {
      this.meshSocket.send(JSON.stringify(payload));
      return;
    }

    try {
      const res = await this.api.postCrossBufferMessage({
        id: payload.id,
        nodeId: payload.nodeId,
        nodeLabel: payload.nodeLabel,
        kind: 'hub',
        eventType: raw.eventType,
        objective: payload.objective,
        message,
      });
      this.crossBuffer.set(res.crossBuffer);
    } catch {
      this.pendingWsQueue.push(payload);
      this.wsQueueCount.set(this.pendingWsQueue.length);
      this.meshBannerErr.set(true);
      this.meshBanner.set('Sem conexão WS/HTTP; mensagem guardada na fila offline para reenvio.');
    }
  }

  protected async clearWsBuffer(): Promise<void> {
    try {
      await this.api.clearCrossBuffer();
      this.crossBuffer.set([]);
      this.meshBannerErr.set(false);
      this.meshBanner.set('Buffer cruzado WebSocket limpo.');
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(err instanceof Error ? err.message : 'Erro ao limpar buffer.');
    }
  }

  protected async syncOfflineBasesNow(): Promise<void> {
    try {
      const state = await this.api.fetchOfflineBases();
      this.offlineBases.set(state);
      if (state.environment) {
        this.migrationForm.patchValue(
          {
            targetDir: state.environment.targetDirectory || '~/noct-00_48-local',
            memoryPoolMb: state.environment.memoryPoolMb || 512,
            isolatedMode: state.environment.isolatedMode,
            zeroLatencyCacheEnabled: state.environment.zeroLatencyCacheEnabled,
            liveMemorySyncEnabled: state.environment.liveMemorySyncEnabled,
          },
          {emitEvent: false},
        );
      }
    } catch {
      const cached = this.storage.loadOfflineBases();
      if (cached) this.offlineBases.set(cached);
    }
  }

  protected async saveIsolatedEnvironment(): Promise<void> {
    const raw = this.migrationForm.getRawValue();
    try {
      const state = await this.api.updateIsolatedEnvironment({
        targetDirectory: raw.targetDir.trim() || '~/noct-00_48-local',
        memoryPoolMb: Number(raw.memoryPoolMb) || 512,
        isolatedMode: Boolean(raw.isolatedMode),
        zeroLatencyCacheEnabled: Boolean(raw.zeroLatencyCacheEnabled),
        liveMemorySyncEnabled: Boolean(raw.liveMemorySyncEnabled),
      });
      this.offlineBases.set(state);
      const env = state.environment;
      this.controlSavedMsg.set(
        `Ambiente isolado atualizado: ${env?.memoryPoolMb ?? 512}MB RAM | dir=${env?.targetDirectory ?? '~/noct-00_48-local'} | protocolo=${env?.contextInjectionProtocol ?? 'thomas-real-hybrid-v1'}.`,
      );
    } catch (err) {
      this.controlSavedMsg.set(
        err instanceof Error ? err.message : 'Erro ao configurar ambiente isolado.',
      );
    }
  }

  protected async verifyBasesIntegrityNow(): Promise<void> {
    try {
      const res = await this.api.verifyOfflineIntegrity();
      this.offlineBases.set(res.state);
      this.controlSavedMsg.set(
        `Integridade ${res.integrity.valid ? 'OK' : 'COM FALHA'} · SHA ${res.integrity.combinedSha256} (Thomas ${res.integrity.thomasCount} / Real ${res.integrity.realCount}).`,
      );
    } catch (err) {
      this.controlSavedMsg.set(
        err instanceof Error ? err.message : 'Erro ao verificar integridade.',
      );
    }
  }

  protected async syncLiveMemoryNow(): Promise<void> {
    try {
      const res = await this.api.syncLiveMemory(this.memory());
      this.offlineBases.set(res.state);
      this.controlSavedMsg.set(
        `Memória Viva sincronizada no motor isolado: ${res.syncedCount} registros · SHA ${res.integrity.combinedSha256}.`,
      );
    } catch (err) {
      this.controlSavedMsg.set(
        err instanceof Error ? err.message : 'Erro ao sincronizar Memória Viva.',
      );
    }
  }

  protected async saveOfflineRecord(): Promise<void> {
    const raw = this.offlineRecordForm.getRawValue();
    const key = raw.key.trim();
    const content = raw.content.trim();
    if (!key || !content) {
      this.controlSavedMsg.set('Informe chave e conteúdo para gravar na base offline.');
      return;
    }
    try {
      const updated = await this.api.upsertOfflineBaseRecord({
        base: raw.base,
        key,
        content,
      });
      this.offlineBases.set(updated);
      this.offlineRecordForm.patchValue({key: '', content: ''});
      this.controlSavedMsg.set(`Registro salvo na base offline ${raw.base} (latência zero ativo).`);
    } catch (err) {
      this.controlSavedMsg.set(err instanceof Error ? err.message : 'Erro ao salvar base offline.');
    }
  }

  protected async removeOfflineRecord(id: string): Promise<void> {
    try {
      const updated = await this.api.deleteOfflineBaseRecord(id);
      this.offlineBases.set(updated);
    } catch (err) {
      this.controlSavedMsg.set(err instanceof Error ? err.message : 'Erro ao remover registro.');
    }
  }

  protected downloadMigrationZip(): void {
    if (!this.isBrowser) return;
    const raw = this.migrationForm.getRawValue();
    const targetDir = raw.targetDir.trim() || '~/noct-00_48-local';
    const memoryPoolMb = Math.min(8192, Math.max(128, Math.round(Number(raw.memoryPoolMb) || 512)));
    const ownerName = this.config().personaName || 'Faixa';
    const qs = new URLSearchParams({
      targetDir,
      ownerName,
      ownerEmail: 'sasamariaoliveira4@gmail.com',
      memoryPoolMb: String(memoryPoolMb),
      isolatedMode: raw.isolatedMode ? 'true' : 'false',
    });
    const anchor = document.createElement('a');
    anchor.href = `/api/download/local-migration?${qs.toString()}`;
    anchor.download = 'noct-00_48-local-migration.zip';
    anchor.click();
    this.controlSavedMsg.set(`Pacote de migração isolado (${memoryPoolMb}MB) gerado para: ${targetDir}`);
  }

  private applyLedgerToUi(ledger: MeshProgressLedger): void {
    this.meshLedger.set(ledger);
    this.ledgerForm.patchValue({
      activeObjective: ledger.activeObjective,
      nextStep: ledger.nextStep,
      openTasksText: ledger.openTasks.join('\n'),
    });
    this.alignForm.patchValue({objective: ledger.activeObjective});
  }

  protected async loadMeshState(): Promise<void> {
    if (!this.pwa.isOnline()) return;
    try {
      const state = await this.api.fetchMeshState();
      this.meshNodes.set(state.nodes);
      this.meshTurns.set(state.recentTurns);
      if (Array.isArray(state.crossBuffer)) {
        this.crossBuffer.set(state.crossBuffer);
      }
      if (Array.isArray(state.conversationHistory)) {
        this.conversationHistory.set(state.conversationHistory);
      }
      if (state.loopState) {
        this.loopState.set(state.loopState);
      }
      if (Array.isArray(state.connectedPeers)) {
        this.connectedPeers.set(state.connectedPeers);
      }
      this.applyLedgerToUi(state.ledger);
    } catch {
      // Offline / startup fallback kept via localStorage ledger
    }
  }

  protected nodeBadgeClass(status?: string): string {
    if (status === 'online') {
      return 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]';
    }
    if (status === 'offline') {
      return 'border-[#ff007f]/60 bg-[#ff007f]/15 text-[#ff70b8]';
    }
    return 'border-[#ffaa00]/60 bg-[#ffaa00]/15 text-[#ffaa00]';
  }

  protected loopStatusBadgeClass(status: MeshCycleStatus): string {
    if (status === 'running') {
      return 'border-[#00e5ff]/60 bg-[#00e5ff]/15 text-[#00e5ff]';
    }
    if (status === 'stopped_max_limit') {
      return 'border-[#ffaa00]/60 bg-[#ffaa00]/15 text-[#ffaa00]';
    }
    if (status === 'stopped_manual' || status === 'error') {
      return 'border-[#ff007f]/60 bg-[#ff007f]/15 text-[#ff70b8]';
    }
    if (status === 'completed') {
      return 'border-[#00ff66]/60 bg-[#00ff66]/15 text-[#00ff66]';
    }
    return 'border-[#1a2c22] bg-[#070a0e] text-[#88b398]';
  }

  protected loopStatusLabel(status: MeshCycleStatus): string {
    switch (status) {
      case 'running':
        return 'RODANDO';
      case 'stopped_max_limit':
        return 'AUTO-STOP 10/10';
      case 'stopped_manual':
        return 'PARADO';
      case 'completed':
        return 'CONCLUÍDO';
      case 'error':
        return 'BLOQUEIO';
      default:
        return 'IDLE';
    }
  }

  protected async runRoutedMeshCycle(): Promise<void> {
    if (this.cycleBusy()) return;
    const raw = this.cycleForm.getRawValue();
    const maxExchanges = Math.min(10, Math.max(1, Math.round(Number(raw.maxExchanges) || 10)));
    this.cycleForm.patchValue({maxExchanges}, {emitEvent: false});
    this.cycleBusy.set(true);
    this.meshBanner.set('');
    try {
      const res = await this.api.runMeshCycle({
        objective: raw.objective.trim() || undefined,
        maxExchanges,
        requireOnlineCheck: Boolean(raw.requireOnlineCheck),
        resetFirst: true,
      });
      this.meshNodes.set(res.nodes);
      this.conversationHistory.set(res.conversationHistory);
      this.loopState.set(res.loopState);
      this.crossBuffer.set(res.crossBuffer);
      this.applyLedgerToUi(res.ledger);
      this.meshBannerErr.set(res.loopState.status === 'error');
      this.meshBanner.set(res.summary);
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(
        err instanceof Error ? err.message : 'Erro ao executar ciclo 3-IAs.',
      );
    } finally {
      this.cycleBusy.set(false);
    }
  }

  protected async stopCycleNow(): Promise<void> {
    try {
      const st = await this.api.stopMeshCycle();
      this.loopState.set(st);
      this.meshBannerErr.set(false);
      this.meshBanner.set(st.stopReason || 'Ciclo parado manualmente.');
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(err instanceof Error ? err.message : 'Erro ao parar ciclo.');
    }
  }

  protected async resetCycleCounterNow(): Promise<void> {
    try {
      const maxEx = Math.min(
        10,
        Math.max(1, Math.round(Number(this.cycleForm.controls.maxExchanges.getRawValue()) || 10)),
      );
      const st = await this.api.resetMeshCycleCounter(maxEx);
      this.loopState.set(st);
      this.meshBannerErr.set(false);
      this.meshBanner.set(`Contador zerado (0/${st.maxExchanges}).`);
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(err instanceof Error ? err.message : 'Erro ao zerar contador.');
    }
  }

  protected async clearHistoryNow(): Promise<void> {
    try {
      const res = await this.api.clearMeshHistory();
      this.conversationHistory.set(res.conversationHistory);
      this.loopState.set(res.loopState);
      this.meshBannerErr.set(false);
      this.meshBanner.set('Histórico da conversa das 3 IAs limpo e contador zerado.');
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(err instanceof Error ? err.message : 'Erro ao limpar histórico.');
    }
  }

  protected async purgeAllMeshBuffers(): Promise<void> {
    try {
      const res = await this.api.purgeMeshBuffer(true);
      this.crossBuffer.set(res.crossBuffer);
      this.conversationHistory.set(res.conversationHistory);
      this.loopState.set(res.loopState);
      this.pendingWsQueue = [];
      this.wsQueueCount.set(0);
      this.meshBannerErr.set(false);
      this.meshBanner.set('Buffer WebSocket, fila offline e histórico limpos (0/10).');
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(err instanceof Error ? err.message : 'Erro ao limpar buffer e histórico.');
    }
  }

  protected copyActiveMeshSnippet(): void {
    if (!this.isBrowser || !navigator.clipboard) return;
    void navigator.clipboard.writeText(this.activeMeshSnippetText()).then(() => {
      this.meshSnippetCopied.set(true);
      setTimeout(() => this.meshSnippetCopied.set(false), 2000);
    });
  }

  protected async pingMesh(): Promise<void> {
    this.meshBusy.set(true);
    this.meshBanner.set('');
    try {
      const res = await this.api.pingMeshNodes();
      this.meshNodes.set(res.nodes);
      const online = res.nodes.filter((n) => n.status === 'online').length;
      this.meshBannerErr.set(false);
      this.meshBanner.set(`Ping concluído: ${online}/3 nós respondendo.`);
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(
        err instanceof Error ? err.message : 'Erro ao testar nós.',
      );
    } finally {
      this.meshBusy.set(false);
    }
  }

  protected async runMeshAlign(): Promise<void> {
    if (this.aligning()) return;
    const obj = this.alignForm.controls.objective.getRawValue().trim();
    this.aligning.set(true);
    this.meshBanner.set('');
    try {
      const res = await this.api.alignMeshNodes(obj || undefined);
      this.meshTurns.set(res.turns);
      this.applyLedgerToUi(res.ledger);
      this.meshBannerErr.set(false);
      this.meshBanner.set(
        `Rodada ${res.roundId} (${res.alignedStatus.toUpperCase()}) concluída · Progresso em pé v${res.ledger.version} · SHA ${res.ledger.checksum}.`,
      );
      await this.loadMeshState();
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(
        err instanceof Error ? err.message : 'Falha ao alinhar as 3 IAs.',
      );
    } finally {
      this.aligning.set(false);
    }
  }

  protected async saveLedger(): Promise<void> {
    this.savingLedger.set(true);
    this.meshBanner.set('');
    try {
      const v = this.ledgerForm.getRawValue();
      const tasks = v.openTasksText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await this.api.updateMeshLedger({
        activeObjective: v.activeObjective.trim(),
        nextStep: v.nextStep.trim(),
        openTasks: tasks,
      });
      this.applyLedgerToUi(updated);
      this.meshBannerErr.set(false);
      this.meshBanner.set(
        `Checkpoint salvo em pé (v${updated.version} · SHA ${updated.checksum}).`,
      );
    } catch (err) {
      this.meshBannerErr.set(true);
      this.meshBanner.set(
        err instanceof Error ? err.message : 'Erro ao salvar checkpoint.',
      );
    } finally {
      this.savingLedger.set(false);
    }
  }

  protected saveControl(): void {
    const raw = this.controlForm.getRawValue();
    const normalized = normalizeAiControl(raw);
    this.controlForm.patchValue(normalized, {emitEvent: false});
    this.updateAiControl.emit(normalized);
    this.controlSavedMsg.set(
      `Parâmetros aplicados: temp=${normalized.temperature} | tokens=${normalized.maxOutputTokens} | linhas=${normalized.responseMaxLines === 0 ? 'livre' : normalized.responseMaxLines} | raciocínio=${normalized.thinkingDepth} | ctx=${normalized.contextWindow}.`,
    );
  }

  protected resetControl(): void {
    const def = {...DEFAULT_AI_CONTROL};
    this.controlForm.patchValue(def, {emitEvent: false});
    this.updateAiControl.emit(def);
    this.controlSavedMsg.set('Controle da IA restaurado para o padrão 00_48.');
  }

  protected copyLocalActivationPrompt(): void {
    if (!this.isBrowser || !navigator.clipboard) return;
    void navigator.clipboard.writeText(this.localActivationPrompt).then(() => {
      this.promptCopied.set(true);
      setTimeout(() => this.promptCopied.set(false), 2000);
    });
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const hist = this.history();
    if (hist.length === 0) return;

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (this.historyIndex < hist.length - 1) {
        this.historyIndex++;
      }
      const item = hist[hist.length - 1 - this.historyIndex];
      if (item !== undefined) {
        this.form.controls.cmd.setValue(item);
      }
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (this.historyIndex > 0) {
        this.historyIndex--;
        const item = hist[hist.length - 1 - this.historyIndex];
        this.form.controls.cmd.setValue(item ?? '');
      } else {
        this.historyIndex = -1;
        this.form.controls.cmd.setValue('');
      }
    }
  }

  protected onSubmit(): void {
    const raw = this.form.controls.cmd.getRawValue().trim();
    if (!raw || this.running()) return;
    this.form.controls.cmd.setValue('');
    this.historyIndex = -1;
    void this.executeCommand(raw);
  }

  async executeCommand(rawCmd: string): Promise<void> {
    const cmd = rawCmd.trim();
    if (!cmd) return;

    this.history.update((prev) => [...prev.slice(-49), cmd]);
    this.push('cmd', `${this.promptPrefix()} ${cmd}`);

    const low = cmd.toLowerCase();

    if (low === 'clear' || low === 'cls') {
      this.entries.set([]);
      return;
    }

    if (low === 'help' || low === '!ajuda') {
      this.push(
        'ok',
        [
          '=== COMANDOS DO TERMINAL NOCT-SH (00_48) ===',
          '• help                 Lista comandos do terminal',
          '• cycle [obj]          Roda ciclo Coordenador→IA1→IA2→IA3 (Auto-Stop 10)',
          '• cycle stop / reset   Para ciclo ativo ou zera contador (0/10)',
          '• history / history clear  Exibe ou limpa histórico compartilhado das 3 IAs',
          '• prompt local         Exibe o prompt completo de ativação local (00_48)',
          '• prompt ligacao       Exibe o Prompt de Ligação das 3 IAs',
          '• codigo acode         Exibe o código completo para rodar no Acode (Android)',
          '• status               Estado do servidor, controle IA, PWA e Modo 3s',
          '• env status           Alocação de ambiente local isolado (Thomas/Real)',
          '• verify db            Checagem de integridade SHA-256 das bases offline',
          '• sync mem             Sincroniza Memória Viva para o motor local isolado',
          '• keys                 Abre Manutenção de Chaves & Nós (Secrets + 3 IAs)',
          '• ctrl                 Abre aba Controle IA, Bases Thomas/Real e Migração',
          '• ws status            Estado da escuta WebSocket (/api/mesh/ws) e peers',
          '• buffer               Exibe mensagens cruzadas recentes no buffer',
          '• base <termo>         Consulta offline latência zero (Thomas + Real)',
          '• !thomas / !real <q>  Consulta direcionada na base Thomas ou Real',
          '• mesh status          Exibe resumo dos 3 nós, contador 0/10 e Progresso em Pé',
          '• mesh ping            Testa conectividade dos nós Local + IP + Server',
          '• mesh align <obj>     Executa rodada de alinhamento entre as 3 IAs',
          '• key88                Valida e atualiza a Gemini Key 8.8 no servidor',
          '• cert                 Emite/exibe resumo do Certificado de Propriedade',
          '• mem stats / clear    Resumo ou limpeza da Memória Viva local',
          '• backup / download    Exporta backup JSON ou abre downloads mobile',
          '• clear                Limpa a tela do terminal',
          '• !<comando> / texto   Consulta o núcleo NOCT V12 com parâmetros ativos',
        ].join('\n'),
      );
      return;
    }

    if (low === 'prompt local' || low === 'prompt-local') {
      this.push(
        'ok',
        `${LOCAL_ACTIVATION_PROMPT}\n\n(Dica: abra a aba [Controle IA] acima para copiar com 1 clique ou baixe o pacote isolado.)`,
      );
      return;
    }

    if (low === 'prompt ligacao' || low === 'prompt ligação') {
      this.push('ok', MESH_LINK_PROMPT);
      return;
    }

    if (low === 'codigo acode' || low === 'código acode') {
      this.push('ok', ACODE_ACTIVATION_CODE);
      return;
    }

    if (low === 'cycle stop') {
      const st = await this.api.stopMeshCycle();
      this.loopState.set(st);
      this.push('warn', st.stopReason || 'Ciclo parado manualmente.');
      return;
    }

    if (low === 'cycle reset') {
      const st = await this.api.resetMeshCycleCounter(10);
      this.loopState.set(st);
      this.push('ok', `Contador zerado: ${st.exchangeCount}/${st.maxExchanges} trocas.`);
      return;
    }

    if (low === 'history clear') {
      const res = await this.api.clearMeshHistory();
      this.conversationHistory.set(res.conversationHistory);
      this.loopState.set(res.loopState);
      this.push('warn', 'Histórico compartilhado das 3 IAs limpo e contador 0/10 resetado.');
      return;
    }

    if (low === 'history') {
      await this.loadMeshState();
      const hist = this.conversationHistory();
      const st = this.loopState();
      this.push(
        hist.length > 0 ? 'ok' : 'info',
        hist.length > 0
          ? [
              `CONTADOR: ${st.exchangeCount}/${st.maxExchanges} trocas · Status: ${st.status}`,
              ...hist.map(
                (h) =>
                  `#${h.exchangeNumber}/${st.maxExchanges} [${h.senderLabel} → ${h.targetLabel}] (${h.timestamp}): ${h.message}`,
              ),
            ].join('\n')
          : `Histórico vazio (${st.exchangeCount}/${st.maxExchanges}). Execute "cycle" para iniciar.`,
      );
      return;
    }

    if (low === 'cycle' || low.startsWith('cycle ')) {
      const obj = cmd.slice('cycle'.length).trim();
      this.running.set(true);
      try {
        const res = await this.api.runMeshCycle({
          objective: obj || undefined,
          maxExchanges: 10,
          requireOnlineCheck: true,
          resetFirst: true,
        });
        this.meshNodes.set(res.nodes);
        this.conversationHistory.set(res.conversationHistory);
        this.loopState.set(res.loopState);
        this.crossBuffer.set(res.crossBuffer);
        this.applyLedgerToUi(res.ledger);
        this.push(
          res.stoppedByRule ? 'warn' : 'ok',
          [
            `CICLO ${res.roundId} :: ${res.loopState.exchangeCount}/${res.loopState.maxExchanges} trocas (${res.loopState.status})`,
            res.summary,
            ...res.conversationHistory.map(
              (h) => `#${h.exchangeNumber} ${h.senderLabel} → ${h.targetLabel}: ${h.message}`,
            ),
          ].join('\n'),
        );
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Erro ao executar ciclo 3-IAs.',
        );
      } finally {
        this.running.set(false);
      }
      return;
    }

    if (low === 'env status') {
      await this.syncOfflineBasesNow();
      const env = this.envInfo();
      const integ = this.integrityInfo();
      this.push(
        'ok',
        [
          `ARQUITETURA   : Híbrida Thomas/Real · ${env?.contextInjectionProtocol ?? 'thomas-real-hybrid-v1'}`,
          `MODO ISOLADO  : ${env?.isolatedMode !== false ? 'ATIVO (Local Isolado)' : 'HÍBRIDO REDE'}`,
          `DIRETÓRIO     : ${env?.targetDirectory ?? '~/noct-00_48-local'}`,
          `ALOCAÇÃO RAM  : ${env?.memoryPoolMb ?? 512} MB (cache latência zero: ${env?.zeroLatencyCacheEnabled !== false ? 'ON' : 'OFF'})`,
          `MEMÓRIA SYNC  : ${env?.syncedLiveMemoryCount ?? 0}/${this.memory().length} registros`,
          `SHA COMBINADO : ${integ?.combinedSha256 ?? 'pendente'} (${integ?.valid ? 'ÍNTEGRO' : 'VERIFICAR'})`,
        ].join('\n'),
      );
      return;
    }

    if (low === 'verify db') {
      try {
        const res = await this.api.verifyOfflineIntegrity();
        this.offlineBases.set(res.state);
        this.push(
          res.integrity.valid ? 'ok' : 'err',
          [
            `INTEGRIDADE BASES THOMAS/REAL :: ${res.integrity.valid ? 'ÍNTEGRA (OK)' : 'CORROMPIDA'}`,
            `Base Thomas (${res.integrity.thomasCount}) : SHA-256 ${res.integrity.thomasSha256}`,
            `Base Real   (${res.integrity.realCount}) : SHA-256 ${res.integrity.realSha256}`,
            `SHA Combinado   : ${res.integrity.combinedSha256}`,
            `Verificado em   : ${res.integrity.verifiedAt}`,
          ].join('\n'),
        );
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Falha na checagem SHA-256.',
        );
      }
      return;
    }

    if (low === 'sync mem') {
      try {
        const res = await this.api.syncLiveMemory(this.memory());
        this.offlineBases.set(res.state);
        this.push(
          'ok',
          `Memória Viva sincronizada no motor local isolado: ${res.syncedCount} registro(s) · SHA ${res.integrity.combinedSha256}`,
        );
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Erro ao sincronizar memória viva.',
        );
      }
      return;
    }

    if (low === 'ws status') {
      try {
        const res = await this.api.fetchCrossBuffer();
        this.crossBuffer.set(res.crossBuffer);
        this.connectedPeers.set(res.connectedPeers);
      } catch {
        // Use current cached signals
      }
      const peersTxt =
        this.connectedPeers().length > 0
          ? this.connectedPeers()
              .map((p) => `  - ${p.nodeLabel} [${p.kind}]`)
              .join('\n')
          : '  (nenhum peer externo conectado neste momento)';
      this.push(
        'ok',
        [
          `ENDPOINT WS   : /api/mesh/ws (${this.wsStatus().toUpperCase()})`,
          `PEERS ATIVOS  : ${this.connectedPeers().length}`,
          peersTxt,
          `BUFFER CRUZADO: ${this.crossBuffer().length} mensagens`,
          `ANCORA PERSONA: ${LOCKED_IDENTITY_ANCHOR}`,
          `FILTRO ESTILO : ${LOCKED_STYLE_FILTER}`,
        ].join('\n'),
      );
      return;
    }

    if (low === 'buffer') {
      try {
        const res = await this.api.fetchCrossBuffer();
        this.crossBuffer.set(res.crossBuffer);
      } catch {
        // Fallback to local signal
      }
      const items = this.crossBuffer().slice(-10);
      this.push(
        items.length > 0 ? 'ok' : 'info',
        items.length > 0
          ? items
              .map(
                (i) =>
                  `#${i.seq} [${i.eventType}] ${i.nodeLabel} (${i.timestamp}): ${i.message}`,
              )
              .join('\n')
          : 'Buffer cruzado vazio no momento.',
      );
      return;
    }

    if (
      low === 'base' ||
      low.startsWith('base ') ||
      low === '!thomas' ||
      low.startsWith('!thomas ') ||
      low === '!real' ||
      low.startsWith('!real ')
    ) {
      let baseFilter: OfflineContextBaseId | undefined;
      let queryTerm = '';
      if (low.startsWith('!thomas')) {
        baseFilter = 'Thomas';
        queryTerm = cmd.slice('!thomas'.length).trim();
      } else if (low.startsWith('!real')) {
        baseFilter = 'Real';
        queryTerm = cmd.slice('!real'.length).trim();
      } else {
        const rawArg = cmd.slice('base'.length).trim();
        if (rawArg.toLowerCase() === 'thomas') {
          baseFilter = 'Thomas';
        } else if (rawArg.toLowerCase() === 'real') {
          baseFilter = 'Real';
        } else {
          queryTerm = rawArg;
        }
      }
      const {results, latencyMs} = await this.api.queryOfflineBases(queryTerm, baseFilter);
      this.push(
        results.length > 0 ? 'ok' : 'warn',
        results.length > 0
          ? results
              .map((r) => `[${r.base} · ${r.key}] (${latencyMs}ms)\n${r.content}`)
              .join('\n\n')
          : 'não sei — nenhum registro encontrado nas bases offline Thomas/Real.',
      );
      return;
    }

    if (low === 'keys') {
      this.openKeysMaintenance.emit();
      this.push('info', 'Janela de Manutenção de Chaves & Nós aberta.');
      return;
    }

    if (low === 'ctrl') {
      this.activeSubTab.set('control');
      this.push('info', 'Aba Controle Total da IA ativada.');
      return;
    }

    if (low === 'status') {
      const cfg = this.config();
      const ctrl = normalizeAiControl(cfg.aiControl);
      const h = this.serverHealth();
      this.push(
        'ok',
        [
          `OPERADOR      : ${cfg.personaName} (perfil: ${cfg.profile})`,
          `IDENTIDADE    : ${LOCKED_IDENTITY_ANCHOR} | ${LOCKED_STYLE_FILTER}`,
          `REDE          : ${this.pwa.isOnline() ? 'ONLINE' : 'OFFLINE LOCAL'} | WS ${this.wsStatus().toUpperCase()}`,
          `BASES OFFLINE : Thomas (${this.thomasCount()}) + Real (${this.realCount()}) · auto-checagem ${ctrl.selfFactCheck ? 'ON' : 'OFF'}`,
          `SERVICE WORKER: ${this.pwa.swRegistered() ? 'REGISTRADO (/service-worker.js)' : 'PENDENTE'}`,
          `MEMÓRIA VIVA  : ${this.memory().length}/500 (janela ativa: ${ctrl.contextWindow})`,
          `CONTROLE IA   : temp=${ctrl.temperature} | tokens=${ctrl.maxOutputTokens} | linhas=${ctrl.responseMaxLines || 'livre'} | depth=${ctrl.thinkingDepth}`,
          `MODO 3S       : ${cfg.fastFallback ? 'ATIVO (3000ms máx/modelo)' : 'DESATIVADO'}`,
          `KEY 8.8       : ${h?.key88DedicatedConfigured ? 'DEDICADA (GEMINI_KEY_8_8)' : h?.key88Ready ? 'PRONTO (SECRETS)' : 'INDISPONÍVEL'}`,
        ].join('\n'),
      );
      return;
    }

    if (low === 'mesh status') {
      this.running.set(true);
      try {
        const state = await this.api.fetchMeshState();
        this.meshNodes.set(state.nodes);
        if (Array.isArray(state.crossBuffer)) this.crossBuffer.set(state.crossBuffer);
        if (Array.isArray(state.connectedPeers)) this.connectedPeers.set(state.connectedPeers);
        this.applyLedgerToUi(state.ledger);
        const lines = state.nodes.map(
          (n) =>
            `• ${n.label} [${(n.status || 'standby').toUpperCase()}] :: ${n.endpointUrl || 'interno'} (${n.model})`,
        );
        lines.push(`WS /api/mesh/ws : ${state.connectedPeers.length} peer(s) | buffer ${state.crossBuffer.length} msg(s)`);
        lines.push(
          `PROGRESSO EM PÉ v${state.ledger.version} [${state.ledger.status}] :: ${state.ledger.activeObjective}`,
        );
        lines.push(`PRÓXIMO PASSO   : ${state.ledger.nextStep}`);
        lines.push(`CHECKSUM SHA    : ${state.ledger.checksum}`);
        this.push('ok', lines.join('\n'));
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Erro ao consultar malha.',
        );
      } finally {
        this.running.set(false);
      }
      return;
    }

    if (low === 'mesh ping') {
      this.running.set(true);
      try {
        const res = await this.api.pingMeshNodes();
        this.meshNodes.set(res.nodes);
        const lines = res.nodes.map(
          (n) =>
            `• ${n.label}: ${(n.status || 'offline').toUpperCase()} (${n.lastLatencyMs ?? 0}ms)${n.lastError ? ' — ' + n.lastError : ''}`,
        );
        this.push('ok', lines.join('\n'));
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Erro ao testar nós.',
        );
      } finally {
        this.running.set(false);
      }
      return;
    }

    if (low === 'mesh align' || low.startsWith('mesh align ')) {
      const obj = cmd.slice('mesh align'.length).trim();
      this.running.set(true);
      try {
        const res = await this.api.alignMeshNodes(obj || undefined);
        this.meshTurns.set(res.turns);
        if (Array.isArray(res.crossBuffer)) this.crossBuffer.set(res.crossBuffer);
        this.applyLedgerToUi(res.ledger);
        this.push(
          'ok',
          [
            `ALINHAMENTO ${res.roundId} (${res.alignedStatus.toUpperCase()})`,
            res.summary,
            `---`,
            `PROGRESSO EM PÉ v${res.ledger.version} (SHA ${res.ledger.checksum})`,
            `PRÓXIMO PASSO: ${res.ledger.nextStep}`,
          ].join('\n\n'),
        );
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Erro no alinhamento 3-IAs.',
        );
      } finally {
        this.running.set(false);
      }
      return;
    }

    if (low === 'mem stats') {
      const mem = this.memory();
      const faixaCount = mem.filter((m) => m.role === 'faixa').length;
      const lunaCount = mem.filter((m) => m.role === 'luna').length;
      this.push(
        'info',
        `Memória Viva: ${mem.length}/500 registros (Operador: ${faixaCount} | NOCT: ${lunaCount})`,
      );
      return;
    }

    if (low === 'mem clear') {
      this.clearMemory.emit();
      this.push('warn', 'Memória viva local limpa com sucesso.');
      return;
    }

    if (low === 'backup' || low === '!backup') {
      this.exportBackup.emit();
      this.push('ok', `Backup JSON exportado (${this.memory().length} registros).`);
      return;
    }

    if (low === 'download') {
      this.openPwaInstall.emit();
      this.push('info', 'Central de downloads e instalador aberta.');
      return;
    }

    if (low === 'key88') {
      this.running.set(true);
      try {
        const res = await this.api.refreshKey88();
        if (res.verified) {
          this.refreshKey88.emit();
          this.push(
            'ok',
            `KEY 8.8 VALIDADA :: ${res.key88DedicatedConfigured ? 'GEMINI_KEY_8_8 (Dedicada)' : 'GEMINI_API_KEY'} · modelo ${res.model ?? 'gemini-4-hydrogen'} · ${res.latencyMs ?? 0}ms`,
          );
        } else {
          this.push('err', `Falha Key 8.8: ${res.error || 'verifique o servidor.'}`);
        }
      } finally {
        this.running.set(false);
      }
      return;
    }

    if (low === 'cert') {
      this.running.set(true);
      try {
        const cert = await this.api.issueCertificate({
          ownerName: this.config().personaName || 'Faixa',
          ownerEmail: 'sasamariaoliveira4@gmail.com',
        });
        this.push(
          'ok',
          [
            `CERTIFICADO DE PROPRIEDADE :: ${cert.certificateId}`,
            `Titular     : ${cert.ownerName} (${cert.ownerEmail})`,
            `Pacto       : ${cert.loyaltyPact} · Protocolo ${cert.protocol}`,
            `SHA-256     : ${cert.sha256Fingerprint}`,
            `Algoritmo   : ${cert.algorithm}`,
            'Use o botão "Certificado" acima para baixar o arquivo oficial (.html/.json).',
          ].join('\n'),
        );
      } catch (err) {
        this.push(
          'err',
          err instanceof Error ? err.message : 'Erro ao emitir certificado.',
        );
      } finally {
        this.running.set(false);
      }
      return;
    }

    // AI execution from terminal
    if (!this.pwa.isOnline()) {
      this.push(
        'warn',
        'Dispositivo offline. Use comandos locais (help, status, mem stats, backup, clear) ou reconecte para consultar a IA.',
      );
      return;
    }

    this.running.set(true);
    try {
      const cfg = this.config();
      let mode: 'normal' | 'key88' | 'winvsred' | 'code' | 'estrategia' =
        cfg.specialKey88Mode ? 'key88' : 'normal';
      let cleanPrompt = cmd;
      if (low.startsWith('!key88 ')) {
        mode = 'key88';
        cleanPrompt = cmd.slice(7).trim();
      } else if (low.startsWith('!winvsred ')) {
        mode = 'winvsred';
        cleanPrompt = cmd.slice(10).trim();
      } else if (low.startsWith('!codigo ')) {
        mode = 'code';
        cleanPrompt = cmd.slice(8).trim();
      } else if (low.startsWith('!estrategia ')) {
        mode = 'estrategia';
        cleanPrompt = cmd.slice(12).trim();
      } else if (cmd.startsWith('!')) {
        cleanPrompt = cmd.slice(1).trim();
      }

      const res = await this.api.sendThink({
        prompt: cleanPrompt,
        memory: this.memory(),
        mode,
        models: cfg.models,
        fastFallback: cfg.fastFallback,
        specialKey88: Boolean(cfg.specialKey88Mode || mode === 'key88'),
        profile: cfg.profile,
        personaName: cfg.personaName,
        attachments: [],
        aiControl: cfg.aiControl,
      });

      const injMeta = res.contextInjection
        ? ` · inj ${res.contextInjection.basesHitCount}h/${res.contextInjection.latencyMs}ms · sha ${res.contextInjection.integritySha256}`
        : '';
      this.push(
        'info',
        res.answer,
        `[${res.model} · ${res.keySlot ?? 'standard'}${res.fallback ? ' · transferência 3s' : ''} · ${res.latencyMs ?? 0}ms${injMeta}]`,
      );
    } catch (err) {
      this.push(
        'err',
        err instanceof Error ? err.message : 'Erro ao executar no núcleo NOCT.',
      );
    } finally {
      this.running.set(false);
    }
  }
}
