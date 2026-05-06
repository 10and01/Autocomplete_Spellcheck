const dictionary = require('dictionary-en');
const nspell = require('nspell');

function loadDictionary() {
  return new Promise((resolve, reject) => {
    dictionary((error, dict) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(nspell(dict));
    });
  });
}

function getLineOffsets(text) {
  const offsets = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') {
      offsets.push(i + 1);
    }
  }
  return offsets;
}

function offsetToPosition(lineOffsets, index) {
  let low = 0;
  let high = lineOffsets.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lineOffsets[mid] <= index) {
      if (mid === lineOffsets.length - 1 || lineOffsets[mid + 1] > index) {
        return { line: mid, character: index - lineOffsets[mid] };
      }
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return { line: 0, character: index };
}

function scanRanges(text) {
  const stringRanges = [];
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
        stringRanges.push({ start, end: i + 3 });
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
      stringRanges.push({ start, end: i + 1 });
      state = null;
      i += 1;
      continue;
    }

    i += 1;
  }

  return { stringRanges };
}

function collectWords(text, ranges) {
  const results = [];
  const wordRegex = /[A-Za-z]{3,}/g;

  for (const range of ranges) {
    const segment = text.slice(range.start, range.end);
    let match;
    while ((match = wordRegex.exec(segment)) !== null) {
      const word = match[0];
      const start = range.start + match.index;
      const end = start + word.length;
      results.push({ word, start, end });
    }
  }

  return results;
}

async function createSpellchecker() {
  const spell = await loadDictionary();

  function addWord(word) {
    spell.add(String(word || '').toLowerCase());
  }

  function check(text) {
    const { stringRanges } = scanRanges(text);
    const lineOffsets = getLineOffsets(text);
    const targets = collectWords(text, [...stringRanges]);

    const diagnostics = [];
    for (const target of targets) {
      const word = target.word;
      const lower = word.toLowerCase();
      if (spell.correct(lower)) {
        continue;
      }
      const startPos = offsetToPosition(lineOffsets, target.start);
      const endPos = offsetToPosition(lineOffsets, target.end);
      diagnostics.push({
        source: 'spell',
        word,
        message: `Possible misspelling: ${word}`,
        suggestions: spell.suggest(lower).slice(0, 5),
        range: {
          start: startPos,
          end: endPos
        }
      });
    }

    return diagnostics;
  }

  return {
    check,
    addWord
  };
}

module.exports = {
  createSpellchecker
};
