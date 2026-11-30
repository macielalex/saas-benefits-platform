// URLs dos serviços. Em produção vêm do ambiente de build (VITE_*).
export const AUTH_URL = import.meta.env.VITE_AUTH_URL ?? 'http://localhost:4020';
export const CORE_URL = import.meta.env.VITE_CORE_URL ?? 'http://localhost:4010';
export const BILLING_URL = import.meta.env.VITE_BILLING_URL ?? 'http://localhost:4030';
export const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL ?? 'http://localhost:4040';
export const JAEGER_URL = import.meta.env.VITE_JAEGER_URL ?? 'http://localhost:16686';
