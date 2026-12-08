import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { config, isConfigured } from './config';
import { createApi } from './lib/api';
import { setStore, Store } from './lib/store';
import './styles/tokens.css';
import './styles/app.css';

const store = new Store(isConfigured() ? createApi(config.url, config.publishableKey) : null);
setStore(store);
void store.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
