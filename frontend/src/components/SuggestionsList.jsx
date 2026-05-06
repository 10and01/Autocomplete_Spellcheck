import React from 'react';

export default function SuggestionsList({ items, onApply }) {
  const limited = items.slice(0, 12);

  return (
    <div className="panel">
      <div className="panel-title">Completion Preview</div>
      {limited.length === 0 ? (
        <div className="panel-empty">No completion items yet.</div>
      ) : (
        <div className="suggestions">
          {limited.map((item, index) => (
            <button
              type="button"
              className="suggestion"
              key={`${item.label || 'item'}-${index}`}
              onClick={() => onApply(item)}
            >
              <div className="suggestion-main">
                {item.label || item.insertText || 'Completion'}
              </div>
              <div className="suggestion-meta">
                {item.detail || item.kind || 'LSP'}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
