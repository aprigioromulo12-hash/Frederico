import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import * as d3 from 'd3';
import type {ApiTelemetryRecord} from '../../models/noct.types';
import {summarizeTelemetry} from '../../utils/noct-logic';

@Component({
  selector: 'app-api-telemetry-charts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="space-y-4 text-xs text-[#e0f8e9]">
      <!-- Header & Clear Action -->
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <h3 class="font-display text-sm font-semibold text-[#00ff66]">
            Telemetria D3.js · Uso da API
          </h3>
          <p class="text-[11px] text-[#88b398]">
            Latência real, tokens consumidos e distribuição por modelo nas últimas {{ records().length }}/100 chamadas.
          </p>
        </div>

        @if (records().length > 0) {
          <button
            type="button"
            (click)="clearTelemetry.emit()"
            aria-label="Limpar histórico de telemetria da API"
            class="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#1a2c22] bg-[#070a0e] px-2.5 py-1.5 text-[11px] text-[#88b398] hover:border-[#ff007f]/60 hover:text-[#ff70b8] transition-colors cursor-pointer"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-none">delete_sweep</mat-icon>
            <span>Limpar Histórico</span>
          </button>
        }
      </div>

      <!-- KPI Summary Strip -->
      <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
            Requisições
          </div>
          <div class="mt-1 font-mono-tech text-lg font-bold text-[#e0f8e9] tabular-nums">
            {{ summary().totalRequests }}
          </div>
          <div class="text-[10px] text-[#00ff66]">
            {{ summary().successRate }}% sucesso · <span class="text-[#00e5ff]">{{ summary().key88Count }} Key 8.8</span>
          </div>
        </div>

        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
            Latência Média
          </div>
          <div class="mt-1 font-mono-tech text-lg font-bold text-[#00ff66] tabular-nums">
            {{ summary().avgLatencyMs }} ms
          </div>
          <div class="text-[10px] text-[#88b398] tabular-nums">
            P95: {{ summary().p95LatencyMs }} ms
          </div>
        </div>

        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
            Tokens Totais
          </div>
          <div class="mt-1 font-mono-tech text-lg font-bold text-[#ff70b8] tabular-nums">
            {{ summary().totalTokens }}
          </div>
          <div class="text-[10px] text-[#88b398] tabular-nums">
            In {{ summary().totalPromptTokens }} · Out {{ summary().totalOutputTokens }}
          </div>
        </div>

        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="text-[10px] uppercase tracking-wider text-[#88b398]">
            Modelos Usados
          </div>
          <div class="mt-1 font-mono-tech text-lg font-bold text-[#ffaa00] tabular-nums">
            {{ summary().byModel.length }}
          </div>
          <div class="text-[10px] text-[#88b398] truncate">
            {{ summary().byModel[0]?.model || 'Nenhum' }}
          </div>
        </div>
      </div>

      @if (records().length === 0) {
        <div
          class="rounded-md border border-dashed border-[#1a2c22] bg-[#070a0e] p-6 text-center space-y-2"
        >
          <mat-icon class="!text-2xl text-[#00ff66]">query_stats</mat-icon>
          <p class="font-semibold text-[#e0f8e9]">
            Nenhuma chamada à API registrada ainda
          </p>
          <p class="text-[11px] leading-relaxed text-[#88b398]">
            Envie uma mensagem no terminal (ex: <code class="text-[#00ff66]">!oi luna</code>) ou clique em
            <strong>Testar Voz</strong> na aba Geral para visualizar os gráficos D3.js de latência, tokens e uso por modelo.
          </p>
        </div>
      } @else {
        <!-- Interactive Selected Point Readout -->
        @if (activeRecord(); as active) {
          <div
            class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#00ff66]/35 bg-[#070a0e] px-3 py-2 text-[11px]"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold text-[#00ff66]">{{ active.endpoint.toUpperCase() }}</span>
              @if (active.keySlot === 'key-8.8') {
                <span class="font-semibold text-[#00e5ff]">[Key 8.8]</span>
              }
              <span class="text-[#88b398]">· {{ active.model }}</span>
              <span class="text-[#88b398]">· {{ active.label }}</span>
            </div>
            <div class="flex items-center gap-3 font-mono-tech tabular-nums">
              <span class="text-[#e0f8e9]">{{ active.latencyMs }} ms</span>
              <span class="text-[#00ff66]">In: {{ active.promptTokens }}</span>
              <span class="text-[#ff70b8]">Out: {{ active.candidatesTokens }}</span>
              <span [class]="active.success ? 'text-[#00ff66]' : 'text-[#ff5555]'">
                {{ active.success ? 'OK' : 'ERRO' }}
              </span>
            </div>
          </div>
        }

        <!-- Chart 1: Response Latency (ms) -->
        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="mb-2 flex items-center justify-between">
            <span class="font-semibold text-[#e0f8e9]">
              Latência de Resposta (ms)
            </span>
            <span class="text-[10px] text-[#ffaa00]">
              Linha tracejada = média ({{ summary().avgLatencyMs }} ms)
            </span>
          </div>
          <div #latencyHost class="w-full overflow-hidden"></div>
        </div>

        <!-- Chart 2: Token Consumption History (Stacked) -->
        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-[#e0f8e9]">
              Histórico de Tokens Consumidos (últimas 20 chamadas)
            </span>
            <div class="flex items-center gap-3 text-[10px]">
              <span class="inline-flex items-center gap-1 text-[#00ff66]">
                <span class="inline-block h-2 w-2 rounded-xs bg-[#00ff66]"></span>
                Prompt (Entrada)
              </span>
              <span class="inline-flex items-center gap-1 text-[#ff70b8]">
                <span class="inline-block h-2 w-2 rounded-xs bg-[#ff007f]"></span>
                Resposta (Saída)
              </span>
            </div>
          </div>
          <div #tokensHost class="w-full overflow-hidden"></div>
        </div>

        <!-- Chart 3: API Usage by Model -->
        <div class="rounded-md border border-[#1a2c22] bg-[#070a0e] p-3">
          <div class="mb-2 flex items-center justify-between">
            <span class="font-semibold text-[#e0f8e9]">
              Uso da API por Modelo
            </span>
            <span class="text-[10px] text-[#88b398]">
              Requisições · Tokens · Latência média
            </span>
          </div>
          <div #modelsHost class="w-full overflow-hidden"></div>
        </div>
      }
    </div>
  `,
})
export class ApiTelemetryCharts {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly records = input.required<ApiTelemetryRecord[]>();
  readonly clearTelemetry = output<void>();

  private readonly latencyHostRef = viewChild<ElementRef<HTMLDivElement>>('latencyHost');
  private readonly tokensHostRef = viewChild<ElementRef<HTMLDivElement>>('tokensHost');
  private readonly modelsHostRef = viewChild<ElementRef<HTMLDivElement>>('modelsHost');

  protected readonly summary = computed(() => summarizeTelemetry(this.records()));
  protected readonly activeRecord = signal<ApiTelemetryRecord | null>(null);

  constructor() {
    effect(() => {
      const list = this.records();
      if (!this.isBrowser) return;

      const latEl = this.latencyHostRef()?.nativeElement;
      const tokEl = this.tokensHostRef()?.nativeElement;
      const modEl = this.modelsHostRef()?.nativeElement;

      if (list.length === 0) {
        this.activeRecord.set(null);
        return;
      }

      if (!this.activeRecord() || !list.some((r) => r.id === this.activeRecord()?.id)) {
        this.activeRecord.set(list[list.length - 1]);
      }

      if (latEl) this.renderLatencyChart(latEl, list);
      if (tokEl) this.renderTokensChart(tokEl, list.slice(-20));
      if (modEl) this.renderModelsChart(modEl, this.summary().byModel);
    });
  }

  private renderLatencyChart(
    host: HTMLElement,
    records: ApiTelemetryRecord[],
  ): void {
    const container = d3.select(host);
    container.selectAll('*').remove();

    const width = 560;
    const height = 165;
    const margin = {top: 14, right: 30, bottom: 26, left: 48};
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = container
      .append('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('role', 'img')
      .attr('aria-label', 'Gráfico D3 de latência de resposta em milissegundos')
      .style('display', 'block');

    const defs = svg.append('defs');
    const grad = defs
      .append('linearGradient')
      .attr('id', 'noct-latency-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#00ff66').attr('stop-opacity', 0.28);
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#00ff66').attr('stop-opacity', 0.02);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleLinear()
      .domain([0, Math.max(1, records.length - 1)])
      .range([0, innerW]);

    const maxLat = Math.max(100, d3.max(records, (d) => d.latencyMs) ?? 500);
    const y = d3.scaleLinear().domain([0, maxLat * 1.15]).nice().range([innerH, 0]);

    // Grid lines
    g.append('g')
      .call(d3.axisLeft(y).ticks(4).tickSize(-innerW).tickFormat(() => ''))
      .selectAll('line')
      .attr('stroke', '#1a2c22')
      .attr('stroke-dasharray', '2,2');
    g.select('.domain').remove();

    // Y Axis
    const yAxis = g.append('g').call(d3.axisLeft(y).ticks(4));
    yAxis.selectAll('text').attr('fill', '#88b398').attr('font-size', '9px');
    yAxis.selectAll('line,path').attr('stroke', '#1a2c22');

    // X Axis (first, middle, last labels)
    const xTicks =
      records.length <= 4
        ? records.map((_, i) => i)
        : [0, Math.floor((records.length - 1) / 2), records.length - 1];
    const xAxis = g
      .append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(
        d3
          .axisBottom(x)
          .tickValues(xTicks)
          .tickFormat((idx) => records[Number(idx)]?.label ?? ''),
      );
    xAxis.selectAll('text').attr('fill', '#88b398').attr('font-size', '9px');
    xAxis.selectAll('line,path').attr('stroke', '#1a2c22');

    // Area + Line
    const areaGen = d3
      .area<ApiTelemetryRecord>()
      .x((_, i) => (records.length === 1 ? innerW / 2 : x(i)))
      .y0(innerH)
      .y1((d) => y(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<ApiTelemetryRecord>()
      .x((_, i) => (records.length === 1 ? innerW / 2 : x(i)))
      .y((d) => y(d.latencyMs))
      .curve(d3.curveMonotoneX);

    if (records.length > 1) {
      g.append('path')
        .datum(records)
        .attr('fill', 'url(#noct-latency-grad)')
        .attr('d', areaGen);

      g.append('path')
        .datum(records)
        .attr('fill', 'none')
        .attr('stroke', '#00ff66')
        .attr('stroke-width', 2)
        .attr('d', lineGen);
    }

    // Average line
    const avgY = y(this.summary().avgLatencyMs);
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', avgY)
      .attr('y2', avgY)
      .attr('stroke', '#ffaa00')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '4,4');

    // Interactive Data Points
    g.selectAll('circle.metric-dot')
      .data(records)
      .join('circle')
      .attr('class', 'metric-dot')
      .attr('cx', (_, i) => (records.length === 1 ? innerW / 2 : x(i)))
      .attr('cy', (d) => y(d.latencyMs))
      .attr('r', 4)
      .attr('fill', (d) =>
        !d.success ? '#ff5555' : d.fallback ? '#ffaa00' : '#00ff66',
      )
      .attr('stroke', '#070a0e')
      .attr('stroke-width', 1.5)
      .style('cursor', 'pointer')
      .on('mouseenter', (_evt, d) => this.activeRecord.set(d))
      .on('click', (_evt, d) => this.activeRecord.set(d));
  }

  private renderTokensChart(
    host: HTMLElement,
    records: ApiTelemetryRecord[],
  ): void {
    const container = d3.select(host);
    container.selectAll('*').remove();

    const width = 560;
    const height = 165;
    const margin = {top: 12, right: 30, bottom: 26, left: 48};
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = container
      .append('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('role', 'img')
      .attr('aria-label', 'Gráfico D3 de histórico de tokens consumidos')
      .style('display', 'block');

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleBand()
      .domain(records.map((r) => r.id))
      .range([0, innerW])
      .padding(0.28);

    const maxTok = Math.max(
      10,
      d3.max(records, (d) =>
        Math.max(d.totalTokens, d.promptTokens + d.candidatesTokens),
      ) ?? 100,
    );
    const y = d3.scaleLinear().domain([0, maxTok * 1.15]).nice().range([innerH, 0]);

    g.append('g')
      .call(d3.axisLeft(y).ticks(4).tickSize(-innerW).tickFormat(() => ''))
      .selectAll('line')
      .attr('stroke', '#1a2c22')
      .attr('stroke-dasharray', '2,2');
    g.select('.domain').remove();

    const yAxis = g.append('g').call(d3.axisLeft(y).ticks(4));
    yAxis.selectAll('text').attr('fill', '#88b398').attr('font-size', '9px');
    yAxis.selectAll('line,path').attr('stroke', '#1a2c22');

    const xAxis = g
      .append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(
        d3
          .axisBottom(x)
          .tickValues(
            records
              .filter((_, i) => i === 0 || i === records.length - 1 || i % 4 === 0)
              .map((r) => r.id),
          )
          .tickFormat((id) => records.find((r) => r.id === id)?.label ?? ''),
      );
    xAxis.selectAll('text').attr('fill', '#88b398').attr('font-size', '9px');
    xAxis.selectAll('line,path').attr('stroke', '#1a2c22');

    const stackGen = d3
      .stack<ApiTelemetryRecord>()
      .keys(['promptTokens', 'candidatesTokens']);
    const series = stackGen(records);

    const colors: Record<string, string> = {
      promptTokens: '#00ff66',
      candidatesTokens: '#ff007f',
    };

    const barWidth = Math.min(36, x.bandwidth());
    const barOffset = (x.bandwidth() - barWidth) / 2;

    const layer = g
      .selectAll('g.token-layer')
      .data(series)
      .join('g')
      .attr('class', 'token-layer')
      .attr('fill', (d) => colors[d.key] ?? '#00ff66');

    layer
      .selectAll('rect')
      .data((d) => d)
      .join('rect')
      .attr('x', (d) => (x(d.data.id) ?? 0) + barOffset)
      .attr('y', (d) => y(d[1]))
      .attr('height', (d) => Math.max(1, y(d[0]) - y(d[1])))
      .attr('width', barWidth)
      .attr('rx', 2)
      .style('cursor', 'pointer')
      .on('mouseenter', (_evt, d) => this.activeRecord.set(d.data))
      .on('click', (_evt, d) => this.activeRecord.set(d.data));
  }

  private renderModelsChart(
    host: HTMLElement,
    models: {model: string; count: number; tokens: number; avgLatencyMs: number}[],
  ): void {
    const container = d3.select(host);
    container.selectAll('*').remove();

    const width = 560;
    const barHeight = 28;
    const height = Math.max(76, models.length * barHeight + 24);
    const margin = {top: 8, right: 145, bottom: 16, left: 172};
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = container
      .append('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .attr('role', 'img')
      .attr('aria-label', 'Gráfico D3 de uso da API por modelo')
      .style('display', 'block');

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const y = d3
      .scaleBand()
      .domain(models.map((m) => m.model))
      .range([0, innerH])
      .padding(0.28);

    const maxCount = Math.max(1, d3.max(models, (m) => m.count) ?? 1);
    const x = d3.scaleLinear().domain([0, maxCount]).range([0, innerW]);

    const yAxis = g.append('g').call(
      d3
        .axisLeft(y)
        .tickSize(0)
        .tickFormat((name) =>
          name.length > 26 ? `${name.slice(0, 24)}…` : name,
        ),
    );
    yAxis
      .selectAll('text')
      .attr('fill', '#e0f8e9')
      .attr('font-size', '10px');
    yAxis.select('.domain').remove();

    g.selectAll('rect.model-bar')
      .data(models)
      .join('rect')
      .attr('class', 'model-bar')
      .attr('x', 0)
      .attr('y', (d) => y(d.model) ?? 0)
      .attr('height', y.bandwidth())
      .attr('width', (d) => Math.max(4, x(d.count)))
      .attr('fill', '#00ff66')
      .attr('fill-opacity', 0.8)
      .attr('rx', 3);

    g.selectAll('text.model-meta')
      .data(models)
      .join('text')
      .attr('class', 'model-meta')
      .attr('x', (d) => Math.max(4, x(d.count)) + 8)
      .attr('y', (d) => (y(d.model) ?? 0) + y.bandwidth() / 2 + 3.5)
      .attr('fill', '#88b398')
      .attr('font-size', '9.5px')
      .text((d) => `${d.count}x · ${d.tokens} tok · ${d.avgLatencyMs}ms`);
  }
}
