import { extendTheme } from '@chakra-ui/react';
import { currentTenant } from '../tenant';

// Tema montado a partir do tenant do hostname. Componentes usam colorScheme="brand" e nunca cor direta.
const tenant = currentTenant();

export const theme = extendTheme({
  colors: {
    brand: {
      500: tenant.accent,
      600: tenant.accentHover,
    },
  },
  fonts: {
    heading: 'system-ui, sans-serif',
    body: 'system-ui, sans-serif',
  },
});
