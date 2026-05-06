import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

function renderFatal(error) {
  const root = document.getElementById('root');
  if (!root) {
    return;
  }
  root.innerHTML = '';
  const pre = document.createElement('pre');
  pre.style.whiteSpace = 'pre-wrap';
  pre.style.padding = '20px';
  pre.style.color = '#b91c1c';
  pre.textContent = `Runtime error:\n${error?.stack || error}`;
  root.appendChild(pre);
}

window.addEventListener('error', (event) => {
  renderFatal(event.error || event.message);
});

window.addEventListener('unhandledrejection', (event) => {
  renderFatal(event.reason || event);
});

try {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  renderFatal(error);
}
