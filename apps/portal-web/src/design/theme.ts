import { extendTheme } from '@chakra-ui/react';
import { currentTenant } from '../tenant';
import { neutral } from './tokens';

// Tema montado a partir do tenant do hostname. Componentes usam colorScheme="brand" e cores de papel/tinta.
const tenant = currentTenant();

export const theme = extendTheme({
  colors: {
    brand: { 500: tenant.accent, 600: tenant.accentHover },
    paper: { 500: neutral.paper },
    ink: { 500: neutral.ink, 700: neutral.inkSoft },
    rule: { 500: neutral.rule },
  },
  fonts: {
    heading: '"Newsreader", Georgia, serif',
    body: '"Public Sans", system-ui, sans-serif',
  },
  fontSizes: {
    xs: '0.8125rem',
    sm: '0.9375rem',
    md: '1rem',
  },
  radii: { none: '0', sm: '2px', md: '4px', lg: '4px' },
  shadows: { sm: 'none', md: 'none', lg: 'none' },
  styles: {
    global: {
      'html, body': { bg: neutral.paper, color: neutral.ink },
      body: { WebkitFontSmoothing: 'antialiased' },
      '*:focus-visible': { outline: `3px solid ${tenant.accent}`, outlineOffset: '2px' },
    },
  },
  components: {
    Button: {
      baseStyle: { fontWeight: 600, borderRadius: 'sm' },
      defaultProps: { colorScheme: 'brand' },
    },
    Heading: {
      baseStyle: { fontWeight: 500, letterSpacing: '-0.01em', color: neutral.ink },
    },
    Table: {
      variants: {
        ledger: {
          table: { fontVariantNumeric: 'tabular-nums' },
          th: {
            color: neutral.inkSoft,
            fontWeight: 600,
            textTransform: 'none',
            letterSpacing: 'normal',
            fontSize: 'sm',
            borderBottomWidth: '1px',
            borderColor: neutral.ink,
          },
          td: { borderBottomWidth: '1px', borderColor: neutral.rule, fontSize: 'sm' },
          tbody: { tr: { _last: { td: { borderBottomWidth: '1px', borderColor: neutral.ink } } } },
        },
      },
      defaultProps: { variant: 'ledger' },
    },
  },
});
