import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import { createEditor, startLanguageClient } from './monacoClient';
import { createAppClient } from './appClient';
import Visualization from './components/Visualization';
import DiagnosticsPanel from './components/DiagnosticsPanel';
import SuggestionsList from './components/SuggestionsList';

const DEFAULT_CODE = `# Offline autocomplete + spellcheck demo\n\nfrom dataclasses import dataclass\n\n@dataclass\nclass User:\n    name: str\n    email: str\n\n\ndef greet(user: User) -> str:\n    message = \"Helo\"  # typo in string for spellcheck demo\n    return f\"{message}, {user.name}!\"\n\nuser = User(name=\"Ada\", email=\"ada@example.com\")\nprint(greet(user))\n`;

const EMPTY_STORE = {
  documents: {},
  symbols: {},
  diagnostics: {},
  completionsPool: {},
  spellDictionary: [],
  spellTrie: null,
  autocompleteTrie: null,
  events: []
};

function applyUpdate(previous, update) {
  const store = previous ? { ...previous } : { ...EMPTY_STORE };
  const { type, payload } = update;

  if (type === 'documents') {
    store.documents = { ...store.documents, [payload.uri]: payload.document };
  }

  if (type === 'symbols') {
    store.symbols = { ...store.symbols, [payload.uri]: payload.symbols };
  }

  if (type === 'diagnostics') {
    store.diagnostics = { ...store.diagnostics, [payload.uri]: payload.diagnostics };
  }

  if (type === 'completionsPool') {
    store.completionsPool = { ...store.completionsPool, [payload.uri]: payload.completions };
  }

  if (type === 'spellDictionary') {
    store.spellDictionary = payload.dictionary;
  }

  if (type === 'spellTrie') {
    store.spellTrie = payload.trie;
  }

  if (type === 'autocompleteTrie') {
    store.autocompleteTrie = payload.trie;
  }

  if (type === 'events') {
    store.events = [...(store.events || []), payload.event].slice(-50);
  }

  return store;
}

function toMonacoRange(range) {
  return new monaco.Range(
    range.start.line + 1,
    range.start.character + 1,
    range.end.line + 1,
    range.end.character + 1
  );
}

export default function App() {
  const containerRef = useRef(null);
  const editorRef = useRef(null);
  const modelRef = useRef(null);
  const decorationIdsRef = useRef([]);
  const appClientRef = useRef(null);

  const [store, setStore] = useState(null);
  const [appStatus, setAppStatus] = useState('disconnected');
  const [lspStatus, setLspStatus] = useState('disconnected');
  const [activeUri, setActiveUri] = useState('');

  useEffect(() => {
    const { editor, model, dispose } = createEditor(containerRef.current, DEFAULT_CODE);
    editorRef.current = editor;
    modelRef.current = model;
    setActiveUri(model.uri.toString());

    const lspClient = startLanguageClient({
      url: 'ws://localhost:3001/lsp',
      onStatus: setLspStatus
    });

    const appClient = createAppClient({
      url: 'ws://localhost:3001/app',
      onSnapshot: (snapshot) => setStore(snapshot || { ...EMPTY_STORE }),
      onUpdate: (update) => setStore((prev) => applyUpdate(prev, update)),
      onStatus: setAppStatus
    });

    appClientRef.current = appClient;

    appClient.send({
      type: 'doc/update',
      uri: model.uri.toString(),
      text: model.getValue(),
      version: model.getVersionId()
    });

    let changeTimer = null;
    const disposable = model.onDidChangeContent(() => {
      if (changeTimer) {
        clearTimeout(changeTimer);
      }
      changeTimer = setTimeout(() => {
        appClientRef.current?.send({
          type: 'doc/update',
          uri: model.uri.toString(),
          text: model.getValue(),
          version: model.getVersionId()
        });
      }, 120);
    });

    return () => {
      if (changeTimer) {
        clearTimeout(changeTimer);
      }
      disposable.dispose();
      appClient.dispose();
      lspClient.dispose();
      dispose();
    };
  }, []);

  useEffect(() => {
    if (!activeUri && store && Object.keys(store.documents).length > 0) {
      setActiveUri(Object.keys(store.documents)[0]);
    }
  }, [store, activeUri]);

  const diagnostics = store?.diagnostics?.[activeUri] || { lsp: [], spell: [] };
  const completions = store?.completionsPool?.[activeUri]?.items || [];

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    const spell = diagnostics.spell || [];
    const decorations = spell.map((diag) => ({
      range: toMonacoRange(diag.range),
      options: {
        inlineClassName: 'spell-underline',
        hoverMessage: { value: diag.message }
      }
    }));

    decorationIdsRef.current = editor.deltaDecorations(decorationIdsRef.current, decorations);
  }, [diagnostics]);

  const status = useMemo(
    () => ({ appStatus, lspStatus }),
    [appStatus, lspStatus]
  );

  function jumpTo(range) {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    const position = {
      lineNumber: range.start.line + 1,
      column: range.start.character + 1
    };
    editor.setPosition(position);
    editor.revealPositionInCenter(position);
    editor.focus();
  }

  function applyText(range, text) {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    editor.executeEdits('apply-suggestion', [{
      range: toMonacoRange(range),
      text
    }]);
  }

  function applyCompletion(item) {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    const selection = editor.getSelection();
    const range = item.textEdit?.range
      ? toMonacoRange(item.textEdit.range)
      : selection;
    const text = item.textEdit?.newText || item.insertText || item.label || '';

    if (!range || !text) {
      return;
    }

    editor.executeEdits('completion', [{ range, text }]);
  }

  function addToDictionary(word) {
    const trimmed = String(word || '').trim();
    if (!trimmed || !appClientRef.current) {
      return;
    }
    appClientRef.current.send({ type: 'spell/add', word: trimmed });
  }

  return (
    <div className="app-root">
      <header className="app-header">
        <div>
          <h1>Offline Autocomplete + Spellcheck</h1>
          <p>Left: editor. Right: live local data store that drives suggestions.</p>
        </div>
        <div className="status-row">
          <span className={`status-pill ${status.appStatus}`}>App WS: {status.appStatus}</span>
          <span className={`status-pill ${status.lspStatus}`}>LSP WS: {status.lspStatus}</span>
        </div>
      </header>

      <main className="layout">
        <section className="pane editor-pane">
          <div className="pane-title">Editor</div>
          <div ref={containerRef} className="editor-container" />
        </section>

        <section className="pane right-pane">
          <div className="pane-title">Local Data Visualizer</div>
          <Visualization store={store || EMPTY_STORE} activeUri={activeUri} onJump={jumpTo} />

          <div className="stack">
            <DiagnosticsPanel
              diagnostics={diagnostics}
              onJump={jumpTo}
              onApplySuggestion={applyText}
              onAddWord={addToDictionary}
            />
            <SuggestionsList items={completions} onApply={applyCompletion} />
          </div>
        </section>
      </main>
    </div>
  );
}
