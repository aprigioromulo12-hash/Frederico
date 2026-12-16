import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteOfflineContextRecord,
  enforceNoAiFluffStyle,
  getOfflineContextState,
  queryOfflineContextBases,
  upsertOfflineContextRecord,
} from './offline-context-bases';

test('getOfflineContextState exposes Thomas & Real bases with locked 00_40 anchor and RJ style filter', () => {
  const st = getOfflineContextState();
  assert.equal(st.identityAnchor, 'Identidade 00_40');
  assert.equal(st.styleFilter, 'Direto, Rio de Janeiro, Sem IA');
  assert.equal(st.selfFactCheck, true);
  assert.ok(st.bases.Thomas.length >= 3);
  assert.ok(st.bases.Real.length >= 3);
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
