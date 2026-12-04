import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import './theme/tokens.css';
import './index.css';
import { AuthGate } from './auth/AuthGate';
import { ThemeProvider } from './theme/ThemeProvider';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <AuthGate />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);
