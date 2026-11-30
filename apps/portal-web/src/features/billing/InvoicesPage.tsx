import { useQuery } from '@tanstack/react-query';
import { Badge, Box, Heading, SimpleGrid, Stack, Stat, StatLabel, StatNumber, Table, Tbody, Td, Text, Th, Thead, Tooltip, Tr } from '@chakra-ui/react';
import { api } from '../../lib/api';
import { BILLING_URL } from '../../lib/config';

type Invoice = {
  id: string;
  period: string;
  amountCents: number;
  status: 'OPEN' | 'PAID';
  paidAt: string | null;
};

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
    <Stack spacing={8}>
      <Box>
        <Heading size="lg" mb={1}>
          Faturas
        </Heading>
        <Text color="gray.600">
          Cobranças mensais dos benefícios. Cada fatura corresponde a uma competência (o mês de referência).
        </Text>
      </Box>

      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
        <Stat bg="white" p={5} rounded="lg" shadow="sm" borderWidth="1px" borderColor="gray.100">
          <StatLabel>Em aberto</StatLabel>
          <StatNumber>{brl(openTotal)}</StatNumber>
          <Text fontSize="xs" color="gray.600">Aguardando pagamento.</Text>
        </Stat>
        <Stat bg="white" p={5} rounded="lg" shadow="sm" borderWidth="1px" borderColor="gray.100">
          <StatLabel>Pagas</StatLabel>
          <StatNumber>{brl(paidTotal)}</StatNumber>
          <Text fontSize="xs" color="gray.600">Pagamento confirmado pelo provedor.</Text>
        </Stat>
      </SimpleGrid>

      <Box bg="white" p={6} rounded="lg" shadow="sm" borderWidth="1px" borderColor="gray.100">
        <Text fontSize="sm" color="gray.600" mb={4}>
          No mês em que um beneficiário entra no plano, a cobrança é proporcional aos dias restantes. Nos meses
          seguintes, o valor é integral.
        </Text>

        {invoices.isLoading && <Text color="gray.600">Carregando…</Text>}
        {invoices.isError && <Text color="red.600">Não foi possível carregar as faturas. Tente atualizar a página.</Text>}
        {invoices.data && invoices.data.length === 0 && (
          <Box textAlign="center" py={8} color="gray.600">
            <Text fontWeight="medium">Nenhuma fatura ainda.</Text>
            <Text fontSize="sm">As faturas aparecem quando um beneficiário é incluído em um plano.</Text>
          </Box>
        )}
        {data.length > 0 && (
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>Competência</Th>
                <Th isNumeric>Valor</Th>
                <Th>Situação</Th>
              </Tr>
            </Thead>
            <Tbody>
              {data.map((inv) => (
                <Tr key={inv.id}>
                  <Td>{inv.period}</Td>
                  <Td isNumeric>{brl(inv.amountCents)}</Td>
                  <Td>
                    <Tooltip label={inv.status === 'PAID' ? 'Pagamento confirmado.' : 'Aguardando pagamento.'}>
                      <Badge colorScheme={inv.status === 'PAID' ? 'green' : 'orange'}>
                        {inv.status === 'PAID' ? 'Paga' : 'Em aberto'}
                      </Badge>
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
