import type { ReactNode } from 'react';
import { NavLink as RouterLink, useLocation } from 'react-router-dom';
import { Box, Button, Flex, Text, VStack } from '@chakra-ui/react';
import { AUTH_URL } from '../lib/config';
import { DEMO } from '../lib/demo';
import { setToken } from '../lib/session';
import { currentTenant } from '../tenant';

const nav = [
  { to: '/importacoes', label: 'Importações' },
  { to: '/faturas', label: 'Faturas' },
  { to: '/monitoramento', label: 'Monitoramento' },
  { to: '/arquitetura', label: 'Arquitetura' },
];

export function Layout({ children }: { children: ReactNode }) {
  const tenant = currentTenant();
  const location = useLocation();

  async function logout() {
    await fetch(`${AUTH_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
    setToken(null);
  }

  return (
    <Flex minH="100vh" direction={{ base: 'column', md: 'row' }}>
      <Box
        as="nav"
        aria-label="Principal"
        w={{ base: '100%', md: '232px' }}
        flexShrink={0}
        borderRightWidth={{ md: '1px' }}
        borderBottomWidth={{ base: '1px', md: '0' }}
        borderColor="rule.500"
        bg="white"
        px={5}
        py={{ base: 3, md: 8 }}
      >
        <Text fontFamily="heading" fontSize="xl" fontWeight={600} color="brand.500" lineHeight="1.1">
          {tenant.name}
        </Text>
        <Text fontSize="xs" color="ink.700" mb={{ base: 3, md: 8 }}>
          Portal de benefícios
        </Text>
        <VStack as="ul" align="stretch" spacing={1} listStyleType="none" m={0} p={0}>
          {nav.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Box as="li" key={item.to}>
                <Box
                  as={RouterLink}
                  to={item.to}
                  display="block"
                  py={2}
                  px={3}
                  mx={-3}
                  borderLeftWidth="3px"
                  borderLeftColor={active ? 'brand.500' : 'transparent'}
                  color={active ? 'ink.500' : 'ink.700'}
                  fontWeight={active ? 600 : 500}
                  _hover={{ color: 'ink.500', textDecoration: 'underline' }}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                </Box>
              </Box>
            );
          })}
        </VStack>
        <Button mt={{ base: 3, md: 10 }} size="sm" variant="outline" onClick={logout}>
          Sair
        </Button>
        {DEMO && (
          <Text mt={6} fontSize="xs" color="ink.700">
            Demonstração com dados fictícios. As alterações não são gravadas.
          </Text>
        )}
      </Box>
      <Box as="main" flex="1" px={{ base: 5, md: 12 }} py={{ base: 6, md: 10 }} maxW="1040px" w="100%">
        {children}
      </Box>
    </Flex>
  );
}
