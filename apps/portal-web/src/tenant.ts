import { defaultTenantId, tenantTokens } from './design/tokens';

export type Tenant = { id: string; name: string; accent: string; accentHover: string };

/** Resolve o tenant pelo subdomínio: empresa-a.localhost:5173 → empresa-a. */
export function currentTenant(): Tenant {
  const match = window.location.hostname.match(/^([a-z0-9-]+)\.localhost$/);
  const id = match && tenantTokens[match[1]] ? match[1] : defaultTenantId;
  return { id, ...tenantTokens[id] };
}
