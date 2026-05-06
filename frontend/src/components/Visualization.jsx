import React, { useMemo, useState } from 'react';

const NODE_HEIGHT = 36;
const LEVEL_GAP = 70;
const SIBLING_GAP = 24;
const H_PADDING = 28;
const V_PADDING = 20;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatLabel(text, max = 22) {
  if (!text) {
    return '';
  }
  const raw = String(text);
  return raw.length > max ? `${raw.slice(0, max - 1)}…` : raw;
}

function nodeWidth(label) {
  return clamp(label.length * 7 + 28, 90, 220);
}

function trieToNodes(trie, prefix = '') {
  if (!trie || !Array.isArray(trie.children)) {
    return [];
  }
  return trie.children.map((child) => {
    const label = `${prefix}${child.char}${child.terminal ? ' •' : ''} (${child.count})`;
    return {
      label: formatLabel(label, 26),
      children: trieToNodes(child, `${prefix}${child.char}`)
    };
  });
}

function buildTrieTree(title, trie) {
  const rootTrie = trie && Array.isArray(trie.children) ? trie : { children: [] };
  return {
    label: title,
    children: trieToNodes(rootTrie)
  };
}

function computeWidths(node) {
  const children = (node.children || []).map(computeWidths);
  const ownWidth = nodeWidth(node.label);
  if (children.length === 0) {
    return { ...node, children, ownWidth, width: ownWidth };
  }
  const childrenWidth = children.reduce((sum, child) => sum + child.width, 0) + (children.length - 1) * SIBLING_GAP;
  const width = Math.max(ownWidth, childrenWidth);
  return { ...node, children, ownWidth, width };
}

function assignPositions(node, left, depth) {
  const top = depth * LEVEL_GAP;
  const centerX = left + node.width / 2;
  let cursor = left + (node.width - ((node.children || []).reduce((sum, child) => sum + child.width, 0) + (node.children.length - 1) * SIBLING_GAP)) / 2;

  const positionedChildren = (node.children || []).map((child) => {
    const positioned = assignPositions(child, cursor, depth + 1);
    cursor += child.width + SIBLING_GAP;
    return positioned;
  });

  return {
    ...node,
    x: centerX,
    y: top,
    children: positionedChildren
  };
}

function flatten(node, list, edges) {
  list.push(node);
  for (const child of node.children || []) {
    edges.push({
      from: { x: node.x, y: node.y + NODE_HEIGHT / 2 },
      to: { x: child.x, y: child.y - NODE_HEIGHT / 2 }
    });
    flatten(child, list, edges);
  }
}

function TrieGraph({ title, root, onJump }) {
  const [zoom, setZoom] = useState(1);
  const layout = useMemo(() => {
    const rootNode = computeWidths(root);
    const positioned = assignPositions(rootNode, H_PADDING, 0);
    const nodes = [];
    const edges = [];
    flatten(positioned, nodes, edges);
    const depth = Math.max(...nodes.map((node) => node.y / LEVEL_GAP));
    const width = positioned.width + H_PADDING * 2;
    const height = (depth + 1) * LEVEL_GAP + V_PADDING * 2;
    return { nodes, edges, width, height };
  }, [root]);

  function updateZoom(next) {
    setZoom(clamp(next, 0.6, 2));
  }

  return (
    <div className="panel visualizer">
      <div className="visualizer-header">
        <div className="visualizer-title">{title}</div>
        <div className="visualizer-toolbar">
          <span className="visualizer-label">Zoom</span>
          <button type="button" onClick={() => updateZoom(zoom - 0.1)}>-</button>
          <input
            type="range"
            min="0.6"
            max="2"
            step="0.05"
            value={zoom}
            onChange={(event) => updateZoom(Number(event.target.value))}
          />
          <button type="button" onClick={() => updateZoom(zoom + 0.1)}>+</button>
          <span className="visualizer-label">{Math.round(zoom * 100)}%</span>
        </div>
      </div>
      <div
        className="visualizer-canvas"
        onWheel={(event) => {
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            updateZoom(zoom + (event.deltaY > 0 ? -0.1 : 0.1));
          }
        }}
      >
        <svg
          className="tree-svg"
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          style={{ transform: `scale(${zoom})`, transformOrigin: '0 0' }}
        >
          <defs>
            <filter id="treeShadow" x="-50%" y="-50%" width="200%" height="200%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#2a3340" floodOpacity="0.15" />
            </filter>
          </defs>

          {layout.edges.map((edge, index) => (
            <g key={`edge-${index}`}>
              <line
                x1={edge.from.x}
                y1={edge.from.y}
                x2={edge.from.x}
                y2={edge.to.y}
                stroke="#7aa2ff"
                strokeWidth="2"
              />
              <line
                x1={edge.from.x}
                y1={edge.to.y}
                x2={edge.to.x}
                y2={edge.to.y}
                stroke="#7aa2ff"
                strokeWidth="2"
              />
            </g>
          ))}

          {layout.nodes.map((node, index) => (
            <g
              key={`node-${index}`}
              transform={`translate(${node.x - node.ownWidth / 2}, ${node.y - NODE_HEIGHT / 2 + V_PADDING})`}
              className={node.range ? 'tree-node clickable' : 'tree-node'}
              onClick={() => node.range && onJump?.(node.range)}
            >
              <rect
                width={node.ownWidth}
                height={NODE_HEIGHT}
                rx="6"
                ry="6"
                fill="#ffffff"
                stroke="#6ea8ff"
                strokeWidth="2"
                filter="url(#treeShadow)"
              />
              <text
                x={node.ownWidth / 2}
                y={NODE_HEIGHT / 2 + 5}
                textAnchor="middle"
                fontSize="12"
                fill="#1e1c18"
                fontFamily="'IBM Plex Sans', 'Space Grotesk', sans-serif"
              >
                {node.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export default function Visualization({ store, activeUri, onJump }) {
  const autocompleteRoot = buildTrieTree('Autocomplete Trie', store.autocompleteTrie);
  const spellRoot = buildTrieTree('Spell Trie', store.spellTrie);

  return (
    <div className="visualizer-grid">
      <TrieGraph title="Autocomplete Trie" root={autocompleteRoot} onJump={onJump} />
      <TrieGraph title="Spell Trie" root={spellRoot} onJump={onJump} />
    </div>
  );
}
