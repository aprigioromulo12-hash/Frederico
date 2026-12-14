import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLocalMigrationEntries,
  computeOfflineBasesIntegrity,
  deleteOfflineContextRecord,
  enforceNoAiFluffStyle,
  getOfflineContextState,
  getSyncedLiveMemorySnapshot,
  queryOfflineContextBases,
  syncLiveMemorySnapshot,
  updateIsolatedEnvironment,
  upsertOfflineContextRecord,
} from './offline-context-bases';

test('getOfflineContextState exposes Thomas & Real bases with locked 00_40 anchor and RJ style filter', () => {
  const st = getOfflineContextState();
  assert.equal(st.identityAnchor, 'Identidade 00_40');
  assert.equal(st.styleFilter, 'Direto, Rio de Janeiro, Sem IA');
  assert.equal(st.selfFactCheck, true);
  assert.ok(st.bases.Thomas.length >= 3);
  assert.ok(st.bases.Real.length >= 3);
  assert.ok(st.integrity?.valid);
  assert.equal(st.environment?.contextInjectionProtocol, 'thomas-real-hybrid-v1');
});

test('upsert, query and delete operate on Thomas & Real bases offline', () => {
  const created = upsertOfflineContextRecord({
    base: 'Thomas',
    key: 'Teste Sincronia Local',
    content: 'Base offline Thomas respondendo sem latência de rede.',
  });
  assert.equal(created.base, 'Thomas');

  const hits = queryOfflineContextBases('latência thomas', 'Thomas');
  assert.ok(hits.some((r) => r.id === created.id));

  const removed = deleteOfflineContextRecord(created.id);
  assert.equal(removed, true);
});

test('enforceNoAiFluffStyle strips robotic AI openers cleanly', () => {
  const cleaned = enforceNoAiFluffStyle(
    'Claro! Como uma inteligência artificial, posso te ajudar: execute o comando agora.',
  );
  assert.doesNotMatch(cleaned, /como uma inteligência artificial/i);
  assert.match(cleaned, /execute o comando agora/i);
});

test('computeOfflineBasesIntegrity & updateIsolatedEnvironment clamp memoryPoolMb and sync live memory', () => {
  const integrity = computeOfflineBasesIntegrity();
  assert.equal(integrity.valid, true);
  assert.equal(integrity.thomasSha256.length, 16);
  assert.equal(integrity.realSha256.length, 16);
  assert.equal(integrity.combinedSha256.length, 16);

  const clampedHigh = updateIsolatedEnvironment({
    memoryPoolMb: 99999,
    isolatedMode: true,
    targetDirectory: '/tmp/noct-isolated-test',
  });
  assert.equal(clampedHigh.memoryPoolMb, 8192);
  assert.equal(clampedHigh.isolatedMode, true);
  assert.equal(clampedHigh.targetDirectory, '/tmp/noct-isolated-test');

  const clampedLow = updateIsolatedEnvironment({memoryPoolMb: 32});
  assert.equal(clampedLow.memoryPoolMb, 128);

  const syncRes = syncLiveMemorySnapshot([
    {role: 'faixa', text: 'Fato confirmado 00_40', data: '12:00'},
    {role: 'luna', text: 'Anotado no cofre local.', data: '12:00'},
  ]);
  assert.equal(syncRes.syncedCount, 2);
  assert.equal(getSyncedLiveMemorySnapshot().length, 2);
});

test('buildLocalMigrationEntries packages targetDir, integrity manifest, live memory sync and isolated runner', () => {
  const entries = buildLocalMigrationEntries({
    targetDir: '/opt/noct-00_48',
    ownerName: 'Faixa',
    ownerEmail: 'sasamariaoliveira4@gmail.com',
    hubOrigin: 'http://localhost:3000',
    memoryPoolMb: 1024,
    isolatedMode: true,
  });
  const paths = entries.map((e) => e.path);
  assert.ok(paths.includes('noct-00_48-local/noct-00_48-config.json'));
  assert.ok(paths.includes('noct-00_48-local/bases/thomas.json'));
  assert.ok(paths.includes('noct-00_48-local/bases/real.json'));
  assert.ok(paths.includes('noct-00_48-local/bases/integrity-manifest.json'));
  assert.ok(paths.includes('noct-00_48-local/memory/memoria-viva-sync.json'));
  assert.ok(paths.includes('noct-00_48-local/noct-isolated-runner.mjs'));
  assert.ok(paths.includes('noct-00_48-local/noct-mesh-peer-local.mjs'));
  assert.ok(paths.includes('noct-00_48-local/install-local.sh'));

  const cfgEntry = entries.find(
    (e) => e.path === 'noct-00_48-local/noct-00_48-config.json',
  );
  assert.ok(cfgEntry);
  const cfg = JSON.parse(cfgEntry.data.toString('utf-8')) as {
    identityAnchor: string;
    styleFilter: string;
    targetDirectory: string;
    memoryPoolMb: number;
    isolatedMode: boolean;
    contextInjectionProtocol: string;
  };
  assert.equal(cfg.identityAnchor, 'Identidade 00_40');
  assert.equal(cfg.styleFilter, 'Direto, Rio de Janeiro, Sem IA');
  assert.equal(cfg.targetDirectory, '/opt/noct-00_48');
  assert.equal(cfg.memoryPoolMb, 1024);
  assert.equal(cfg.isolatedMode, true);
  assert.equal(cfg.contextInjectionProtocol, 'thomas-real-hybrid-v1');

  const runnerEntry = entries.find(
    (e) => e.path === 'noct-00_48-local/noct-isolated-runner.mjs',
  );
  assert.ok(runnerEntry);
  const runnerCode = runnerEntry.data.toString('utf-8');
  assert.match(runnerCode, /queryHybridZeroLatency/);
  assert.match(runnerCode, /thomas-real-hybrid-v1/);

  // Restore clean default environment state
  updateIsolatedEnvironment({
    memoryPoolMb: 512,
    isolatedMode: true,
    targetDirectory: '~/noct-00_48-local',
  });
});
