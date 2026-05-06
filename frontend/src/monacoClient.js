import * as monaco from 'monaco-editor';
import {
  MonacoLanguageClient,
  MonacoServices,
  createConnection as createMonacoConnection
} from 'monaco-languageclient';
import {
  AbstractMessageReader,
  AbstractMessageWriter,
  createMessageConnection
} from 'vscode-jsonrpc';

let servicesInstalled = false;

export function createEditor(container, initialCode) {
  if (!servicesInstalled) {
    MonacoServices.install(monaco);
    servicesInstalled = true;
  }

  const uri = monaco.Uri.parse('inmemory://model/main.py');
  const model = monaco.editor.createModel(initialCode, 'python', uri);
  const editor = monaco.editor.create(container, {
    model,
    theme: 'vs-dark',
    minimap: { enabled: false },
    fontSize: 14,
    wordWrap: 'on'
  });

  return {
    editor,
    model,
    dispose() {
      editor.dispose();
      model.dispose();
    }
  };
}

export function startLanguageClient({ url, onStatus }) {
  const socket = new WebSocket(url);
  let languageClient = null;

  socket.onopen = () => {
    onStatus?.('connected');

    const reader = new BrowserWebSocketMessageReader(socket);
    const writer = new BrowserWebSocketMessageWriter(socket);

    languageClient = new MonacoLanguageClient({
      name: 'Python LSP Client',
      clientOptions: {
        documentSelector: ['python'],
        errorHandler: {
          error: () => ({ action: 1 }),
          closed: () => ({ action: 1 })
        }
      },
      connectionProvider: {
        get: (errorHandler, closeHandler) => {
          const messageConnection = createMessageConnection(reader, writer);
          const connection = createMonacoConnection(
            messageConnection,
            errorHandler,
            closeHandler
          );
          return Promise.resolve(connection);
        }
      }
    });

    languageClient.start();
    reader.onClose(() => languageClient.stop());
  };

  socket.onclose = () => {
    onStatus?.('disconnected');
    languageClient?.stop();
  };

  socket.onerror = () => {
    onStatus?.('error');
  };

  return {
    dispose() {
      socket.close();
      languageClient?.stop();
    }
  };
}

class BrowserWebSocketMessageReader extends AbstractMessageReader {
  constructor(webSocket) {
    super();
    this.socket = webSocket;
  }

  listen(callback) {
    this.socket.addEventListener('message', (event) => {
      try {
        const data = JSON.parse(event.data);
        callback(data);
      } catch (error) {
        this.fireError(error);
      }
    });

    this.socket.addEventListener('error', (event) => {
      this.fireError(event);
    });

    this.socket.addEventListener('close', () => {
      this.fireClose();
    });

    return {
      dispose: () => {}
    };
  }
}

class BrowserWebSocketMessageWriter extends AbstractMessageWriter {
  constructor(webSocket) {
    super();
    this.socket = webSocket;
    this.errorCount = 0;
  }

  async write(message) {
    try {
      this.socket.send(JSON.stringify(message));
    } catch (error) {
      this.errorCount += 1;
      this.fireError(error, message, this.errorCount);
    }
  }

  end() {}
}
