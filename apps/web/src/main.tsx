import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/theme.css';
import { createApi } from './api/create-api';
import { createRequester } from './api/request';
import { ApiProvider } from './api/use-api';
import { StoreProvider } from './state/use-store';
import { App } from './app';

const api = createApi(createRequester((input, init) => fetch(input, init)));

createRoot(document.getElementById('root')!).render(
  <ApiProvider api={api}>
    <StoreProvider>
      <App />
    </StoreProvider>
  </ApiProvider>,
);
