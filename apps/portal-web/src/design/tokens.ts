// Única fonte de cor do front-end. O architecture gate só permite hexadecimal neste arquivo.
// Papel e tinta são neutros do produto; o acento muda por tenant.

export const neutral = {
  paper: '#F2F5F4',
  surface: '#FFFFFF',
  ink: '#1B2A2F',
  inkSoft: '#4A5B60',
  rule: '#D5DEDB',
  ok: '#2F6B4F',
  warn: '#8A5A00',
  err: '#A3282B',
};

export const tenantTokens: Record<string, { name: string; accent: string; accentHover: string }> = {
  'empresa-a': { name: 'Empresa A', accent: '#0F766E', accentHover: '#0B5E58' },
  'empresa-b': { name: 'Empresa B', accent: '#6D3FC9', accentHover: '#5A2FB0' },
};

export const defaultTenantId = 'empresa-a';
