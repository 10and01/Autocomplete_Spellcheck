const assert = require('assert');
const { LocalStore } = require('../storage');

const store = new LocalStore();

store.updateDocument('file:///test.py', 'print("hi")', 1, 'python');
store.updateLspDiagnostics('file:///test.py', [{ message: 'LSP diag', range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } } }]);
store.updateSpellDiagnostics('file:///test.py', [{ message: 'Spell diag', word: 'helo', range: { start: { line: 0, character: 0 }, end: { line: 0, character: 4 } } }]);
store.updateCompletions('file:///test.py', [{ label: 'print', kind: 3 }]);
store.addSpellWord('customword');

const snapshot = store.snapshot();

assert.strictEqual(snapshot.documents['file:///test.py'].languageId, 'python');
assert.strictEqual(snapshot.diagnostics['file:///test.py'].lsp.length, 1);
assert.strictEqual(snapshot.diagnostics['file:///test.py'].spell.length, 1);
assert.strictEqual(snapshot.completionsPool['file:///test.py'].items.length, 1);
assert.ok(snapshot.spellDictionary.includes('customword'));

console.log('storage.test.js passed');
