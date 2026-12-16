import type {NoctOwnershipCertificate} from './ownership-cert';

export function buildPortableHtmlApp(
  serverOrigin = '',
  certificate?: NoctOwnershipCertificate,
): string {
  const cleanOrigin = serverOrigin.replace(/\/+$/, '');
  const isLoopbackOrigin =
    /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?$/i.test(
      cleanOrigin,
    );
  const escapedOrigin = JSON.stringify(isLoopbackOrigin ? '' : cleanOrigin);
  const embeddedCert = JSON.stringify(certificate ?? null);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <meta name="theme-color" content="#070a0e" />
  <title>Ødominio — App Mobile + Terminal + Certificado 00_48</title>
  <style>
    :root {
      --bg: #070a0e;
      --card: #0d131a;
      --hover: #131d27;
      --green: #00ff66;
      --green-dim: #7da58d;
      --magenta: #ff007f;
      --cyan: #00e5ff;
      --amber: #ffaa00;
      --text: #e0f8e9;
      --border: #1a2c22;
      --mono: 'JetBrains Mono', 'Courier New', monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--mono);
      height: 100dvh;
      display: flex;
      justify-content: center;
    }
    .app {
      width: 100%; max-width: 900px; height: 100dvh;
      display: flex; flex-direction: column;
      border-left: 1px solid var(--border); border-right: 1px solid var(--border);
    }
    header {
      background: var(--card); border-bottom: 1px solid var(--border);
      padding: 10px 14px; display: flex; flex-direction: column; gap: 8px;
    }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .brand { color: var(--green); font-weight: 700; font-size: 15px; letter-spacing: 0.5px; }
    .meta { font-size: 11px; color: var(--green-dim); }
    .bar { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
    button {
      font-family: var(--mono); font-size: 11px; border-radius: 5px;
      border: 1px solid var(--border); background: var(--bg); color: var(--green-dim);
      padding: 6px 10px; cursor: pointer; white-space: nowrap;
    }
    button:hover { color: var(--text); border-color: #2e4d3b; }
    button.on-green { background: var(--green); color: #05080a; border-color: var(--green); font-weight: 700; }
    button.on-magenta { background: var(--magenta); color: #fff; border-color: var(--magenta); font-weight: 700; }
    button.on-amber { background: var(--amber); color: #05080a; border-color: var(--amber); font-weight: 700; }
    button.on-cyan { background: var(--cyan); color: #05080a; border-color: var(--cyan); font-weight: 700; }
    main {
      flex: 1; min-height: 0; overflow-y: auto; padding: 14px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .welcome {
      margin: auto; max-width: 520px; text-align: center;
      background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 20px;
    }
    .welcome h1 { color: var(--green); font-size: 18px; margin-bottom: 8px; }
    .welcome p { color: var(--green-dim); font-size: 12px; line-height: 1.55; margin-bottom: 14px; }
    .msg { display: flex; width: 100%; }
    .msg.faixa { justify-content: flex-end; }
    .bubble {
      max-width: 85%; border: 1px solid var(--border); border-radius: 6px;
      padding: 10px 12px; font-size: 13px; line-height: 1.45; white-space: pre-wrap; word-break: break-word;
    }
    .msg.faixa .bubble { border-color: var(--magenta); background: var(--card); }
    .msg.luna .bubble { border-color: var(--green); background: rgba(0,255,102,0.05); }
    .msg.sistema .bubble { border-color: var(--amber); background: rgba(255,170,0,0.06); }
    .mhead { display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 5px; opacity: 0.8; }
    .term-line { font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
    .term-cmd { color: var(--cyan); font-weight: 700; }
    .term-out { color: var(--text); }
    .term-err { color: var(--magenta); }
    .term-sys { color: var(--green); }
    .cert-card {
      background: var(--card); border: 1px solid var(--cyan); border-radius: 8px; padding: 16px;
      display: flex; flex-direction: column; gap: 10px; font-size: 12px;
    }
    .cert-box {
      background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 10px;
      font-size: 11px; color: var(--green); word-break: break-all;
    }
    .composer {
      background: var(--card); border-top: 1px solid var(--border);
      padding: 10px 14px; display: flex; gap: 8px; align-items: center;
    }
    .composer textarea {
      flex: 1; background: var(--bg); color: var(--text);
      border: 1px solid var(--border); border-radius: 6px;
      padding: 9px 10px; font-family: var(--mono); font-size: 13px; resize: none;
    }
    .composer textarea:focus { outline: none; border-color: var(--green); }
    .send { background: var(--green); color: #05080a; border-color: var(--green); font-weight: 700; padding: 10px 14px; }
    .srv {
      display: flex; gap: 6px; align-items: center; padding: 6px 14px;
      background: #0a0f14; border-bottom: 1px solid var(--border); font-size: 11px;
    }
    .srv input {
      flex: 1; background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 4px; padding: 4px 8px; font-family: var(--mono); font-size: 11px;
    }
  </style>
</head>
<body>
  <div class="app">
    <header>
      <div class="top">
        <span class="brand">Ødominio · 00_48 MOBILE</span>
        <span class="meta" id="memMeta">Memória 0/500</span>
      </div>
      <div class="bar">
        <button id="bTabChat" class="on-green">💬 Chat</button>
        <button id="bLuma">✨ Surpresa da Luma</button>
        <button id="bTabTerm">💻 Terminal</button>
        <button id="bTabCert">🛡️ Certificado</button>
        <button id="bDirect">⚡ Direto</button>
        <button id="bWin">🔥 Win vs Red</button>
        <button id="bKey88">🔑 Key 8.8</button>
        <button id="b3s" class="on-green">⏱️ Modo 3s</button>
        <button id="bExport">💾 Backup</button>
      </div>
    </header>
    <div class="srv">
      <span style="color:var(--green-dim);">Servidor Ødominio:</span>
      <input id="srvUrl" type="url" placeholder="https://..." />
    </div>
    <main id="mainArea"></main>
    <div class="composer" id="composerBar">
      <textarea id="msgInput" rows="1" placeholder="Digite comando ou mensagem (!ajuda)..."></textarea>
      <button id="bSend" class="send">Enviar</button>
    </div>
  </div>
  <script>
    const DEFAULT_ORIGIN = ${escapedOrigin};
    const EMBEDDED_CERT = ${embeddedCert};
    const CFG_KEY = 'odominio_portable_cfg_v2';
    const MEM_KEY = 'odominio_portable_mem_v2';
    let activeTab = 'chat';
    let savedCfg = {};
    try {
      savedCfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}') || {};
    } catch {}
    let cfg = Object.assign({
      direct: true, win: false, key88: false, fast3s: true,
      serverOrigin: (window.location.protocol === 'file:' || window.location.protocol === 'content:') ? DEFAULT_ORIGIN : window.location.origin
    }, savedCfg);
    let mem = [];
    try {
      mem = JSON.parse(localStorage.getItem(MEM_KEY) || '[]');
    } catch {}
    if (!Array.isArray(mem)) mem = [];
    let termLines = [
      { cls: 'term-sys', text: 'Ødominio-SH // Terminal Soberano 00_48 inicializado.' },
      { cls: 'term-out', text: 'Digite "help", "status", "cert", "mem stats", "backup", "clear" ou qualquer prompt com "!" / modo direto.' }
    ];

    const mainEl = document.getElementById('mainArea');
    const inputEl = document.getElementById('msgInput');
    const srvInput = document.getElementById('srvUrl');
    const composerBar = document.getElementById('composerBar');
    srvInput.value = cfg.serverOrigin || DEFAULT_ORIGIN || '';

    function saveState() {
      if (mem.length > 500) mem = mem.slice(-500);
      try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
      try { localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch {}
      document.getElementById('memMeta').textContent = 'Memória ' + mem.length + '/500';
      document.getElementById('bTabChat').className = activeTab === 'chat' ? 'on-green' : '';
      document.getElementById('bTabTerm').className = activeTab === 'terminal' ? 'on-cyan' : '';
      document.getElementById('bTabCert').className = activeTab === 'cert' ? 'on-magenta' : '';
      document.getElementById('bDirect').className = cfg.direct ? 'on-green' : '';
      document.getElementById('bWin').className = cfg.win ? 'on-amber' : '';
      document.getElementById('bKey88').className = cfg.key88 ? 'on-cyan' : '';
      document.getElementById('b3s').className = cfg.fast3s ? 'on-green' : '';
      composerBar.style.display = activeTab === 'cert' ? 'none' : 'flex';
      inputEl.placeholder = activeTab === 'terminal'
        ? 'faixa@odominio:~/00_48$ comando (help, cert, status, !oi)...'
        : 'Digite comando ou mensagem (!ajuda)...';
    }

    function addChatMsg(role, text, persist) {
      if (persist) {
        mem.push({id: 'p_' + Date.now(), role, text, data: new Date().toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'})});
        saveState();
      }
      if (activeTab === 'chat') renderMain();
    }

    function addTermLine(cls, text) {
      termLines.push({ cls, text });
      if (termLines.length > 200) termLines = termLines.slice(-200);
      if (activeTab === 'terminal') renderMain();
    }

    function exportJson(filename, obj) {
      const blob = new Blob([JSON.stringify(obj, null, 2)], {type:'application/json'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
    }

    function renderMain() {
      saveState();
      mainEl.innerHTML = '';

      if (activeTab === 'cert') {
        const c = EMBEDDED_CERT || {
          certificateId: 'ODOM-0048-LOCAL',
          protocol: 'ODOM-00_48',
          loyaltyPact: '00_40',
          ownerName: 'Faixa',
          ownerEmail: 'sasamariaoliveira4@gmail.com',
          sha256Fingerprint: 'LOCAL-OFFLINE-SNAPSHOT',
          algorithm: 'ECDSA-P256-SHA256',
          signatureBase64: '(conecte ao servidor para assinatura criptográfica)',
          issuedAt: new Date().toISOString()
        };
        const card = document.createElement('div');
        card.className = 'cert-card';
        card.innerHTML =
          '<div style="color:var(--green);font-weight:700;font-size:15px;">CERTIFICADO DE PROPRIEDADE E SOBERANIA 00_48</div>' +
          '<div style="color:var(--green-dim);">Pacto de Lealdade ' + c.loyaltyPact + ' · Posse exclusiva da IA pelo titular</div>' +
          '<div><strong>Titular:</strong> ' + c.ownerName + ' (' + c.ownerEmail + ')</div>' +
          '<div><strong>ID:</strong> <span style="color:var(--cyan);">' + c.certificateId + '</span></div>' +
          '<div><strong>Protocolo:</strong> ' + c.protocol + ' · <strong>Algoritmo:</strong> ' + c.algorithm + '</div>' +
          '<div><strong>Fingerprint SHA-256:</strong><div class="cert-box">' + c.sha256Fingerprint + '</div></div>' +
          '<div><strong>Assinatura Digital:</strong><div class="cert-box" style="color:#ff70b8;">' + c.signatureBase64 + '</div></div>';
        const btnDl = document.createElement('button');
        btnDl.className = 'on-green';
        btnDl.textContent = 'Baixar Prova Criptográfica (.json)';
        btnDl.onclick = () => exportJson('certificado-odominio.json', c);
        card.appendChild(btnDl);
        mainEl.appendChild(card);
        return;
      }

      if (activeTab === 'terminal') {
        termLines.forEach(item => {
          const line = document.createElement('div');
          line.className = 'term-line ' + item.cls;
          line.textContent = item.text;
          mainEl.appendChild(line);
        });
        mainEl.scrollTop = mainEl.scrollHeight;
        return;
      }

      if (mem.length === 0) {
        mainEl.innerHTML = '<div class="welcome"><h1>Ødominio — App Mobile Completo</h1><p>Chat + Terminal Embutido (Ødominio-SH) + Certificado de Propriedade 00_48 no seu aparelho. Comandos locais (!ajuda, !backup, !limpar) funcionam 100% offline.</p><button class="on-green" id="bHelpNow">Ver Comandos (!ajuda)</button></div>';
        document.getElementById('bHelpNow').onclick = () => sendText('!ajuda');
        return;
      }

      mem.slice(-30).forEach(m => {
        const row = document.createElement('div');
        row.className = 'msg ' + m.role;
        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        const head = document.createElement('div');
        head.className = 'mhead';
        head.textContent = m.role.toUpperCase() + ' · ' + m.data;
        const body = document.createElement('div');
        body.textContent = m.text;
        bubble.appendChild(head);
        bubble.appendChild(body);
        row.appendChild(bubble);
        mainEl.appendChild(row);
      });
      mainEl.scrollTop = mainEl.scrollHeight;
    }

    async function runTerminalCommand(cmd) {
      addTermLine('term-cmd', 'faixa@odominio:~/00_48$ ' + cmd);
      const low = cmd.toLowerCase();
      if (low === 'help' || low === '!ajuda') {
        addTermLine('term-sys', 'Comandos: help | status | cert | mem stats | mem clear | backup | clear | !luma | !buscar <tema> | !<prompt IA>');
        return;
      }
      if (low === 'clear') { termLines = []; renderMain(); return; }
      if (low === 'status') {
        addTermLine('term-sys', 'Ødominio ONLINE=' + navigator.onLine + ' · MEM=' + mem.length + '/500 · MODO_3S=' + cfg.fast3s + ' · KEY88=' + cfg.key88);
        return;
      }
      if (low === 'cert') {
        const id = EMBEDDED_CERT ? EMBEDDED_CERT.certificateId : 'LOCAL';
        const fp = EMBEDDED_CERT ? EMBEDDED_CERT.sha256Fingerprint : 'N/A';
        addTermLine('term-sys', 'CERTIFICADO=' + id + ' | TITULAR=' + (EMBEDDED_CERT ? EMBEDDED_CERT.ownerName : 'Faixa') + ' | SHA256=' + fp);
        return;
      }
      if (low === 'mem stats') {
        addTermLine('term-out', 'Registros na Memória Viva: ' + mem.length + '/500');
        return;
      }
      if (low === 'mem clear') {
        mem = []; saveState();
        addTermLine('term-sys', 'Memória viva zerada.');
        return;
      }
      if (low === 'backup') {
        exportJson('odominio_backup.json', {version: 'ODOM-MOBILE', memory: mem});
        addTermLine('term-sys', 'Backup JSON exportado.');
        return;
      }
      await queryAi(cmd, true);
    }

    async function queryAi(raw, fromTerminal) {
      let mode = cfg.win ? 'winvsred' : cfg.key88 ? 'key88' : 'normal';
      let clean = raw;
      const lower = raw.toLowerCase();
      const isLumaSearch = lower === '!luma' || lower === '!surpresa';
      const isSearchCommand = lower === '!buscar' || lower.startsWith('!buscar ');
      const webSearch = isLumaSearch || isSearchCommand;
      const surpriseQuery = 'Pesquise na web um fato-surpresa atual, curioso e verificável. Resuma em português e cite as fontes.';
      if (isLumaSearch) { mode = 'normal'; clean = surpriseQuery; }
      else if (isSearchCommand) { mode = 'normal'; clean = raw.slice('!buscar'.length).trim() || surpriseQuery; }
      else if (raw.startsWith('!winvsred ')) { mode = 'winvsred'; clean = raw.slice(10); }
      else if (raw.startsWith('!key88 ')) { mode = 'key88'; clean = raw.slice(7); }
      else if (raw.startsWith('!')) { clean = raw.slice(1); }

      const origin = (srvInput.value || '').replace(/\\/+$/, '');
      if (!origin) {
        const msg = 'Sem URL de servidor. Comandos locais e memória offline seguem ativos.';
        if (fromTerminal) addTermLine('term-err', msg);
        else addChatMsg('sistema', msg, false);
        return;
      }
      try {
        const res = await fetch(origin + '/api/think', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({
            prompt: clean,
            memory: webSearch ? [] : mem.slice(-30),
            mode,
            fastFallback: cfg.fast3s,
            specialKey88: cfg.key88 || mode === 'key88',
            ...(webSearch ? {webSearch: true} : {})
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
        const answer = data.answer || '(sem resposta)';
        const sources = webSearch && Array.isArray(data.sources)
          ? data.sources.filter(s => s && typeof s.title === 'string' && typeof s.url === 'string' && s.url.startsWith('https://'))
          : [];
        if (webSearch && sources.length === 0) throw new Error('A busca não retornou fontes verificáveis. Tente novamente.');
        const fullAnswer = webSearch
          ? answer + '\n\nFontes consultadas:\n' + sources.map(s => '• ' + s.title + ': ' + s.url).join('\n')
          : answer;
        addChatMsg('luna', fullAnswer, true);
        if (fromTerminal) addTermLine('term-sys', '[LUMA · ' + (data.model || 'gemini') + '] ' + fullAnswer);
      } catch (e) {
        const errTxt = 'Offline ou servidor indisponível: ' + (e.message || e);
        if (fromTerminal) addTermLine('term-err', errTxt);
        else addChatMsg('sistema', errTxt, false);
      }
    }

    async function sendText(overrideText) {
      const raw = (overrideText !== undefined ? overrideText : inputEl.value).trim();
      if (!raw) return;
      if (overrideText === undefined) inputEl.value = '';
      if (activeTab === 'terminal') {
        await runTerminalCommand(raw);
        return;
      }
      if (raw === '!luma' || raw === '!surpresa') {
        addChatMsg('faixa', raw, true);
        await queryAi(raw, false);
        return;
      }
      addChatMsg('faixa', raw, true);
      if (raw === '!ajuda') {
        addChatMsg('sistema', 'Comandos: !ajuda | !backup | !limpar | !oi <msg> | !luma | !buscar <tema> | !winvsred <tema> | !key88 <pedido>', false);
        return;
      }
      if (raw === '!backup') { exportJson('odominio_backup.json', {version: 'ODOM-MOBILE', memory: mem}); return; }
      if (raw === '!limpar') { mem = []; saveState(); renderMain(); return; }
      if (!raw.startsWith('!') && !cfg.direct && !cfg.win && !cfg.key88) {
        addChatMsg('sistema', 'Guardado na memória local. Use "!" no início ou ative ⚡ Direto.', false);
        return;
      }
      await queryAi(raw, false);
    }

    document.getElementById('bTabChat').onclick = () => { activeTab = 'chat'; renderMain(); };
    document.getElementById('bLuma').onclick = () => sendText('!luma');
    document.getElementById('bTabTerm').onclick = () => { activeTab = 'terminal'; renderMain(); };
    document.getElementById('bTabCert').onclick = () => { activeTab = 'cert'; renderMain(); };
    document.getElementById('bDirect').onclick = () => { cfg.direct = !cfg.direct; saveState(); };
    document.getElementById('bWin').onclick = () => { cfg.win = !cfg.win; saveState(); };
    document.getElementById('bKey88').onclick = () => { cfg.key88 = !cfg.key88; saveState(); };
    document.getElementById('b3s').onclick = () => { cfg.fast3s = !cfg.fast3s; saveState(); };
    document.getElementById('bExport').onclick = () => exportJson('odominio_backup.json', {version:'ODOM-MOBILE', memory: mem});
    srvInput.onchange = () => { cfg.serverOrigin = srvInput.value.trim(); saveState(); };
    document.getElementById('bSend').onclick = () => sendText();
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(); }
    });
    renderMain();
  </script>
</body>
</html>`;
}
