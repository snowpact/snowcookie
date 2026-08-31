import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';

// Import the library styles (source for hot-reload)
import '../../src/styles/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
