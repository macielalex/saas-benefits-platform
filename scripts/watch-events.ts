// Monitor em tempo real: conecta ao gateway-ws como RH e imprime os eventos de importação.
// Uso: npm run watch           (empresa-a, padrão)
//      TENANT=empresa-b npm run watch
import { io } from 'socket.io-client';

const gateway = process.env.GATEWAY_URL ?? 'http://localhost:4040';
const authApi = process.env.AUTH_URL ?? 'http://localhost:4020';
const tenant = process.env.TENANT ?? 'empresa-a';

const login = await fetch(`${authApi}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ tenantId: tenant, email: `rh@${tenant}.com`, password: '123456' }),
});
if (!login.ok) {
  console.error(`login falhou (${login.status})`);
  process.exit(1);
}
const { accessToken } = await login.json();

const socket = io(gateway, { auth: { token: accessToken }, transports: ['websocket'] });
socket.on('connect', () => console.log(`conectado ao gateway (${tenant}); aguardando eventos…`));
socket.on('connected', (info) => console.log('sessão:', info));
socket.on('import:updated', (e) => {
  const time = new Date().toLocaleTimeString('pt-BR');
  const detail = e.error ? ` erro="${e.error}"` : '';
  const rejected = e.rejected !== undefined ? ` rejeitados=${e.rejected}` : '';
  console.log(`[${time}] import:updated  ${e.importId}  status=${e.status}  tentativas=${e.attempts}${rejected}${detail}`);
});
socket.on('error', (e) => console.error('erro:', e));
socket.on('disconnect', (reason) => console.log('desconectado:', reason));
