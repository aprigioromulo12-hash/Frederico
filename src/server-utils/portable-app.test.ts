import assert from 'node:assert/strict';
import test from 'node:test';
import {buildPortableHtmlApp} from './portable-app';

test('portable Android app can request grounded web search and avoids localhost defaults', () => {
  const html = buildPortableHtmlApp('http://localhost:3000');

  assert.match(html, /button id="bLuma"/);
  assert.match(html, /!buscar <tema>/);
  assert.match(html, /webSearch: true/);
  assert.match(html, /const DEFAULT_ORIGIN = ""/);
});

test('portable app keeps a hosted server as its default API origin', () => {
  const html = buildPortableHtmlApp('https://odominio.example/');

  assert.match(html, /const DEFAULT_ORIGIN = "https:\/\/odominio\.example"/);
});
