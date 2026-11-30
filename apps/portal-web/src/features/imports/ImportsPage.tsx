import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Heading,
  HStack,
  List,
  ListItem,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Textarea,
  Th,
  Thead,
  Tooltip,
  Tr,
  useToast,
} from '@chakra-ui/react';
import { api, ApiError } from '../../lib/api';
import { CORE_URL } from '../../lib/config';
import { queryClient } from '../../lib/query';
import { CSV_TEMPLATE, countDataRows, friendlyError } from './messages';

type ImportRow = {
  id: string;
  status: 'PROCESSING' | 'DONE' | 'FAILED';
  attempts: number;
  rejected: number;
  imported: number;
  last_error: string | null;
  created_at: string;
};

const statusInfo: Record<ImportRow['status'], { label: string; color: string; help: string }> = {
  PROCESSING: {
    label: 'Processando',
    color: 'orange',
    help: 'Em andamento. Se houver erro, o sistema tenta de novo automaticamente.',
  },
  DONE: { label: 'Concluída', color: 'green', help: 'Os beneficiários válidos foram gravados.' },
  FAILED: {
    label: 'Falhou',
    color: 'red',
    help: 'Não foi possível processar após 3 tentativas. Corrija o arquivo e envie uma nova importação.',
  },
};

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'modelo-beneficiarios.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportsPage() {
  const [csv, setCsv] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const rows = countDataRows(csv);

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
    onSuccess: () => {
      toast({
        title: 'Importação enviada',
        description: 'Acompanhe o andamento na lista abaixo. Ela se atualiza sozinha.',
        status: 'success',
        duration: 5000,
        isClosable: true,
      });
      setCsv('');
      if (fileInput.current) fileInput.current.value = '';
      queryClient.invalidateQueries({ queryKey: ['imports'] });
    },
  });

  async function loadFile(file: File | undefined) {
    if (!file) return;
    setCsv(await file.text());
  }

  return (
    <Stack spacing={8}>
      <Box>
        <Heading size="lg" mb={1}>
          Importar beneficiários
        </Heading>
        <Text color="gray.600">Envie a lista de colaboradores para incluí-los nos benefícios da empresa.</Text>
      </Box>

      <Box bg="white" p={6} rounded="lg" shadow="sm" borderWidth="1px" borderColor="gray.100">
        <Heading size="sm" mb={3}>
          Como usar
        </Heading>
        <List spacing={2} fontSize="sm" color="gray.700" mb={4} styleType="decimal" ml={5}>
          <ListItem>
            Prepare um arquivo CSV com as colunas <strong>matricula</strong>, <strong>nome</strong> e{' '}
            <strong>cargo</strong>. Baixe o modelo se preferir.
          </ListItem>
          <ListItem>Envie o arquivo ou cole o conteúdo na caixa de texto.</ListItem>
          <ListItem>Acompanhe o status na lista de importações recentes.</ListItem>
        </List>
        <Alert status="info" rounded="md" fontSize="sm" mb={4}>
          <AlertIcon />
          Matrícula com pelo menos 4 números e nome preenchido. Linhas fora dessas regras não são gravadas e
          aparecem como <strong>rejeitadas</strong>.
        </Alert>
        <HStack spacing={3} mb={4} flexWrap="wrap">
          <Button size="sm" variant="outline" colorScheme="brand" onClick={downloadTemplate}>
            Baixar modelo CSV
          </Button>
          <Button size="sm" variant="ghost" onClick={() => fileInput.current?.click()}>
            Escolher arquivo…
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => loadFile(e.target.files?.[0])}
          />
        </HStack>

        <Textarea
          aria-label="Conteúdo do arquivo CSV"
          placeholder={CSV_TEMPLATE}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={7}
          fontFamily="mono"
          fontSize="sm"
        />
        <HStack justify="space-between" mt={3}>
          <Text fontSize="sm" color="gray.600">
            {rows === 0 ? 'Nenhum registro para enviar ainda.' : `${rows} registro(s) prontos para envio.`}
          </Text>
          <Button
            colorScheme="brand"
            onClick={() => send.mutate(csv)}
            isLoading={send.isPending}
            isDisabled={rows === 0}
          >
            Enviar importação
          </Button>
        </HStack>

        {send.isError && (
          <Alert status="error" mt={4} rounded="md">
            <AlertIcon />
            {send.error instanceof ApiError && send.error.status === 400
              ? 'O arquivo está vazio. Adicione os registros e tente de novo.'
              : 'Não foi possível enviar a importação. Tente novamente.'}
          </Alert>
        )}
      </Box>

      <Box bg="white" p={6} rounded="lg" shadow="sm" borderWidth="1px" borderColor="gray.100">
        <Heading size="sm" mb={1}>
          Importações recentes
        </Heading>
        <HStack spacing={4} mb={4} fontSize="xs" color="gray.600" flexWrap="wrap">
          {(Object.keys(statusInfo) as ImportRow['status'][]).map((s) => (
            <Text key={s}>
              <Badge colorScheme={statusInfo[s].color} mr={1}>
                {statusInfo[s].label}
              </Badge>
              {statusInfo[s].help}
            </Text>
          ))}
        </HStack>

        {imports.isLoading && <Text color="gray.600">Carregando…</Text>}
        {imports.isError && <Text color="red.600">Não foi possível carregar as importações.</Text>}
        {imports.data && imports.data.length === 0 && (
          <Box textAlign="center" py={8} color="gray.600">
            <Text fontWeight="medium">Nenhuma importação ainda.</Text>
            <Text fontSize="sm">Envie o primeiro arquivo acima para ver o resultado aqui.</Text>
          </Box>
        )}
        {imports.data && imports.data.length > 0 && (
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>Enviada em</Th>
                <Th>Status</Th>
                <Th isNumeric>
                  <Tooltip label="Tentativas de processamento. Passam de 3 quando a importação é reprocessada.">
                    <span>Tentativas</span>
                  </Tooltip>
                </Th>
                <Th isNumeric>
                  <Tooltip label="Beneficiários válidos gravados por esta importação.">
                    <span>Gravados</span>
                  </Tooltip>
                </Th>
                <Th isNumeric>
                  <Tooltip label="Linhas fora das regras (matrícula ou nome inválidos). Não são gravadas.">
                    <span>Rejeitados</span>
                  </Tooltip>
                </Th>
                <Th>O que aconteceu</Th>
              </Tr>
            </Thead>
            <Tbody>
              {imports.data.map((row) => {
                const info = statusInfo[row.status];
                const problem = friendlyError(row.last_error);
                return (
                  <Tr key={row.id}>
                    <Td whiteSpace="nowrap">{new Date(row.created_at).toLocaleString('pt-BR')}</Td>
                    <Td>
                      <Tooltip label={info.help}>
                        <Badge colorScheme={info.color}>{info.label}</Badge>
                      </Tooltip>
                    </Td>
                    <Td isNumeric>{row.attempts}</Td>
                    <Td isNumeric>{row.status === 'DONE' ? row.imported : '—'}</Td>
                    <Td isNumeric>{row.status === 'DONE' ? row.rejected : '—'}</Td>
                    <Td maxW="300px" whiteSpace="normal" fontSize="sm" color={problem ? 'red.700' : 'gray.600'}>
                      {row.status === 'DONE' ? 'Concluída sem problemas.' : problem ?? 'Aguardando processamento.'}
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
        )}
      </Box>
    </Stack>
  );
}
