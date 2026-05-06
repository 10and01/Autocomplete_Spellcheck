# Autocomplete + Spellcheck Demo (Offline)

This offline demo provides a browser-based Python editor with LSP-powered autocomplete/diagnostics and a local spellchecker for comments/strings. The right panel visualizes the backend's local storage (symbols, diagnostics, completion pool, dictionary) to make the data flow easy to understand.

## Features
- LSP (pyright) autocomplete and diagnostics
- Spellcheck for comments/strings with a local dictionary
- Live visualization of backend storage state
- Decoupled frontend/backend, works offline

## Demo
![demo](demo.png)

## Prerequisites
- Node.js 18+ (tested with 18/20)

## Install

```bash
npm install
```

Optional: install sub-project dependencies explicitly.

```bash
npm install --prefix backend
npm install --prefix frontend
```

## Run (dev)

```bash
npm run dev
```

Optional: run backend/frontend separately.

```bash
npm run dev --prefix backend
npm run dev --prefix frontend
```

## URLs
- http://localhost:5173

Backend WebSocket endpoints:
- ws://localhost:3001/lsp
- ws://localhost:3001/app

## Test

```bash
npm test
```

## Add Words to Dictionary
Use the "Add" action from a spell diagnostic in the right panel. The word is added to the local dictionary and broadcast to all clients.

## Project Structure (Brief)
- backend/: backend service (spellchecker/storage/WS)
- frontend/: frontend app (Vite + React + Monaco)
- backend/tests/: example test
