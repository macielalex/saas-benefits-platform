import { useQuery } from '@tanstack/react-query';
import { Box, Flex, Heading, Stack, Table, Tbody, Td, Text, Th, Thead, Tooltip, Tr } from '@chakra-ui/react';
import { api } from '../../lib/api';
import { BILLING_URL } from '../../lib/config';

type Invoice = {
  id: string;
  period: string;
  amountCents: number;
  status: 'OPEN' | 'PAID';
  paidAt: string | null;
};

// "2026-11" → "novembro de 2026"
function competencia(period: string): string {
  const [year, month] = period.split('-').map(Number);
  const name = new Date(Date.UTC(year, month - 1, 1)).toLocaleString('pt-BR', { month: 'long', timeZone: 'UTC' });
  return `${name} de ${year}`;
}

const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function InvoicesPage() {
  const invoices = useQuery({
    queryKey: ['invoices'],
    queryFn: () => api<Invoice[]>(BILLING_URL, '/invoices'),
  });

  const data = invoices.data ?? [];
  const openTotal = data.filter((i) => i.status === 'OPEN').reduce((sum, i) => sum + i.amountCents, 0);
  const paidTotal = data.filter((i) => i.status === 'PAID').reduce((sum, i) => sum + i.amountCents, 0);

  return (
    <Stack spacing={12}>
      <Box>
        <Heading as="h1" fontSize={{ base: '3xl', md: '4xl' }} mb={2}>
          Faturas
        </Heading>
        <Text color="ink.700" maxW="36rem">
          Cobranças mensais dos benefícios. Cada fatura corresponde a uma competência, o mês de referência.
        </Text>
      </Box>

      <Flex gap={{ base: 8, md: 16 }} flexWrap="wrap" borderTopWidth="1px" borderColor="ink.500" pt={6}>
        <Box>
          <Text fontSize="sm" color="ink.700">Em aberto</Text>
          <Text fontFamily="heading" fontSize="4xl" lineHeight="1.1" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {brl(openTotal)}
          </Text>
          <Text fontSize="xs" color="ink.700">Aguardando pagamento.</Text>
        </Box>
        <Box>
          <Text fontSize="sm" color="ink.700">Pagas</Text>
          <Text fontFamily="heading" fontSize="4xl" lineHeight="1.1" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {brl(paidTotal)}
          </Text>
          <Text fontSize="xs" color="ink.700">Pagamento confirmado pelo provedor.</Text>
        </Box>
      </Flex>

      <Box>
        <Text fontSize="sm" color="ink.700" mb={5} maxW="40rem">
          No mês em que um beneficiário entra no plano, a cobrança é proporcional aos dias restantes. Nos meses
          seguintes, o valor é integral.
        </Text>

        {invoices.isLoading && <Text color="ink.700">Carregando…</Text>}
        {invoices.isError && <Text color="err">Não foi possível carregar as faturas. Atualize a página.</Text>}
        {invoices.data && invoices.data.length === 0 && (
          <Box py={10} borderTopWidth="1px" borderColor="ink.500">
            <Text fontWeight={600}>Nenhuma fatura ainda.</Text>
            <Text fontSize="sm" color="ink.700">As faturas aparecem quando um beneficiário é incluído em um plano.</Text>
          </Box>
        )}
        {data.length > 0 && (
          <Table size="sm" variant="ledger">
            <Thead>
              <Tr>
                <Th>Competência</Th>
                <Th isNumeric textAlign="right">Valor</Th>
                <Th>Situação</Th>
              </Tr>
            </Thead>
            <Tbody>
              {data.map((inv) => (
                <Tr key={inv.id}>
                  <Td>{competencia(inv.period)}</Td>
                  <Td isNumeric textAlign="right">{brl(inv.amountCents)}</Td>
                  <Td>
                    <Tooltip label={inv.status === 'PAID' ? 'Pagamento confirmado.' : 'Aguardando pagamento.'}>
                      <Text as="span" fontWeight={500}>
                        {inv.status === 'PAID' ? 'Paga' : 'Em aberto'}
                      </Text>
                    </Tooltip>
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
