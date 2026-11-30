import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Heading,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Textarea,
  Th,
  Thead,
  Tr,
} from '@chakra-ui/react';
import { api, ApiError } from '../../lib/api';
import { CORE_URL } from '../../lib/config';
import { queryClient } from '../../lib/query';

type ImportRow = {
  id: string;
  status: 'PROCESSING' | 'DONE' | 'FAILED';
  attempts: number;
  rejected: number;
  last_error: string | null;
  beneficiaries: number;
  created_at: string;
};

const statusLabel: Record<ImportRow['status'], string> = {
  PROCESSING: 'Processando',
  DONE: 'Concluída',
  FAILED: 'Falhou',
};
const statusColor: Record<ImportRow['status'], string> = { PROCESSING: 'orange', DONE: 'green', FAILED: 'red' };

const sample = ['matricula,nome,cargo', '1001,Ana Souza,Analista', '1002,Bruno Lima,Coordenador'].join('\n');

export function ImportsPage() {
  const [csv, setCsv] = useState(sample);

  const imports = useQuery({
    queryKey: ['imports'],
    queryFn: () => api<ImportRow[]>(CORE_URL, '/imports'),
  });

  const send = useMutation({
    mutationFn: (body: string) =>
      api<{ importId: string }>(CORE_URL, '/beneficiaries/import', {
        method: 'POST',
        headers: { 'content-type': 'text/csv' },
        body,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['imports'] }),
  });

  return (
    <Stack spacing={8}>
      <Box bg="white" p={6} rounded="lg" shadow="sm">
        <Heading size="md" mb={2}>
          Nova importação
        </Heading>
        <Text fontSize="sm" color="gray.600" mb={4}>
          Cole um CSV com as colunas matricula, nome e cargo. O andamento aparece abaixo em tempo real.
        </Text>
        <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={6} fontFamily="mono" fontSize="sm" />
        <Button mt={4} colorScheme="brand" onClick={() => send.mutate(csv)} isLoading={send.isPending}>
          Enviar importação
        </Button>
        {send.isError && (
          <Alert status="error" mt={4} rounded="md">
            <AlertIcon />
            {send.error instanceof ApiError ? send.error.message : 'Falha ao enviar a importação.'}
          </Alert>
        )}
      </Box>

      <Box bg="white" p={6} rounded="lg" shadow="sm">
        <Heading size="md" mb={4}>
          Importações recentes
        </Heading>
        {imports.isLoading && <Text color="gray.600">Carregando…</Text>}
        {imports.data && imports.data.length === 0 && <Text color="gray.600">Nenhuma importação ainda.</Text>}
        {imports.data && imports.data.length > 0 && (
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>Enviada em</Th>
                <Th>Status</Th>
                <Th isNumeric>Tentativas</Th>
                <Th isNumeric>Beneficiários</Th>
                <Th isNumeric>Rejeitados</Th>
                <Th>Último erro</Th>
              </Tr>
            </Thead>
            <Tbody>
              {imports.data.map((row) => (
                <Tr key={row.id}>
                  <Td whiteSpace="nowrap">{new Date(row.created_at).toLocaleString('pt-BR')}</Td>
                  <Td>
                    <Badge colorScheme={statusColor[row.status]}>{statusLabel[row.status]}</Badge>
                  </Td>
                  <Td isNumeric>{row.attempts}</Td>
                  <Td isNumeric>{row.beneficiaries}</Td>
                  <Td isNumeric>{row.rejected}</Td>
                  <Td maxW="260px" isTruncated title={row.last_error ?? ''}>
                    {row.last_error ?? '—'}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Box>
    </Stack>
  );
}
