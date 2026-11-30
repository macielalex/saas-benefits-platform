import { useEffect, useState, useSyncExternalStore } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Center, Spinner } from '@chakra-ui/react';
import { getToken, refreshSession, subscribe } from './lib/session';
import { connectRealtime, disconnectRealtime } from './lib/realtime';
import { Layout } from './components/Layout';
import { LoginPage } from './features/auth/LoginPage';
import { ImportsPage } from './features/imports/ImportsPage';
import { InvoicesPage } from './features/billing/InvoicesPage';
import { ArchitecturePage } from './features/architecture/ArchitecturePage';
import { MonitoringPage } from './features/monitoring/MonitoringPage';

export default function App() {
  const token = useSyncExternalStore(subscribe, getToken);
  const [restoring, setRestoring] = useState(true);

  // Ao abrir a página, tenta restaurar a sessão pelo cookie de refresh.
  useEffect(() => {
    refreshSession()
      .catch(() => undefined)
      .finally(() => setRestoring(false));
  }, []);

  // Conexão em tempo real acompanha a sessão.
  useEffect(() => {
    if (token) connectRealtime(token);
    else disconnectRealtime();
  }, [token]);

  if (restoring) {
    return (
      <Center minH="100vh">
        <Spinner color="brand.500" />
      </Center>
    );
  }

  if (!token) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/importacoes" replace />} />
        <Route path="/importacoes" element={<ImportsPage />} />
        <Route path="/faturas" element={<InvoicesPage />} />
        <Route path="/arquitetura" element={<ArchitecturePage />} />
        <Route path="/monitoramento" element={<MonitoringPage />} />
        <Route path="*" element={<Navigate to="/importacoes" replace />} />
      </Routes>
    </Layout>
  );
}
