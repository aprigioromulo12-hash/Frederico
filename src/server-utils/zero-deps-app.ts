import type {NoctOwnershipCertificate} from './ownership-cert';
import type {ZipInputEntry} from './zip-builder';

export interface ZeroDepsAppOptions {
  appName?: string;
  serverOrigin?: string;
  ownerName?: string;
  ownerEmail?: string;
  crtDefault?: boolean;
  fast3sDefault?: boolean;
  certificate: NoctOwnershipCertificate;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonEmbed(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function buildZeroDepsStandaloneHtml(opts: ZeroDepsAppOptions): string {
  const appName = (opts.appName || 'Ødominio').trim() || 'Ødominio';
  const ownerName =
    (opts.ownerName || opts.certificate.ownerName || 'Faixa').trim() || 'Faixa';
  const ownerEmail =
    (
      opts.ownerEmail ||
      opts.certificate.ownerEmail ||
      'sasamariaoliveira4@gmail.com'
    ).trim() || 'sasamariaoliveira4@gmail.com';
  const cleanOrigin = (opts.serverOrigin || '').replace(/\/+$/, '');
  const fast3sDefault = opts.fast3sDefault !== false;

  const initialConfig = {
    appName,
    ownerName,
    ownerEmail,
    serverOrigin: cleanOrigin,
    fast3s: fast3sDefault,
    direct: true,
    win: false,
    key88: false,
    voice: false,
  };

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#070a0e" />
  <title>${escapeHtml(appName)} — App Completo Sem Dependências (00_48)</title>
  <style>
    :root {
      --bg: #070a0e;
      --surface: #0d131a;
      --surface-alt: #121b24;
      --green: #00ff66;
      --cyan: #00e5ff;
      --magenta: #ff007f;
      --amber: #ffaa00;
      --text: #e0f8e9;
      --muted: #88b398;
      --border: #1a2c22;
      --mono: ui-monospace, 'Cascadia Code', 'JetBrains Mono', 'Courier New', monospace;
      --sans: system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%;
      width: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--mono);
      overflow-x: hidden;
    }
    .shell {
      max-width: 1024px;
      height: 100dvh;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      border-left: 1px solid var(--border);
      border-right: 1px solid var(--border);
      background: var(--bg);
      min-width: 0;
    }
    header {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 15px;
      color: var(--green);
      letter-spacing: 0.4px;
    }
    .meta-inline {
      font-size: 11px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .nav-tabs, .mode-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      overflow-x: auto;
      scrollbar-width: none;
      min-width: 0;
    }
    .nav-tabs::-webkit-scrollbar, .mode-bar::-webkit-scrollbar { display: none; }
    button, a.btn {
      font-family: var(--mono);
      font-size: 12px;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
      padding: 8px 12px;
      min-height: 38px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      text-decoration: none;
      transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
    }
    button:active, a.btn:active { transform: scale(0.98); }
    button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }
    button.active-green { background: var(--green); color: #05080a; border-color: var(--green); font-weight: 700; }
    button.active-cyan { background: var(--cyan); color: #05080a; border-color: var(--cyan); font-weight: 700; }
    button.active-magenta { background: var(--magenta); color: #fff; border-color: var(--magenta); font-weight: 700; }
    button.active-amber { background: var(--amber); color: #05080a; border-color: var(--amber); font-weight: 700; }
    main {
      flex: 1;
      min-height: 0;
      min-width: 0;
      overflow-y: auto;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }
    .msg { display: flex; min-width: 0; }
    .msg.faixa { justify-content: flex-end; }
    .msg.luna, .msg.sistema { justify-content: flex-start; }
    .bubble {
      max-width: 88%;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 13px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
      background: var(--surface);
    }
    .msg.faixa .bubble { border-color: var(--magenta); }
    .msg.luna .bubble { border-color: var(--green); background: rgba(0, 255, 102, 0.05); }
    .msg.sistema .bubble { border-color: var(--amber); background: rgba(255, 170, 0, 0.06); }
    .bubble-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-size: 10px;
      color: var(--muted);
      margin-bottom: 6px;
      padding-bottom: 4px;
      border-bottom: 1px solid var(--border);
    }
    .term-box {
      flex: 1;
      min-height: 220px;
      display: flex;
      flex-direction: column;
      border: 1px solid rgba(0, 255, 102, 0.45);
      border-radius: 8px;
      background: #05080b;
      overflow: hidden;
      min-width: 0;
    }
    .term-stream {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12px;
      line-height: 1.5;
    }
    .t-line { white-space: pre-wrap; word-break: break-all; }
    .t-cmd { color: var(--cyan); font-weight: 700; }
    .t-ok { color: var(--green); }
    .t-warn { color: var(--amber); }
    .t-err { color: #ff70b8; }
    .term-quick {
      display: flex;
      gap: 6px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
      overflow-x: auto;
      scrollbar-width: none;
    }
    .term-quick button { min-height: 32px; padding: 4px 10px; font-size: 11px; color: var(--cyan); }
    .composer {
      background: var(--surface);
      border-top: 1px solid var(--border);
      padding: 10px 14px;
      display: flex;
      gap: 8px;
      align-items: center;
      min-width: 0;
    }
    .prompt-lbl {
      color: var(--green);
      font-weight: 700;
      font-size: 12px;
      max-width: 145px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-shrink: 0;
    }
    input[type="text"], input[type="url"], textarea, select {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 9px 11px;
      font-family: var(--mono);
      font-size: 13px;
      min-width: 0;
    }
    .grow-input { flex: 1; width: 0; min-width: 0; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    @media (max-width: 640px) {
      .grid-2 { grid-template-columns: 1fr; }
      .bubble { max-width: 96%; }
    }
    .mono-box {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 11px;
      word-break: break-all;
      color: var(--cyan);
    }
    label.field {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 11px;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <div class="shell">
    <header>
      <div class="topbar">
        <div class="brand">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <polyline points="4 17 10 11 4 5"></polyline>
            <line x1="12" y1="19" x2="20" y2="19"></line>
          </svg>
          <span id="brandTitle">${escapeHtml(appName)}</span>
        </div>
        <div class="meta-inline" id="statusMeta">Zero Dependências · Memória 0/500</div>
        <div class="nav-tabs" role="tablist" aria-label="Navegação principal">
          <button type="button" id="tabChat" class="active-green" role="tab">Chat</button>
          <button type="button" id="tabTerm" role="tab">Terminal</button>
          <button type="button" id="tabCert" role="tab">Certificado</button>
          <button type="button" id="tabConfig" role="tab">Memória e Config</button>
        </div>
      </div>

      <div class="mode-bar" aria-label="Modos operacionais">
        <button type="button" id="btnDirect">Direto</button>
        <button type="button" id="btnWin">Win vs Red</button>
        <button type="button" id="btnKey88">Key 8.8</button>
        <button type="button" id="btn3s">Modo 3s</button>
        <button type="button" id="btnVoice">Voz Local</button>
        <button type="button" id="btnBackup">Exportar .json</button>
      </div>
    </header>

    <main id="mainView"></main>

    <form id="composerForm" class="composer">
      <span id="promptPrefix" class="prompt-lbl"></span>
      <input
        id="mainInput"
        class="grow-input"
        type="text"
        autocomplete="off"
        spellcheck="false"
        placeholder="Digite comando (!ajuda, help, status, cert) ou mensagem..."
      />
      <button type="submit" id="btnSend" class="active-green">Enviar</button>
    </form>
  </div>

  <script>
    const EMBEDDED_CERT = ${safeJsonEmbed(opts.certificate)};
    const INITIAL_CFG = ${safeJsonEmbed(initialConfig)};
    const CFG_KEY = 'odominio_zero_deps_cfg';
    const MEM_KEY = 'odominio_zero_deps_mem';

    let cfg = INITIAL_CFG;
    try {
      const saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (saved && typeof saved === 'object') cfg = { ...INITIAL_CFG, ...saved };
    } catch {}

    let memory = [];
    try {
      const savedMem = JSON.parse(localStorage.getItem(MEM_KEY) || '[]');
      if (Array.isArray(savedMem)) memory = savedMem.slice(-500);
    } catch {}

    let activeTab = 'chat';
    let termLines = [
      { cls: 't-ok', text: 'Ødominio-SH 00_48 :: Terminal Local 100% Sem Dependências inicializado.' },
      { cls: '', text: 'Comandos offline: help | status | cert | verify | mem stats | mem clear | backup | clear | !<prompt>' }
    ];
    let cmdHistory = [];
    let histCursor = -1;
    let webCryptoVerifyState = { checked: false, valid: false, detail: 'Clique em Verificar Offline para validar com WebCrypto nativo.' };

    const mainView = document.getElementById('mainView');
    const mainInput = document.getElementById('mainInput');
    const promptPrefix = document.getElementById('promptPrefix');
    const statusMeta = document.getElementById('statusMeta');
    const composerForm = document.getElementById('composerForm');

    function saveCfg() {
      try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
      syncHeader();
    }

    function saveMem() {
      memory = memory.slice(-500);
      try { localStorage.setItem(MEM_KEY, JSON.stringify(memory)); } catch {}
      syncHeader();
    }

    function nowTime() {
      return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }

    function cleanUserSlug() {
      return String(cfg.ownerName || 'faixa').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'faixa';
    }

    function syncHeader() {
      document.getElementById('brandTitle').textContent = cfg.appName || 'Ødominio';
      const netLabel = navigator.onLine ? 'Online' : 'Offline';
      statusMeta.textContent = 'Zero Dependências · ' + netLabel + ' · Memória ' + memory.length + '/500';
      promptPrefix.textContent = activeTab === 'terminal' ? cleanUserSlug() + '@odominio:~/00_48$' : cleanUserSlug() + ':';

      document.getElementById('tabChat').className = activeTab === 'chat' ? 'active-green' : '';
      document.getElementById('tabTerm').className = activeTab === 'terminal' ? 'active-cyan' : '';
      document.getElementById('tabCert').className = activeTab === 'cert' ? 'active-magenta' : '';
      document.getElementById('tabConfig').className = activeTab === 'config' ? 'active-amber' : '';

      document.getElementById('btnDirect').className = cfg.direct ? 'active-green' : '';
      document.getElementById('btnWin').className = cfg.win ? 'active-amber' : '';
      document.getElementById('btnKey88').className = cfg.key88 ? 'active-cyan' : '';
      document.getElementById('btn3s').className = cfg.fast3s ? 'active-green' : '';
      document.getElementById('btnVoice').className = cfg.voice ? 'active-green' : '';

      composerForm.style.display = (activeTab === 'chat' || activeTab === 'terminal') ? 'flex' : 'none';
    }

    function downloadJsonFile(filename, payload) {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    function speakText(text) {
      if (!cfg.voice || !('speechSynthesis' in window) || !text) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'pt-BR';
        u.rate = 1.12;
        window.speechSynthesis.speak(u);
      } catch {}
    }

    function addMessage(role, text, persist, meta) {
      const entry = {
        id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        role,
        text,
        data: nowTime(),
        meta: meta || ''
      };
      if (persist) {
        memory.push(entry);
        saveMem();
      } else {
        memory.push(entry);
        memory = memory.slice(-500);
        syncHeader();
      }
      if (activeTab === 'chat') renderMain();
    }

    function pushTerm(cls, text) {
      termLines = termLines.slice(-160).concat([{ cls, text }]);
      if (activeTab === 'terminal') renderMain();
    }

    function pemToArrayBuffer(pem) {
      const b64 = pem.replace(/-----BEGIN PUBLIC KEY-----/g, '').replace(/-----END PUBLIC KEY-----/g, '').replace(/\\s+/g, '');
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.buffer;
    }

    function base64ToBytes(b64) {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    function derToP1363(derBytes) {
      if (derBytes.length === 64) return derBytes;
      if (derBytes[0] !== 0x30) throw new Error('Assinatura DER inválida.');
      let offset = 2;
      if (derBytes[1] & 0x80) offset = 2 + (derBytes[1] & 0x7f);
      if (derBytes[offset] !== 0x02) throw new Error('Campo R inválido.');
      const rLen = derBytes[offset + 1];
      const rBytes = derBytes.slice(offset + 2, offset + 2 + rLen);
      offset = offset + 2 + rLen;
      if (derBytes[offset] !== 0x02) throw new Error('Campo S inválido.');
      const sLen = derBytes[offset + 1];
      const sBytes = derBytes.slice(offset + 2, offset + 2 + sLen);

      const raw = new Uint8Array(64);
      const rTrim = rBytes.length > 32 ? rBytes.slice(rBytes.length - 32) : rBytes;
      const sTrim = sBytes.length > 32 ? sBytes.slice(sBytes.length - 32) : sBytes;
      raw.set(rTrim, 32 - rTrim.length);
      raw.set(sTrim, 64 - sTrim.length);
      return raw;
    }

    async function verifyCertOfflineWebCrypto() {
      try {
        if (!window.crypto || !window.crypto.subtle) {
          throw new Error('WebCrypto indisponível neste contexto (abra via HTTPS ou localhost).');
        }
        const enc = new TextEncoder().encode(EMBEDDED_CERT.canonicalPayload);
        const digestBuf = await crypto.subtle.digest('SHA-256', enc);
        const hexHash = Array.from(new Uint8Array(digestBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
        const hashMatch = hexHash === EMBEDDED_CERT.sha256Fingerprint;

        const key = await crypto.subtle.importKey(
          'spki',
          pemToArrayBuffer(EMBEDDED_CERT.publicKeyPem),
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['verify']
        );
        const rawSig = derToP1363(base64ToBytes(EMBEDDED_CERT.signatureBase64));
        const sigValid = await crypto.subtle.verify(
          { name: 'ECDSA', hash: 'SHA-256' },
          key,
          rawSig,
          enc
        );
        const allOk = hashMatch && sigValid;
        webCryptoVerifyState = {
          checked: true,
          valid: allOk,
          detail: allOk
            ? 'Assinatura ECDSA-P256 e SHA-256 verificadas localmente no navegador (100% offline).'
            : 'Falha na verificação: hashMatch=' + hashMatch + ', sigValid=' + sigValid
        };
      } catch (err) {
        webCryptoVerifyState = {
          checked: true,
          valid: false,
          detail: err && err.message ? err.message : String(err)
        };
      }
      if (activeTab === 'cert') renderMain();
      return webCryptoVerifyState;
    }

    async function callRemoteBrain(promptText, mode, fromTerminal) {
      const origin = String(cfg.serverOrigin || '').replace(/\\/+$/, '');
      if (!origin) {
        const offlineNote = 'Sem servidor cérebro configurado. Todos os comandos locais (!ajuda, help, status, cert, verify, mem stats, backup) funcionam 100% sem dependências.';
        if (fromTerminal) pushTerm('t-warn', offlineNote);
        else addMessage('sistema', offlineNote, false);
        return;
      }
      try {
        const res = await fetch(origin + '/api/think', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: promptText,
            memory: memory.slice(-30).map(m => ({ role: m.role, text: m.text, data: m.data })),
            mode,
            fastFallback: cfg.fast3s,
            specialKey88: cfg.key88 || mode === 'key88',
            personaName: cfg.ownerName || 'Faixa'
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        const answer = data.answer || '(sem resposta)';
        addMessage('luna', answer, true, (data.model || 'gemini') + (data.fallback ? ' · 3s paralelo' : ''));
        speakText(answer);
        if (fromTerminal) pushTerm('t-ok', '[' + (data.model || 'Ødominio') + '] ' + answer);
      } catch (err) {
        const msg = 'Modo local offline ativo (' + (err && err.message ? err.message : String(err)) + ').';
        if (fromTerminal) pushTerm('t-err', msg);
        else addMessage('sistema', msg, false);
      }
    }

    async function handleTerminalCommand(raw) {
      const cmd = raw.trim();
      if (!cmd) return;
      cmdHistory = cmdHistory.slice(-49).concat([cmd]);
      histCursor = -1;
      pushTerm('t-cmd', cleanUserSlug() + '@odominio:~/00_48$ ' + cmd);

      const low = cmd.toLowerCase();
      if (low === 'clear' || low === 'cls') {
        termLines = [];
        renderMain();
        return;
      }
      if (low === 'help' || low === '!ajuda') {
        pushTerm('t-ok', [
          'Comandos locais (100% offline / zero dependências):',
          '• help        Lista todos os comandos',
          '• status      Mostra estado local, memória, Modo 3s e servidor',
          '• cert        Exibe o Certificado de Propriedade 00_48',
          '• verify      Valida a assinatura ECDSA via WebCrypto no aparelho',
          '• mem stats   Quantidade de registros salvos',
          '• mem clear   Apaga memória viva local',
          '• backup      Baixa arquivo .json da memória viva',
          '• clear       Limpa a tela do terminal',
          '• !<texto>    Envia pergunta ao servidor cérebro configurado'
        ].join('\\n'));
        return;
      }
      if (low === 'status') {
        pushTerm('t-ok', [
          'APP         : ' + cfg.appName + ' (Standalone Zero Dependências)',
          'TITULAR     : ' + cfg.ownerName + ' (' + cfg.ownerEmail + ')',
          'REDE        : ' + (navigator.onLine ? 'ONLINE' : 'OFFLINE'),
          'MEMÓRIA     : ' + memory.length + '/500 registros',
          'MODO 3S     : ' + (cfg.fast3s ? 'ATIVO' : 'DESLIGADO'),
          'SERVIDOR IA : ' + (cfg.serverOrigin || '(modo local offline)')
        ].join('\\n'));
        return;
      }
      if (low === 'cert') {
        pushTerm('t-ok', [
          'CERTIFICADO :: ' + EMBEDDED_CERT.certificateId,
          'Titular     :: ' + EMBEDDED_CERT.ownerName + ' (' + EMBEDDED_CERT.ownerEmail + ')',
          'Pacto       :: ' + EMBEDDED_CERT.loyaltyPact + ' · ' + EMBEDDED_CERT.protocol,
          'SHA-256     :: ' + EMBEDDED_CERT.sha256Fingerprint,
          'Algoritmo   :: ' + EMBEDDED_CERT.algorithm
        ].join('\\n'));
        return;
      }
      if (low === 'verify') {
        const res = await verifyCertOfflineWebCrypto();
        pushTerm(res.valid ? 't-ok' : 't-err', 'VERIFICAÇÃO WEBCRYPTO: ' + (res.valid ? 'VÁLIDA' : 'INVÁLIDA') + ' — ' + res.detail);
        return;
      }
      if (low === 'mem stats') {
        pushTerm('', 'Memória Viva local: ' + memory.length + '/500 registros.');
        return;
      }
      if (low === 'mem clear') {
        memory = [];
        saveMem();
        pushTerm('t-warn', 'Memória viva zerada.');
        return;
      }
      if (low === 'backup' || low === '!backup') {
        downloadJsonFile('odominio_backup_zero_deps.json', { version: 'ODOM-ZERO-DEPS', memory });
        pushTerm('t-ok', 'Backup JSON baixado.');
        return;
      }

      let mode = cfg.win ? 'winvsred' : cfg.key88 ? 'key88' : 'normal';
      let clean = cmd;
      if (low.startsWith('!key88 ')) { mode = 'key88'; clean = cmd.slice(7).trim(); }
      else if (low.startsWith('!winvsred ')) { mode = 'winvsred'; clean = cmd.slice(10).trim(); }
      else if (cmd.startsWith('!')) { clean = cmd.slice(1).trim(); }
      await callRemoteBrain(clean, mode, true);
    }

    async function handleChatSend(raw) {
      const text = raw.trim();
      if (!text) return;
      addMessage('faixa', text, true);

      if (text === '!ajuda') {
        addMessage('sistema', 'Comandos: !ajuda | !backup | !limpar | !status | !cert | !oi <msg> | !winvsred <tema> | !key88 <pedido>', false);
        return;
      }
      if (text === '!backup') {
        downloadJsonFile('odominio_backup_zero_deps.json', { version: 'ODOM-ZERO-DEPS', memory });
        return;
      }
      if (text === '!limpar') {
        memory = [];
        saveMem();
        renderMain();
        return;
      }
      if (text === '!cert') {
        activeTab = 'cert';
        syncHeader();
        renderMain();
        return;
      }
      if (text === '!status') {
        addMessage('sistema', 'App Zero Dependências · Titular: ' + cfg.ownerName + ' · Memória: ' + memory.length + '/500 · Certificado: ' + EMBEDDED_CERT.certificateId, false);
        return;
      }

      if (!text.startsWith('!') && !cfg.direct && !cfg.win && !cfg.key88) {
        addMessage('sistema', 'Salvo na memória local. Use "!" antes da frase ou ative o botão Direto.', false);
        return;
      }

      let mode = cfg.win ? 'winvsred' : cfg.key88 ? 'key88' : 'normal';
      let clean = text;
      if (text.toLowerCase().startsWith('!winvsred ')) { mode = 'winvsred'; clean = text.slice(10).trim(); }
      else if (text.toLowerCase().startsWith('!key88 ')) { mode = 'key88'; clean = text.slice(7).trim(); }
      else if (text.startsWith('!')) { clean = text.slice(1).trim(); }
      await callRemoteBrain(clean, mode, false);
    }

    function renderMain() {
      mainView.innerHTML = '';

      if (activeTab === 'terminal') {
        const box = document.createElement('div');
        box.className = 'term-box';

        const qbar = document.createElement('div');
        qbar.className = 'term-quick';
        ['help', 'status', 'cert', 'verify', 'mem stats', 'backup', 'clear'].forEach(q => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = q;
          b.onclick = () => handleTerminalCommand(q);
          qbar.appendChild(b);
        });
        box.appendChild(qbar);

        const stream = document.createElement('div');
        stream.className = 'term-stream';
        termLines.forEach(line => {
          const d = document.createElement('div');
          d.className = 't-line ' + (line.cls || '');
          d.textContent = line.text;
          stream.appendChild(d);
        });
        box.appendChild(stream);
        mainView.appendChild(box);
        stream.scrollTop = stream.scrollHeight;
        return;
      }

      if (activeTab === 'cert') {
        const card = document.createElement('section');
        card.className = 'card';
        card.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">' +
            '<h2 style="color:var(--cyan);font-size:16px">Certificado de Propriedade da IA (00_48)</h2>' +
            '<span class="meta-inline">' + escapeText(EMBEDDED_CERT.certificateId) + '</span>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div><div class="meta-inline">Titular</div><strong style="color:var(--green)">' + escapeText(EMBEDDED_CERT.ownerName) + '</strong></div>' +
            '<div><div class="meta-inline">Registro / E-mail</div><strong>' + escapeText(EMBEDDED_CERT.ownerEmail) + '</strong></div>' +
            '<div><div class="meta-inline">Pacto</div><strong>' + escapeText(EMBEDDED_CERT.loyaltyPact) + ' · ' + escapeText(EMBEDDED_CERT.protocol) + '</strong></div>' +
            '<div><div class="meta-inline">Algoritmo</div><strong style="color:var(--magenta)">' + escapeText(EMBEDDED_CERT.algorithm) + '</strong></div>' +
          '</div>' +
          '<div><div class="meta-inline" style="margin-bottom:4px">Fingerprint SHA-256</div><div class="mono-box">' + escapeText(EMBEDDED_CERT.sha256Fingerprint) + '</div></div>' +
          '<div><div class="meta-inline" style="margin-bottom:4px">Assinatura ECDSA Base64</div><div class="mono-box" style="color:#ff70b8">' + escapeText(EMBEDDED_CERT.signatureBase64) + '</div></div>' +
          '<div class="mono-box" style="color:' + (webCryptoVerifyState.checked ? (webCryptoVerifyState.valid ? 'var(--green)' : '#ff70b8') : 'var(--muted)') + '">' +
            escapeText(webCryptoVerifyState.detail) +
          '</div>';

        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
        const btnVerify = document.createElement('button');
        btnVerify.type = 'button';
        btnVerify.className = 'active-cyan';
        btnVerify.textContent = 'Verificar Assinatura Offline (WebCrypto)';
        btnVerify.onclick = () => verifyCertOfflineWebCrypto();

        const btnDl = document.createElement('button');
        btnDl.type = 'button';
        btnDl.className = 'active-green';
        btnDl.textContent = 'Baixar Prova (.json)';
        btnDl.onclick = () => downloadJsonFile('certificado-odominio.json', EMBEDDED_CERT);

        const btnPrint = document.createElement('button');
        btnPrint.type = 'button';
        btnPrint.textContent = 'Imprimir / Salvar PDF';
        btnPrint.onclick = () => window.print();

        row.append(btnVerify, btnDl, btnPrint);
        card.appendChild(row);
        mainView.appendChild(card);
        return;
      }

      if (activeTab === 'config') {
        const card = document.createElement('section');
        card.className = 'card';
        card.innerHTML =
          '<h2 style="color:var(--green);font-size:15px">Configuração Local e Memória Viva (Zero Dependências)</h2>' +
          '<p class="meta-inline">Este aplicativo funciona de forma autônoma em um único arquivo HTML, sem bibliotecas externas ou CDNs. Para IA remota online, informe a URL do seu servidor Ødominio.</p>';

        const f1 = makeField('Seu Nome / Titular', 'text', cfg.ownerName, v => { cfg.ownerName = v; saveCfg(); });
        const f2 = makeField('URL do Servidor Cérebro (opcional)', 'url', cfg.serverOrigin, v => { cfg.serverOrigin = v.trim(); saveCfg(); });
        card.append(f1, f2);

        const acts = document.createElement('div');
        acts.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
        const bExp = document.createElement('button');
        bExp.type = 'button';
        bExp.className = 'active-green';
        bExp.textContent = 'Exportar Memória (' + memory.length + ')';
        bExp.onclick = () => downloadJsonFile('odominio_backup_zero_deps.json', { version: 'ODOM-ZERO-DEPS', memory });

        const fileIn = document.createElement('input');
        fileIn.type = 'file';
        fileIn.accept = '.json';
        fileIn.style.display = 'none';
        fileIn.onchange = (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const r = new FileReader();
          r.onload = () => {
            try {
              const parsed = JSON.parse(String(r.result || '[]'));
              const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.memory) ? parsed.memory : []);
              memory = list.slice(-500);
              saveMem();
              renderMain();
            } catch {}
          };
          r.readAsText(file);
        };

        const bImp = document.createElement('button');
        bImp.type = 'button';
        bImp.textContent = 'Importar Backup (.json)';
        bImp.onclick = () => fileIn.click();

        const bClr = document.createElement('button');
        bClr.type = 'button';
        bClr.className = 'active-magenta';
        bClr.textContent = 'Limpar Memória';
        bClr.onclick = () => { memory = []; saveMem(); renderMain(); };

        acts.append(bExp, bImp, fileIn, bClr);
        card.appendChild(acts);
        mainView.appendChild(card);
        return;
      }

      if (memory.length === 0) {
        const welcome = document.createElement('section');
        welcome.className = 'card';
        welcome.style.textAlign = 'center';
        welcome.innerHTML =
          '<h1 style="color:var(--green);font-size:20px">' + escapeText(cfg.appName) + ' — App Completo Sem Dependências</h1>' +
          '<p class="meta-inline" style="line-height:1.6">Lealdade 00_40 · Titular ' + escapeText(cfg.ownerName) + ' · Terminal Ødominio-SH + Certificado ECDSA P-256 embutidos neste arquivo.</p>';
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px';
        const b1 = document.createElement('button');
        b1.type = 'button';
        b1.className = 'active-green';
        b1.textContent = 'Ver Comandos (!ajuda)';
        b1.onclick = () => handleChatSend('!ajuda');

        const b2 = document.createElement('button');
        b2.type = 'button';
        b2.className = 'active-cyan';
        b2.textContent = 'Abrir Terminal Ødominio-SH';
        b2.onclick = () => { activeTab = 'terminal'; syncHeader(); renderMain(); };

        const b3 = document.createElement('button');
        b3.type = 'button';
        b3.className = 'active-magenta';
        b3.textContent = 'Ver Meu Certificado';
        b3.onclick = () => { activeTab = 'cert'; syncHeader(); renderMain(); };

        row.append(b1, b2, b3);
        welcome.appendChild(row);
        mainView.appendChild(welcome);
        return;
      }

      memory.slice(-50).forEach(m => {
        const wrap = document.createElement('div');
        wrap.className = 'msg ' + (m.role || 'sistema');
        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        const head = document.createElement('div');
        head.className = 'bubble-head';
        head.innerHTML = '<span>' + escapeText(String(m.role || 'sistema').toUpperCase()) + '</span><span>' + escapeText((m.meta ? m.meta + ' · ' : '') + (m.data || '')) + '</span>';
        const body = document.createElement('div');
        body.textContent = m.text || '';
        bubble.append(head, body);
        wrap.appendChild(bubble);
        mainView.appendChild(wrap);
      });
      mainView.scrollTop = mainView.scrollHeight;
    }

    function escapeText(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function makeField(labelText, type, initialValue, onInput) {
      const lbl = document.createElement('label');
      lbl.className = 'field';
      lbl.textContent = labelText;
      const inp = document.createElement('input');
      inp.type = type;
      inp.value = initialValue || '';
      inp.onchange = () => onInput(inp.value);
      lbl.appendChild(inp);
      return lbl;
    }

    document.getElementById('tabChat').onclick = () => { activeTab = 'chat'; syncHeader(); renderMain(); };
    document.getElementById('tabTerm').onclick = () => { activeTab = 'terminal'; syncHeader(); renderMain(); };
    document.getElementById('tabCert').onclick = () => { activeTab = 'cert'; syncHeader(); renderMain(); };
    document.getElementById('tabConfig').onclick = () => { activeTab = 'config'; syncHeader(); renderMain(); };

    document.getElementById('btnDirect').onclick = () => { cfg.direct = !cfg.direct; saveCfg(); };
    document.getElementById('btnWin').onclick = () => { cfg.win = !cfg.win; saveCfg(); };
    document.getElementById('btnKey88').onclick = () => { cfg.key88 = !cfg.key88; saveCfg(); };
    document.getElementById('btn3s').onclick = () => { cfg.fast3s = !cfg.fast3s; saveCfg(); };
    document.getElementById('btnVoice').onclick = () => { cfg.voice = !cfg.voice; saveCfg(); };
    document.getElementById('btnBackup').onclick = () => downloadJsonFile('odominio_backup_zero_deps.json', { version: 'ODOM-ZERO-DEPS', memory });

    composerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = mainInput.value;
      if (!val.trim()) return;
      mainInput.value = '';
      if (activeTab === 'terminal') void handleTerminalCommand(val);
      else void handleChatSend(val);
    });

    mainInput.addEventListener('keydown', (e) => {
      if (activeTab !== 'terminal' || cmdHistory.length === 0) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (histCursor < cmdHistory.length - 1) histCursor++;
        mainInput.value = cmdHistory[cmdHistory.length - 1 - histCursor] || '';
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (histCursor > 0) {
          histCursor--;
          mainInput.value = cmdHistory[cmdHistory.length - 1 - histCursor] || '';
        } else {
          histCursor = -1;
          mainInput.value = '';
        }
      }
    });

    window.addEventListener('online', syncHeader);
    window.addEventListener('offline', syncHeader);
    syncHeader();
    renderMain();
  </script>
</body>
</html>`;
}

export function buildZeroDepsServerEntries(params: {
  appName?: string;
  standaloneHtml: string;
  certificate: NoctOwnershipCertificate;
  certificateHtml: string;
  manifestJson?: string;
  serviceWorkerJs?: string;
  icons: {name: string; data: Uint8Array}[];
}): ZipInputEntry[] {
  const root = 'odominio-zero-deps';
  const appName = (params.appName || 'Ødominio').trim() || 'Ødominio';

  const packageJson = JSON.stringify(
    {
      name: 'odominio-zero-deps',
      version: '12.0.48',
      private: true,
      type: 'module',
      description: `${appName} — Servidor e App completo sem dependências externas (Node.js puro)`,
      scripts: {
        start: 'node server.mjs',
      },
      dependencies: {},
    },
    null,
    2,
  );

  const envExample = [
    '# Ødominio Zero-Dependency Server',
    'PORT=3000',
    'GEMINI_API_KEY=',
    'GEMINI_KEY_8_8=',
  ].join('\n');

  const serverMjs = `import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createHash, verify } from 'node:crypto';

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = join(import.meta.dirname, 'public');
const CERT_PATH = join(import.meta.dirname, 'CERTIFICADO-PROPRIEDADE.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > 4 * 1024 * 1024) {
        reject(new Error('Payload muito grande.'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}'));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

async function callGeminiSingle(apiKey, model, prompt, systemPrompt) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || ('HTTP ' + res.status));
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Resposta vazia');
  return text;
}

async function thinkWith3sFallback(apiKey, models, prompt, systemPrompt, fastFallback) {
  let cursor = 0;
  let resolved = false;
  return new Promise((resolve, reject) => {
    const errs = [];
    let active = 0;
    const launch = () => {
      if (resolved || cursor >= models.length) return;
      const idx = cursor++;
      const model = models[idx];
      active++;
      callGeminiSingle(apiKey, model, prompt, systemPrompt)
        .then((answer) => {
          if (resolved) return;
          resolved = true;
          resolve({ answer, model, fallback: idx > 0 });
        })
        .catch((err) => {
          if (resolved) return;
          active--;
          errs.push(model + ': ' + (err?.message || String(err)));
          if (cursor < models.length) launch();
          else if (active === 0) reject(new Error(errs.join(' | ')));
        });
    };
    launch();
    if (fastFallback) {
      const arm = () => {
        if (resolved || cursor >= models.length) return;
        setTimeout(() => {
          if (resolved) return;
          launch();
          arm();
        }, 3000);
      };
      arm();
    }
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost:' + PORT);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      ok: true,
      zeroDependencies: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      key88DedicatedConfigured: Boolean(process.env.GEMINI_KEY_8_8),
    }));
    return;
  }

  if (url.pathname === '/api/certificate' && existsSync(CERT_PATH)) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(readFileSync(CERT_PATH, 'utf-8'));
    return;
  }

  if (url.pathname === '/api/certificate/verify' && req.method === 'POST') {
    const cert = await readBody(req);
    const computedHash = createHash('sha256').update(String(cert.canonicalPayload || ''), 'utf-8').digest('hex');
    const hashMatches = computedHash === cert.sha256Fingerprint;
    let signatureMatches = false;
    try {
      signatureMatches = verify(
        'sha256',
        Buffer.from(String(cert.canonicalPayload || ''), 'utf-8'),
        String(cert.publicKeyPem || ''),
        Buffer.from(String(cert.signatureBase64 || ''), 'base64'),
      );
    } catch {}
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ valid: hashMatches && signatureMatches, hashMatches, signatureMatches }));
    return;
  }

  if (url.pathname === '/api/think' && req.method === 'POST') {
    const body = await readBody(req);
    const apiKey = body.specialKey88
      ? (process.env.GEMINI_KEY_8_8 || process.env.GEMINI_API_KEY)
      : (process.env.GEMINI_API_KEY || process.env.GEMINI_KEY_8_8);
    if (!apiKey) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Defina GEMINI_API_KEY antes de iniciar o servidor.' }));
      return;
    }
    try {
      const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
      const systemPrompt = 'Você é Ødominio (00_48), IA da família com fidelidade 00_40. Responda em português do Brasil com clareza e honestidade.';
      const result = await thinkWith3sFallback(apiKey, models, String(body.prompt || ''), systemPrompt, body.fastFallback !== false);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err?.message || 'Erro ao consultar Gemini.' }));
    }
    return;
  }

  const safePath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\\/+/, '').replace(/\\.\\./g, '');
  const target = join(PUBLIC_DIR, safePath);
  if (existsSync(target)) {
    const ext = extname(target);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(readFileSync(target));
    return;
  }

  const fallbackIndex = join(PUBLIC_DIR, 'index.html');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(readFileSync(fallbackIndex));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('${appName} (Zero Dependências) rodando em http://localhost:' + PORT);
});
`;

  const readmeTxt = [
    `${appName} — PACOTE COMPLETO SEM DEPENDÊNCIAS (00_48)`,
    '====================================================',
    '',
    'ESTE PACOTE NÃO USA npm install E NÃO TEM node_modules (dependencies: {}).',
    '',
    'OPÇÃO 1 (DIRETO NO CELULAR OU PC SEM SERVIDOR):',
    '  Abra public/index.html no navegador do celular ou computador.',
    '  Inclui Chat, Terminal Ødominio-SH, Memória Viva (500 registros) e',
    '  Verificação Offline do Certificado ECDSA via WebCrypto.',
    '',
    'OPÇÃO 2 (SERVIDOR LOCAL NODE.JS PURO - ZERO DEPENDÊNCIAS):',
    '  1. Tenha Node.js 20+ instalado.',
    '  2. Opcional: defina GEMINI_API_KEY no ambiente para usar IA online.',
    '  3. Execute: node server.mjs (ou iniciar-linux-mac.sh / iniciar-windows.bat).',
    '  4. Acesse http://localhost:3000',
    '',
    'CERTIFICADO DE PROPRIEDADE EM ANEXO:',
    `  ID: ${params.certificate.certificateId}`,
    `  Titular: ${params.certificate.ownerName} (${params.certificate.ownerEmail})`,
    `  SHA-256: ${params.certificate.sha256Fingerprint}`,
  ].join('\n');

  const entries: ZipInputEntry[] = [
    {
      path: `${root}/package.json`,
      data: Buffer.from(packageJson, 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/.env.example`,
      data: Buffer.from(envExample, 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/server.mjs`,
      data: Buffer.from(serverMjs, 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/public/index.html`,
      data: Buffer.from(params.standaloneHtml, 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/CERTIFICADO-PROPRIEDADE.json`,
      data: Buffer.from(JSON.stringify(params.certificate, null, 2), 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/CERTIFICADO-PROPRIEDADE.html`,
      data: Buffer.from(params.certificateHtml, 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/iniciar-linux-mac.sh`,
      data: Buffer.from('#!/usr/bin/env bash\nnode server.mjs\n', 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/iniciar-windows.bat`,
      data: Buffer.from('@echo off\r\nnode server.mjs\r\npause\r\n', 'utf-8'),
      compress: true,
    },
    {
      path: `${root}/LEIA-ME-ZERO-DEPS.txt`,
      data: Buffer.from(readmeTxt, 'utf-8'),
      compress: true,
    },
  ];

  if (params.manifestJson) {
    entries.push({
      path: `${root}/public/manifest.json`,
      data: Buffer.from(params.manifestJson, 'utf-8'),
      compress: true,
    });
  }
  if (params.serviceWorkerJs) {
    entries.push({
      path: `${root}/public/service-worker.js`,
      data: Buffer.from(params.serviceWorkerJs, 'utf-8'),
      compress: true,
    });
  }
  for (const icon of params.icons) {
    entries.push({
      path: `${root}/public/${icon.name}`,
      data: icon.data,
      compress: !icon.name.endsWith('.png'),
    });
  }

  return entries;
}
