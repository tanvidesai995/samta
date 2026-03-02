/**
 * src/main.jsx
 *
 * React application entry point.
 * Mounts the App component into the #root DOM element.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

// Global reset — minimal baseline styles
const globalStyles = `
  *, *::before, *::after {
    box-sizing: border-box;
  }
  body {
    margin: 0;
    padding: 0;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid #4F46E5;
    outline-offset: 2px;
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.8); }
  }
`;

// Inject global styles
const styleSheet = document.createElement('style');
styleSheet.textContent = globalStyles;
document.head.appendChild(styleSheet);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
