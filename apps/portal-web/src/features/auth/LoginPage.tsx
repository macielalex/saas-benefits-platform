import { useState, type FormEvent } from 'react';
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  Button,
  Flex,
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
import { setToken, takeNotice } from '../../lib/session';
import { currentTenant } from '../../tenant';

const DEMO_PASSWORD = '123456';

export function LoginPage() {
  const tenant = currentTenant();
  const demoEmail = `rh@${tenant.id}.com`;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice] = useState<string | null>(() => takeNotice());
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
      setError('Informe o e-mail e a senha para entrar.');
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
    <Flex minH="100vh" direction={{ base: 'column', lg: 'row' }}>
      <Flex
        flex="1.1"
        bg="brand.500"
        color="white"
        direction="column"
        justify="space-between"
        px={{ base: 6, md: 14 }}
        py={{ base: 8, md: 14 }}
      >
        <Text fontWeight={600} fontSize="sm">
          {tenant.name}
        </Text>
        <Box maxW="30rem" mt={{ base: 8, lg: 0 }}>
          <Heading as="h1" fontSize={{ base: '3xl', md: '5xl' }} lineHeight="1.05" fontWeight={500} mb={5}>
            Benefícios da sua equipe, do cadastro à fatura.
          </Heading>
          <Text fontSize="md" opacity={0.9}>
            Inclua colaboradores em lote, acompanhe cada importação e confira as cobranças do mês em um só lugar.
          </Text>
        </Box>
        <Text fontSize="xs" opacity={0.8} mt={10}>
          Ambiente de demonstração, com dados fictícios.
        </Text>
      </Flex>

      <Flex flex="1" align="center" justify="center" bg="paper.500" p={{ base: 6, md: 10 }}>
        <Box w="100%" maxW="380px">
          <Heading as="h2" fontSize="2xl" mb={2}>
            Entrar
          </Heading>
          <Text color="ink.700" fontSize="sm" mb={6}>
            Use o e-mail corporativo da empresa.
          </Text>

          {notice && (
            <Alert status="warning" role="status" variant="left-accent" mb={6} fontSize="sm">
              <AlertIcon />
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}

          <Alert status="info" variant="left-accent" mb={6} fontSize="sm" bg="white" color="ink.500">
            <AlertIcon />
            <Box flex="1">
              <AlertDescription display="block">
                Para testar, use o acesso de RH.
              </AlertDescription>
              <Button mt={2} size="xs" variant="link" onClick={fillDemo}>
                Preencher com o acesso de demonstração
              </Button>
            </Box>
          </Alert>

          <form onSubmit={submit} noValidate>
            <Stack spacing={5}>
              {error && (
                <Alert status="error" role="alert" variant="left-accent" fontSize="sm">
                  <AlertIcon />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <FormControl>
                <FormLabel>E-mail</FormLabel>
                <Input
                  type="email"
                  autoComplete="username"
                  autoFocus
                  placeholder={demoEmail}
                  bg="white"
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
                    bg="white"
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
                <FormHelperText>Não compartilhe sua senha.</FormHelperText>
              </FormControl>
              <Button type="submit" isLoading={loading} loadingText="Entrando" size="lg">
                Entrar
              </Button>
            </Stack>
          </form>

          <Text fontSize="xs" color="ink.700" mt={8}>
            Problemas para entrar? Fale com o RH da sua empresa.
          </Text>
        </Box>
      </Flex>
    </Flex>
  );
}
