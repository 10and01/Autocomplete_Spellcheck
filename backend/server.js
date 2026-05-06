const http = require('http');
const { WebSocketServer } = require('ws');
const { spawn } = require('child_process');
const { LocalStore } = require('./storage');
const { createSpellchecker } = require('./spellchecker');

const PORT = Number(process.env.PORT || 3001);
const PYRIGHT_SERVER = require.resolve('pyright/langserver.index.js');

const store = new LocalStore();

function encodeLspMessage(message) {
  const json = JSON.stringify(message);
  const length = Buffer.byteLength(json, 'utf8');
  return `Content-Length: ${length}\r\n\r\n${json}`;
}

function createLspParser(onMessage) {
  let buffer = Buffer.alloc(0);

  return (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    while (true) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) {
        return;
      }

      const header = buffer.slice(0, headerEnd).toString('utf8');
      const match = /Content-Length:\s*(\d+)/i.exec(header);
      if (!match) {
        buffer = buffer.slice(headerEnd + 4);
        continue;
      }

      const contentLength = Number(match[1]);
      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + contentLength;
      if (buffer.length < bodyEnd) {
        return;
      }

      const body = buffer.slice(bodyStart, bodyEnd).toString('utf8');
      buffer = buffer.slice(bodyEnd);

      try {
        const message = JSON.parse(body);
        onMessage(message);
      } catch (error) {
        store.recordEvent('error', 'Failed to parse LSP message', { error: String(error) });
      }
    }
  };
}

function getTextFromChange(params) {
  if (!params || !params.contentChanges || params.contentChanges.length === 0) {
    return null;
  }
  const change = params.contentChanges[params.contentChanges.length - 1];
  return change.text || null;
}

async function start() {
  const spellchecker = await createSpellchecker();

  const server = http.createServer();
  const lspWss = new WebSocketServer({ noServer: true });
  const appWss = new WebSocketServer({ noServer: true });

  const lspClients = new Set();
  const appClients = new Set();
  const pendingRequests = new Map();
  let nextServerId = 100000;

  let lspProcess = null;

  function broadcastApp(message) {
    const payload = JSON.stringify(message);
    for (const client of appClients) {
      if (client.readyState === 1) {
        client.send(payload);
      }
    }
  }

  function broadcastLsp(message) {
    const payload = JSON.stringify(message);
    for (const client of lspClients) {
      if (client.readyState === 1) {
        client.send(payload);
      }
    }
  }

  function sendToLsp(message) {
    if (!lspProcess || lspProcess.killed) {
      store.recordEvent('error', 'LSP process not running', null);
      return;
    }
    lspProcess.stdin.write(encodeLspMessage(message));
  }

  function requestDocumentSymbols(uri) {
    const id = nextServerId++;
    pendingRequests.set(id, { type: 'documentSymbol', uri });
    sendToLsp({
      jsonrpc: '2.0',
      id,
      method: 'textDocument/documentSymbol',
      params: { textDocument: { uri } }
    });
  }

  function handleLspMessage(message) {
    if (message.method === 'textDocument/publishDiagnostics') {
      const { uri, diagnostics } = message.params;
      store.updateLspDiagnostics(uri, diagnostics);
    }

    if (message.id && pendingRequests.has(message.id)) {
      const info = pendingRequests.get(message.id);
      pendingRequests.delete(message.id);
      if (info.type === 'documentSymbol') {
        store.updateSymbols(info.uri, message.result || []);
      }
      if (info.type === 'completion') {
        const items = Array.isArray(message.result)
          ? message.result
          : (message.result && message.result.items) || [];
        store.updateCompletions(info.uri, items);
      }
    }

    broadcastLsp(message);
  }

  function startLspProcess() {
    lspProcess = spawn(process.execPath, [PYRIGHT_SERVER, '--stdio'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    store.recordEvent('info', 'LSP process started', null);

    const parseLsp = createLspParser(handleLspMessage);
    lspProcess.stdout.on('data', parseLsp);
    lspProcess.stderr.on('data', (chunk) => {
      store.recordEvent('warn', 'LSP stderr', { text: chunk.toString('utf8') });
    });
    lspProcess.on('exit', (code) => {
      store.recordEvent('error', 'LSP process exited', { code });
      setTimeout(startLspProcess, 1000);
    });
  }

  startLspProcess();

  store.on('update', (update) => {
    broadcastApp({ type: 'storage/update', update });
  });

  lspWss.on('connection', (ws) => {
    lspClients.add(ws);
    store.recordEvent('info', 'LSP client connected', null);

    ws.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch (error) {
        store.recordEvent('error', 'Invalid LSP client message', { error: String(error) });
        return;
      }

      if (message.method === 'textDocument/didOpen') {
        const { textDocument } = message.params;
        store.updateDocument(textDocument.uri, textDocument.text, textDocument.version, textDocument.languageId);
        const spell = spellchecker.check(textDocument.text);
        store.updateSpellDiagnostics(textDocument.uri, spell);
        requestDocumentSymbols(textDocument.uri);
      }

      if (message.method === 'textDocument/didChange') {
        const uri = message.params.textDocument.uri;
        const text = getTextFromChange(message.params);
        if (text !== null) {
          store.updateDocument(uri, text, message.params.textDocument.version, 'python');
          const spell = spellchecker.check(text);
          store.updateSpellDiagnostics(uri, spell);
          requestDocumentSymbols(uri);
        }
      }

      if (message.method === 'textDocument/completion') {
        const uri = message.params.textDocument.uri;
        if (message.id !== undefined) {
          pendingRequests.set(message.id, { type: 'completion', uri });
        }
      }

      sendToLsp(message);
    });

    ws.on('close', () => {
      lspClients.delete(ws);
      store.recordEvent('info', 'LSP client disconnected', null);
    });
  });

  appWss.on('connection', (ws) => {
    appClients.add(ws);
    ws.send(JSON.stringify({ type: 'storage/snapshot', snapshot: store.snapshot() }));

    ws.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch (error) {
        store.recordEvent('error', 'Invalid app message', { error: String(error) });
        return;
      }

      if (message.type === 'doc/update') {
        const uri = String(message.uri || 'inmemory://model/main.py');
        const text = String(message.text || '');
        const version = Number(message.version || 1);
        store.updateDocument(uri, text, version, 'python');
        const spell = spellchecker.check(text);
        store.updateSpellDiagnostics(uri, spell);
      }

      if (message.type === 'spell/add') {
        const word = String(message.word || '').trim();
        if (word) {
          spellchecker.addWord(word);
          store.addSpellWord(word);
        }
      }
    });

    ws.on('close', () => {
      appClients.delete(ws);
    });
  });

  server.on('upgrade', (request, socket, head) => {
    const { url } = request;

    if (url === '/lsp') {
      lspWss.handleUpgrade(request, socket, head, (ws) => {
        lspWss.emit('connection', ws, request);
      });
      return;
    }

    if (url === '/app') {
      appWss.handleUpgrade(request, socket, head, (ws) => {
        appWss.emit('connection', ws, request);
      });
      return;
    }

    socket.destroy();
  });

  server.listen(PORT, () => {
    store.recordEvent('info', `Backend listening on ${PORT}`, null);
  });
}

start().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error);
});
