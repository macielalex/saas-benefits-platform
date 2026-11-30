import type { ReactNode } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { Box, Button, Container, Flex, HStack, Link, Text } from '@chakra-ui/react';
import { AUTH_URL } from '../lib/config';
import { setToken } from '../lib/session';
import { currentTenant } from '../tenant';

const nav = [
  { to: '/importacoes', label: 'Importações' },
  { to: '/faturas', label: 'Faturas' },
];

export function Layout({ children }: { children: ReactNode }) {
  const tenant = currentTenant();
  const location = useLocation();

  async function logout() {
    await fetch(`${AUTH_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
    setToken(null);
  }

  return (
    <Box minH="100vh" bg="gray.50">
      <Box bg="white" borderBottomWidth="1px" px={6} py={3}>
        <Flex align="center" justify="space-between" maxW="960px" mx="auto">
          <HStack spacing={8}>
            <Text fontWeight="bold" color="brand.500">
              {tenant.name}
            </Text>
            <HStack spacing={5}>
              {nav.map((item) => (
                <Link
                  key={item.to}
                  as={RouterLink}
                  to={item.to}
                  fontWeight={location.pathname === item.to ? 'bold' : 'normal'}
                  color={location.pathname === item.to ? 'brand.500' : 'gray.600'}
                >
                  {item.label}
                </Link>
              ))}
            </HStack>
          </HStack>
          <Button size="sm" variant="outline" colorScheme="brand" onClick={logout}>
            Sair
          </Button>
        </Flex>
      </Box>
      <Container maxW="960px" py={8}>
        {children}
      </Container>
    </Box>
  );
}
