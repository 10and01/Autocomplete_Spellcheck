import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import monacoEditorPlugin from 'vite-plugin-monaco-editor';
import path from 'path';
import { fileURLToPath } from 'url';

const monacoPlugin =
  (monacoEditorPlugin && monacoEditorPlugin.default) || monacoEditorPlugin;
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const vscLangClientLib = path.resolve(
  rootDir,
  'node_modules/monaco-languageclient/node_modules/vscode-languageclient/lib'
);

export default defineConfig({
  plugins: [
    react(),
    monacoPlugin({
      languageWorkers: ['editorWorkerService']
    })
  ],
  resolve: {
    alias: [
      { find: 'vscode', replacement: 'monaco-languageclient/lib/vscode-compatibility' },
      {
        find: /^vscode-languageclient\/lib\//,
        replacement: `${vscLangClientLib}/`
      }
    ]
  },
  server: {
    port: 5173
  }
});
