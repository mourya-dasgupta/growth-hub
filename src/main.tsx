import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { config, isConfigured } from './config';
import { createApi } from './lib/api';
import { setStore, Store } from './lib/store';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/app.css';

const store = new Store(isConfigured() ? createApi(config.url, config.publishableKey) : null);
setStore(store);
void store.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      onReset={() => {
        const n = store.syncer.state.queue.length;
        if (n > 0 && !window.confirm(`${n} edit${n === 1 ? ' has' : 's have'} not synced yet and will be lost. Sign out anyway?`)) return;
        void store.signOut().then(() => window.location.reload());
      }}
    >
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
