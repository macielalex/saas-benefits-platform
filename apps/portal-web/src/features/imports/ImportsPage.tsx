import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  ListItem,
  OrderedList,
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
import { neutral } from '../../design/tokens';
import { DEMO } from '../../lib/demo';
import { api, ApiError } from '../../lib/api';
import { CORE_URL } from '../../lib/config';
import { queryClient } from '../../lib/query';
import { CSV_TEMPLATE, countDataRows, friendlyError } from '../../lib/import-messages';

type ImportRow = {
  id: string;
  status: 'PROCESSING' | 'DONE' | 'FAILED';
  attempts: number;
  rejected: number;
  imported: number;
  last_error: string | null;
  created_at: string;
};

const statusInfo: Record<ImportRow['status'], { label: string; dot: 'ok' | 'warn' | 'err'; help: string }> = {
  PROCESSING: {
    label: 'Processando',
    dot: 'warn',
    help: 'Em andamento. Se houver erro, o sistema tenta de novo automaticamente.',
  },
  DONE: { label: 'Concluída', dot: 'ok', help: 'Os beneficiários válidos foram gravados.' },
  FAILED: {
    label: 'Falhou',
    dot: 'err',
    help: 'Não foi possível processar após 3 tentativas. Corrija o arquivo e envie uma nova importação.',
  },
};

const dotColor: Record<'ok' | 'warn' | 'err', string> = { ok: neutral.ok, warn: neutral.warn, err: neutral.err };

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'modelo-beneficiarios.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function Status({ status }: { status: ImportRow['status'] }) {
  const info = statusInfo[status];
  return (
    <Tooltip label={info.help}>
      <HStack spacing={2} display="inline-flex">
        <Box as="span" w="8px" h="8px" borderRadius="full" bg={dotColor[info.dot]} aria-hidden="true" />
        <Text as="span" fontWeight={500}>
          {info.label}
        </Text>
      </HStack>
    </Tooltip>
  );
}

export function ImportsPage() {
  const [csv, setCsv] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const rows = countDataRows(csv);

  const imports = useQuery({
    queryKey: ['imports'],
    queryFn: () => api<ImportRow[]>(CORE_URL, '/imports'),
    // Na demonstração não há gateway: a lista é consultada periodicamente.
    refetchInterval: DEMO ? 1500 : false,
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
        description: 'O andamento aparece na lista abaixo e se atualiza sozinho.',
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
    <Stack spacing={12}>
      <Box>
        <Heading as="h1" fontSize={{ base: '3xl', md: '4xl' }} mb={2}>
          Importar beneficiários
        </Heading>
        <Text color="ink.700" maxW="36rem">
          Envie a lista de colaboradores para incluí-los nos benefícios da empresa.
        </Text>
      </Box>

      <Box as="section" aria-labelledby="como-usar">
        <Heading as="h2" id="como-usar" fontSize="xl" mb={4}>
          Antes de enviar
        </Heading>
        <OrderedList spacing={2} pl={1} color="ink.700" fontSize="sm" maxW="40rem">
          <ListItem>
            Use as colunas <strong>matricula</strong>, <strong>nome</strong> e <strong>cargo</strong>, nessa ordem.
          </ListItem>
          <ListItem>Matrícula com pelo menos 4 números e nome preenchido. Linhas fora dessas regras são rejeitadas.</ListItem>
          <ListItem>Depois do envio, acompanhe o status na lista de importações.</ListItem>
        </OrderedList>
        <HStack spacing={4} mt={5} flexWrap="wrap">
          <Button variant="outline" size="sm" onClick={downloadTemplate}>
            Baixar modelo CSV
          </Button>
          <Button variant="ghost" size="sm" onClick={() => fileInput.current?.click()}>
            Escolher arquivo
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
          mt={5}
          aria-label="Conteúdo do arquivo CSV"
          placeholder={CSV_TEMPLATE}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={7}
          bg="white"
          fontFamily="mono"
          fontSize="sm"
          borderRadius="sm"
        />
        <Flex justify="space-between" align="center" mt={4} gap={4} flexWrap="wrap">
          <Text fontSize="sm" color="ink.700">
            {rows === 0 ? 'Nenhum registro para enviar ainda.' : `${rows} registro(s) prontos para envio.`}
          </Text>
          <Button onClick={() => send.mutate(csv)} isLoading={send.isPending} isDisabled={rows === 0}>
            Enviar importação
          </Button>
        </Flex>

        {send.isError && (
          <Alert status="error" mt={4} variant="left-accent" fontSize="sm">
            <AlertIcon />
            {send.error instanceof ApiError && send.error.status === 400
              ? 'O arquivo está vazio. Adicione os registros e tente de novo.'
              : send.error instanceof ApiError && send.error.status === 401
                ? 'Sua sessão expirou. Entre novamente para continuar.'
                : send.error instanceof ApiError
                ? `O servidor respondeu com erro ${send.error.status}. Tente de novo; se continuar, informe este código ao suporte.`
                : 'Sem conexão com o servidor de importação. Verifique a rede e tente de novo.'}
          </Alert>
        )}
      </Box>

      <Box as="section" aria-labelledby="recentes">
        <Heading as="h2" id="recentes" fontSize="xl" mb={1}>
          Importações recentes
        </Heading>
        <Text fontSize="sm" color="ink.700" mb={5}>
          Passe o cursor sobre o status para ver o que ele significa.
        </Text>

        {imports.isLoading && <Text color="ink.700">Carregando…</Text>}
        {imports.isError && <Text color="err">Não foi possível carregar as importações.</Text>}
        {imports.data && imports.data.length === 0 && (
          <Box py={10} borderTopWidth="1px" borderColor="ink.500">
            <Text fontWeight={600}>Nenhuma importação ainda.</Text>
            <Text fontSize="sm" color="ink.700">Envie o primeiro arquivo acima para ver o resultado aqui.</Text>
          </Box>
        )}
        {imports.data && imports.data.length > 0 && (
          <Table size="sm" variant="ledger">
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
                  <Tooltip label="Linhas fora das regras. Não são gravadas.">
                    <span>Rejeitados</span>
                  </Tooltip>
                </Th>
                <Th>Detalhe</Th>
              </Tr>
            </Thead>
            <Tbody>
              {imports.data.map((row) => {
                const problem = friendlyError(row.last_error);
                return (
                  <Tr key={row.id}>
                    <Td whiteSpace="nowrap">{new Date(row.created_at).toLocaleString('pt-BR')}</Td>
                    <Td>
                      <Status status={row.status} />
                    </Td>
                    <Td isNumeric>{row.attempts}</Td>
                    <Td isNumeric>{row.status === 'DONE' ? row.imported : '—'}</Td>
                    <Td isNumeric>{row.status === 'DONE' ? row.rejected : '—'}</Td>
                    <Td maxW="300px" whiteSpace="normal" color={problem ? 'err' : 'ink.700'}>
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
