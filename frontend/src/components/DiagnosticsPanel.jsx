import React from 'react';

function DiagnosticItem({ item, onJump, onApplySuggestion, onAddWord }) {
  const isSpell = item.source === 'spell';
  const suggestion = item.suggestions && item.suggestions.length > 0 ? item.suggestions[0] : null;

  return (
    <div className={`diag-item ${isSpell ? 'spell' : 'lsp'}`}>
      <div className="diag-message">{item.message}</div>
      <div className="diag-actions">
        <button type="button" onClick={() => onJump(item.range)}>Jump</button>
        {suggestion ? (
          <button type="button" onClick={() => onApplySuggestion(item.range, suggestion)}>
            Apply "{suggestion}"
          </button>
        ) : null}
        {isSpell ? (
          <button type="button" onClick={() => onAddWord(item.word)}>
            Add "{item.word}" to dictionary
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function DiagnosticsPanel({ diagnostics, onJump, onApplySuggestion, onAddWord }) {
  const lsp = diagnostics.lsp || [];
  const spell = diagnostics.spell || [];
  const combined = [...lsp, ...spell];

  return (
    <div className="panel">
      <div className="panel-title">Diagnostics</div>
      {combined.length === 0 ? (
        <div className="panel-empty">No diagnostics yet.</div>
      ) : (
        combined.map((item, index) => (
          <DiagnosticItem
            key={`${item.message}-${index}`}
            item={item}
            onJump={onJump}
            onApplySuggestion={onApplySuggestion}
            onAddWord={onAddWord}
          />
        ))
      )}
    </div>
  );
}
