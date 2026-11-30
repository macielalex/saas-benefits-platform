import { useQuery } from '@tanstack/react-query';
import { Badge, Box, Heading, Table, Tbody, Td, Text, Th, Thead, Tr } from '@chakra-ui/react';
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

  return (
    <Box bg="white" p={6} rounded="lg" shadow="sm">
      <Heading size="md" mb={4}>
        Faturas
      </Heading>
      {invoices.isLoading && <Text color="gray.600">Carregando…</Text>}
      {invoices.isError && <Text color="red.600">Não foi possível carregar as faturas.</Text>}
      {invoices.data && invoices.data.length === 0 && <Text color="gray.600">Nenhuma fatura ainda.</Text>}
      {invoices.data && invoices.data.length > 0 && (
        <Table size="sm">
          <Thead>
            <Tr>
              <Th>Competência</Th>
              <Th isNumeric>Valor</Th>
              <Th>Situação</Th>
            </Tr>
          </Thead>
          <Tbody>
            {invoices.data.map((inv) => (
              <Tr key={inv.id}>
                <Td>{inv.period}</Td>
                <Td isNumeric>{brl(inv.amountCents)}</Td>
                <Td>
                  <Badge colorScheme={inv.status === 'PAID' ? 'green' : 'orange'}>
                    {inv.status === 'PAID' ? 'Paga' : 'Em aberto'}
                  </Badge>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      )}
    </Box>
  );
}
