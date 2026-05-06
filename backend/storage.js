const { EventEmitter } = require('events');

function mapToObject(map) {
  const obj = {};
  for (const [key, value] of map.entries()) {
    obj[key] = value;
  }
  return obj;
}

class TrieNode {
  constructor() {
    this.children = new Map();
    this.terminal = false;
    this.count = 0;
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
  }

  insert(word) {
    if (!word) {
      return;
    }
    let node = this.root;
    node.count += 1;
    for (const ch of word) {
      if (!node.children.has(ch)) {
        node.children.set(ch, new TrieNode());
      }
      node = node.children.get(ch);
      node.count += 1;
    }
    node.terminal = true;
  }

  toJSON(maxDepth, maxChildren) {
    const depthLimit = Number.isFinite(maxDepth) ? maxDepth : Infinity;
    const childLimit = Number.isFinite(maxChildren) ? maxChildren : 6;

    const walk = (node, depth) => {
      const children = [];
      if (depth < depthLimit) {
        const entries = Array.from(node.children.entries()).slice(0, childLimit);
        for (const [ch, child] of entries) {
          children.push({
            char: ch,
            terminal: child.terminal,
            count: child.count,
            children: walk(child, depth + 1)
          });
        }
      }
      return children;
    };

    return {
      terminal: this.root.terminal,
      count: this.root.count,
      children: walk(this.root, 0)
    };
  }
}

function buildAutocompleteTrieFromText(text) {
  const trie = new Trie();
  if (!text) {
    return trie;
  }
  const regex = /[A-Za-z_][A-Za-z0-9_]*/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const token = String(match[0] || '').toLowerCase();
    if (token) {
      trie.insert(token);
    }
  }
  return trie;
}

function extractStringRanges(text) {
  const ranges = [];
  let i = 0;
  let state = null;
  let start = 0;

  while (i < text.length) {
    const ch = text[i];
    const next3 = text.slice(i, i + 3);

    if (!state) {
      if (next3 === "'''" || next3 === '"""') {
        state = next3 === "'''" ? 'tripleSingle' : 'tripleDouble';
        start = i;
        i += 3;
        continue;
      }
      if (ch === '"' || ch === "'") {
        state = ch === '"' ? 'double' : 'single';
        start = i;
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }

    if (state === 'tripleSingle' || state === 'tripleDouble') {
      const endToken = state === 'tripleSingle' ? "'''" : '"""';
      if (next3 === endToken) {
        ranges.push({ start, end: i + 3 });
        state = null;
        i += 3;
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === '\\') {
      i += 2;
      continue;
    }

    if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"')) {
      ranges.push({ start, end: i + 1 });
      state = null;
      i += 1;
      continue;
    }

    i += 1;
  }

  return ranges;
}

function collectWordsFromRanges(text, ranges) {
  const results = [];
  const wordRegex = /[A-Za-z]{3,}/g;

  for (const range of ranges) {
    const segment = text.slice(range.start, range.end);
    let match;
    while ((match = wordRegex.exec(segment)) !== null) {
      results.push(String(match[0] || '').toLowerCase());
    }
  }

  return results;
}

function buildSpellTrieFromText(text) {
  const trie = new Trie();
  if (!text) {
    return trie;
  }
  const ranges = extractStringRanges(text);
  const words = collectWordsFromRanges(text, ranges);
  for (const word of words) {
    trie.insert(word);
  }
  return trie;
}

class LocalStore extends EventEmitter {
  constructor() {
    super();
    this.documents = new Map();
    this.symbols = new Map();
    this.diagnostics = new Map();
    this.completionsPool = new Map();
    this.spellDictionary = new Set();
    this.spellTrie = new Trie();
    this.autocompleteTrie = new Trie();
    this.dictionaryTrie = new Trie();
    this.events = [];
  }

  recordEvent(level, message, data) {
    const event = {
      ts: Date.now(),
      level,
      message,
      data: data || null
    };
    this.events.push(event);
    if (this.events.length > 200) {
      this.events.shift();
    }
    this.emit('update', { type: 'events', payload: { event } });
  }

  updateDocument(uri, text, version, languageId) {
    const lineCount = text.split('\n').length;
    this.documents.set(uri, {
      uri,
      version: version || 1,
      languageId: languageId || 'python',
      length: text.length,
      lineCount
    });
    this.emit('update', {
      type: 'documents',
      payload: { uri, document: this.documents.get(uri) }
    });

    this.autocompleteTrie = buildAutocompleteTrieFromText(text);
    this.emit('update', {
      type: 'autocompleteTrie',
      payload: { trie: this.autocompleteTrie.toJSON(undefined, 8) }
    });

    this.spellTrie = buildSpellTrieFromText(text);
    this.emit('update', {
      type: 'spellTrie',
      payload: { trie: this.spellTrie.toJSON(undefined, 8) }
    });
  }

  updateSymbols(uri, symbols) {
    this.symbols.set(uri, symbols || []);
    this.emit('update', {
      type: 'symbols',
      payload: { uri, symbols: this.symbols.get(uri) }
    });
  }

  updateLspDiagnostics(uri, diagnostics) {
    const entry = this._ensureDiag(uri);
    entry.lsp = diagnostics || [];
    this.emit('update', {
      type: 'diagnostics',
      payload: { uri, diagnostics: entry }
    });
  }

  updateSpellDiagnostics(uri, diagnostics) {
    const entry = this._ensureDiag(uri);
    entry.spell = diagnostics || [];
    this.emit('update', {
      type: 'diagnostics',
      payload: { uri, diagnostics: entry }
    });
  }

  updateCompletions(uri, items) {
    this.completionsPool.set(uri, {
      updatedAt: Date.now(),
      items: items || []
    });
    this.emit('update', {
      type: 'completionsPool',
      payload: { uri, completions: this.completionsPool.get(uri) }
    });
  }

  addSpellWord(word) {
    if (!word) {
      return;
    }
    this.spellDictionary.add(word);
    this.dictionaryTrie.insert(word.toLowerCase());
    this.emit('update', {
      type: 'spellDictionary',
      payload: { word, dictionary: Array.from(this.spellDictionary).sort() }
    });
  }

  snapshot() {
    return {
      documents: mapToObject(this.documents),
      symbols: mapToObject(this.symbols),
      diagnostics: mapToObject(this.diagnostics),
      completionsPool: mapToObject(this.completionsPool),
      spellDictionary: Array.from(this.spellDictionary).sort(),
      spellTrie: this.spellTrie.toJSON(undefined, 8),
      autocompleteTrie: this.autocompleteTrie.toJSON(undefined, 8),
      events: this.events.slice(-50)
    };
  }

  _ensureDiag(uri) {
    if (!this.diagnostics.has(uri)) {
      this.diagnostics.set(uri, { lsp: [], spell: [] });
    }
    return this.diagnostics.get(uri);
  }
}

module.exports = {
  LocalStore
};
