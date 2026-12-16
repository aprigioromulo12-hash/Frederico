import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendCrossBufferMessage,
  appendMeshConversationMessage,
  buildZeroDepsMeshPeerScript,
  clearCrossBuffer,
  clearMeshConversationHistory,
  computeLedgerChecksum,
  DEFAULT_MAX_MESH_EXCHANGES,
  getCrossBuffer,
  getKeyMaintenanceState,
  getMeshConversationHistory,
  getMeshLoopState,
  getMeshRuntimeState,
  isMeshCycleStopRequested,
  normalizeEndpointUrl,
  requestMeshCycleStop,
  resetMeshCycleCounter,
  updateKeyMaintenanceState,
  updateMeshLoopState,
  updateMeshNodes,
  updateMeshProgressLedger,
} from './mesh-coordinator';

test('computeLedgerChecksum generates deterministic 16-char sha256 digest', () => {
  const base = {
    project: 'NOCT V12',
    version: 1,
    status: 'aligned' as const,
    activeObjective: 'Alinhar 3 IAs',
    decisions: ['D1'],
    openTasks: ['T1'],
    nextStep: 'Rodar ping',
    updatedAt: '2026-11-29T06:00:00.000Z',
  };
  const h1 = computeLedgerChecksum(base);
  const h2 = computeLedgerChecksum({...base});
  assert.equal(h1.length, 16);
  assert.equal(h1, h2);
});

test('updateKeyMaintenanceState persists routingPolicy and disabledSlots safely', () => {
  const initial = getKeyMaintenanceState();
  const updated = updateKeyMaintenanceState({
    routingPolicy: 'force-key88',
    disabledSlots: ['falai'],
  });
  assert.equal(updated.routingPolicy, 'force-key88');
  assert.deepEqual(updated.disabledSlots, ['falai']);

  // Restore cleanly
  updateKeyMaintenanceState({
    routingPolicy: initial.routingPolicy,
    disabledSlots: initial.disabledSlots,
  });
});

test('updateMeshNodes validates endpoint URLs and updates node-ip config', () => {
  assert.throws(() => normalizeEndpointUrl('ftp://invalid-scheme'));
  assert.equal(normalizeEndpointUrl(''), '');

  const nodes = updateMeshNodes([
    {
      id: 'node-ip',
      endpointUrl: 'http://192.168.1.50:3088/api/mesh/receive',
      enabled: true,
      timeoutMs: 5000,
    },
  ]);
  const ipNode = nodes.find((n) => n.id === 'node-ip');
  assert.ok(ipNode);
  assert.equal(ipNode.endpointUrl, 'http://192.168.1.50:3088/api/mesh/receive');
  assert.equal(ipNode.enabled, true);

  // Restore blank URL so test environment stays clean
  updateMeshNodes([{id: 'node-ip', endpointUrl: '', enabled: false}]);
});

test('updateMeshProgressLedger increments version and tracks transcript turns', () => {
  const before = getMeshRuntimeState().ledger;
  const next = updateMeshProgressLedger(
    {
      status: 'aligned',
      activeObjective: 'Sincronia Local + IP + Cloud',
      nextStep: 'Continuar testes',
    },
    [
      {
        nodeId: 'node-local',
        nodeLabel: 'IA 1 · Local',
        kind: 'local',
        status: 'ok',
        latencyMs: 12,
        model: 'gemma3:4b',
        message: 'Alinhado',
        timestamp: '06:50',
      },
    ],
  );
  assert.equal(next.version, before.version + 1);
  assert.equal(next.status, 'aligned');
  assert.equal(next.checksum.length, 16);
});

test('buildZeroDepsMeshPeerScript emits valid standalone Node server + WS client without hardcoded secrets', () => {
  const script = buildZeroDepsMeshPeerScript({
    kind: 'ip',
    port: 3088,
    ownerName: 'Faixa',
    defaultModel: 'gemma3:4b',
    hubOrigin: 'http://localhost:3000',
  });
  assert.match(script, /createServer/);
  assert.match(script, /\/api\/mesh\/receive/);
  assert.match(script, /\/api\/mesh\/ws/);
  assert.match(script, /Identidade 00_40/);
  assert.match(script, /Direto, Rio de Janeiro, Sem IA/);
  assert.match(script, /process\.env\.MESH_SHARED_TOKEN/);
  assert.doesNotMatch(script, /AIzaSy/);
});

test('appendCrossBufferMessage appends monotonically and deduplicates by id', () => {
  const backup = getCrossBuffer();
  clearCrossBuffer();

  const first = appendCrossBufferMessage({
    id: 'msg-idempotent-1',
    nodeId: 'node-local',
    nodeLabel: 'IA 1 · Local',
    kind: 'local',
    eventType: 'task:align',
    objective: 'Alinhar 3 IAs',
    message: 'Checkpoint inicial recebido.',
  });
  assert.equal(first.added, true);
  assert.equal(first.buffer.length, 1);

  const dup = appendCrossBufferMessage({
    id: 'msg-idempotent-1',
    nodeId: 'node-local',
    nodeLabel: 'IA 1 · Local',
    kind: 'local',
    eventType: 'task:align',
    message: 'Duplicata ignorada',
  });
  assert.equal(dup.added, false);
  assert.equal(dup.buffer.length, 1);

  clearCrossBuffer();
  for (const prev of backup) {
    appendCrossBufferMessage({
      id: prev.id,
      nodeId: prev.nodeId,
      nodeLabel: prev.nodeLabel,
      kind: prev.kind,
      eventType: prev.eventType,
      objective: prev.objective,
      message: prev.message,
    });
  }
});

test('loop counter enforces auto-stop at 10 exchanges, saves conversation history, and resets cleanly', () => {
  assert.equal(DEFAULT_MAX_MESH_EXCHANGES, 10);
  clearMeshConversationHistory();

  const running = updateMeshLoopState({
    status: 'running',
    exchangeCount: 9,
    maxExchanges: 10,
    roundCount: 2,
  });
  assert.equal(running.status, 'running');
  assert.equal(running.exchangeCount, 9);

  // Hitting 10 while running must flip immediately to stopped_max_limit
  const autoStopped = updateMeshLoopState({
    status: 'running',
    exchangeCount: 10,
    roundCount: 3,
  });
  assert.equal(autoStopped.status, 'stopped_max_limit');
  assert.equal(autoStopped.exchangeCount, 10);
  assert.match(autoStopped.stopReason || '', /10/);

  const history = appendMeshConversationMessage({
    exchangeNumber: 1,
    roundNumber: 1,
    senderId: 'hub-coordinator',
    senderLabel: 'Coordenador',
    targetId: 'node-local',
    targetLabel: 'IA 1 · Local',
    kind: 'local',
    status: 'ok',
    model: 'gemma3:4b',
    latencyMs: 35,
    message: 'Troca de teste gravada.',
  });
  assert.equal(history.length, 1);
  assert.equal(getMeshConversationHistory()[0].message, 'Troca de teste gravada.');

  const stoppedManual = requestMeshCycleStop();
  assert.equal(stoppedManual.status, 'stopped_manual');
  assert.equal(isMeshCycleStopRequested(), true);

  const reset = resetMeshCycleCounter(10);
  assert.equal(reset.exchangeCount, 0);
  assert.equal(reset.status, 'idle');
  assert.equal(isMeshCycleStopRequested(), false);
  assert.equal(getMeshLoopState().exchangeCount, 0);

  clearMeshConversationHistory();
});
