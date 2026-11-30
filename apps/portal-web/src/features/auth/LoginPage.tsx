import { useState, type FormEvent } from 'react';
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  Heading,
  Input,
  InputGroup,
  InputRightElement,
  Stack,
  Text,
} from '@chakra-ui/react';
import { AUTH_URL } from '../../lib/config';
import { setToken } from '../../lib/session';
import { currentTenant } from '../../tenant';

const DEMO_PASSWORD = '123456';

export function LoginPage() {
  const tenant = currentTenant();
  const demoEmail = `rh@${tenant.id}.com`;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function fillDemo() {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Preencha o e-mail e a senha para entrar.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${AUTH_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId: tenant.id, email: email.trim(), password }),
      });
      if (res.status === 429) {
        setError('Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.');
        return;
      }
      if (!res.ok) {
        setError('E-mail ou senha não conferem. Verifique os dados e tente de novo.');
        return;
      }
      const { accessToken } = await res.json();
      setToken(accessToken);
    } catch {
      setError('Não foi possível conectar ao serviço de acesso. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box minH="100vh" bg="gray.50" display="flex" alignItems="center" justifyContent="center" p={4}>
      <Box bg="white" p={8} rounded="lg" shadow="md" w="100%" maxW="400px">
        <Text fontSize="sm" color="gray.500" mb={1}>
          Portal de benefícios
        </Text>
        <Heading size="lg" color="brand.500" mb={2}>
          {tenant.name}
        </Heading>
        <Text color="gray.600" fontSize="sm" mb={6}>
          Entre com o e-mail corporativo da sua empresa.
        </Text>

        <Alert status="info" rounded="md" mb={6} alignItems="flex-start" flexDirection="column" gap={2}>
          <Box>
            <AlertDescription fontSize="sm">
              <strong>Ambiente de demonstração.</strong> Use o acesso de RH para testar o portal.
            </AlertDescription>
          </Box>
          <Button size="xs" variant="outline" colorScheme="brand" onClick={fillDemo}>
            Preencher com o acesso de demonstração
          </Button>
        </Alert>

        <form onSubmit={submit} noValidate>
          <Stack spacing={4}>
            {error && (
              <Alert status="error" rounded="md" role="alert">
                <AlertIcon />
                <AlertDescription fontSize="sm">{error}</AlertDescription>
              </Alert>
            )}
            <FormControl>
              <FormLabel>E-mail</FormLabel>
              <Input
                type="email"
                autoComplete="username"
                autoFocus
                placeholder={demoEmail}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormControl>
            <FormControl>
              <FormLabel>Senha</FormLabel>
              <InputGroup>
                <Input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  pr="4.5rem"
                />
                <InputRightElement width="4.5rem">
                  <Button h="1.75rem" size="sm" variant="ghost" onClick={() => setShowPassword((v) => !v)}>
                    {showPassword ? 'Ocultar' : 'Mostrar'}
                  </Button>
                </InputRightElement>
              </InputGroup>
              <FormHelperText>Não compartilhe sua senha com outras pessoas.</FormHelperText>
            </FormControl>
            <Button type="submit" colorScheme="brand" isLoading={loading} loadingText="Entrando…">
              Entrar
            </Button>
          </Stack>
        </form>

        <Text fontSize="xs" color="gray.500" mt={6} textAlign="center">
          Problemas para entrar? Fale com o time de RH da sua empresa.
        </Text>
      </Box>
    </Box>
  );
}
