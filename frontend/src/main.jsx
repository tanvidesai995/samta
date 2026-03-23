/**
 * src/main.jsx
 *
 * React application entry point.
 * Mounts the App component into the #root DOM element.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
);
