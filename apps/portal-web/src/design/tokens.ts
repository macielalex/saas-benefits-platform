// Única fonte de cor do front-end. O architecture gate só permite hexadecimal neste arquivo.
// Cada tenant tem o próprio acento; o restante da interface usa tokens semânticos do tema.
export const tenantTokens: Record<string, { name: string; accent: string; accentHover: string }> = {
  'empresa-a': { name: 'Empresa A', accent: '#0f766e', accentHover: '#115e59' },
  'empresa-b': { name: 'Empresa B', accent: '#7c3aed', accentHover: '#6d28d9' },
};

export const defaultTenantId = 'empresa-a';
