import React from 'react';
import ReactDOM from 'react-dom/client';
import { ChakraProvider } from '@chakra-ui/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { DEMO, installDemoFetch } from './lib/demo';
import App from './App';
import { theme } from './design/theme';
import { queryClient } from './lib/query';

// Demonstração estática: sem servidor para resolver rotas, o roteamento usa o hash (#/importacoes).
if (DEMO) installDemoFetch();
const Router = DEMO ? HashRouter : BrowserRouter;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ChakraProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <Router>
          <App />
        </Router>
      </QueryClientProvider>
    </ChakraProvider>
  </React.StrictMode>,
);
