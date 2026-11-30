import { useState, type FormEvent } from 'react';
import { Alert, AlertIcon, Box, Button, FormControl, FormLabel, Heading, Input, Stack, Text } from '@chakra-ui/react';
import { AUTH_URL } from '../../lib/config';
import { setToken } from '../../lib/session';
import { currentTenant } from '../../tenant';

export function LoginPage() {
  const tenant = currentTenant();
  const [email, setEmail] = useState(`rh@${tenant.id}.com`);
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${AUTH_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId: tenant.id, email, password }),
      });
      if (!res.ok) {
        setError('E-mail ou senha inválidos.');
        return;
      }
      const { accessToken } = await res.json();
      setToken(accessToken);
    } catch {
      setError('Não foi possível falar com o serviço de autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box minH="100vh" bg="gray.50" display="flex" alignItems="center" justifyContent="center" p={4}>
      <Box bg="white" p={8} rounded="lg" shadow="md" w="100%" maxW="380px">
        <Heading size="md" color="brand.500" mb={1}>
          {tenant.name}
        </Heading>
        <Text color="gray.600" fontSize="sm" mb={6}>
          Acesso ao portal de benefícios
        </Text>
        <form onSubmit={submit}>
          <Stack spacing={4}>
            {error && (
              <Alert status="error" rounded="md">
                <AlertIcon />
                {error}
              </Alert>
            )}
            <FormControl isRequired>
              <FormLabel>E-mail</FormLabel>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </FormControl>
            <FormControl isRequired>
              <FormLabel>Senha</FormLabel>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </FormControl>
            <Button type="submit" colorScheme="brand" isLoading={loading}>
              Entrar
            </Button>
          </Stack>
        </form>
      </Box>
    </Box>
  );
}
