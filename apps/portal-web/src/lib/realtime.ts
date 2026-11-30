import { io, type Socket } from 'socket.io-client';
import { GATEWAY_URL } from './config';
import { queryClient } from './query';

let socket: Socket | null = null;

/** Conecta ao gateway-ws. Eventos de importação invalidam o cache e a tela recarrega sozinha. */
export function connectRealtime(token: string): void {
  disconnectRealtime();
  socket = io(GATEWAY_URL, { auth: { token }, transports: ['websocket'] });
  socket.on('import:updated', () => {
    queryClient.invalidateQueries({ queryKey: ['imports'] });
  });
}

export function disconnectRealtime(): void {
  socket?.disconnect();
  socket = null;
}
