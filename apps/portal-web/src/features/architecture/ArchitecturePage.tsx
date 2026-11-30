import { useQuery } from '@tanstack/react-query';
import { Box, Flex, Heading, Link, ListItem, OrderedList, Stack, Text, useToken } from '@chakra-ui/react';
import { AUTH_URL, BILLING_URL, CORE_URL, GATEWAY_URL, JAEGER_URL } from '../../lib/config';
import { api } from '../../lib/api';
import { neutral } from '../../design/tokens';

type Check = { name: string; url: string; expect: (res: Response) => boolean; note: string };

const checks: Check[] = [
  { name: 'Auth', url: `${AUTH_URL}/.well-known/jwks.json`, expect: (r) => r.ok, note: 'Emite e publica as chaves de validação' },
  { name: 'Core · API', url: `${CORE_URL}/health`, expect: (r) => r.ok, note: 'Importações e beneficiários' },
  // Sem token, a API responde 401: prova que está no ar e exige autenticação.
  { name: 'Billing · API', url: `${BILLING_URL}/invoices`, expect: (r) => r.status === 401, note: 'Adesões, faturas e webhook' },
  { name: 'Gateway · tempo real', url: `${GATEWAY_URL}/socket.io/?EIO=4&transport=polling`, expect: (r) => r.ok, note: 'Eventos ao vivo para o portal' },
];

async function probe(check: Check) {
  const started = performance.now();
  try {
    const res = await fetch(check.url, { credentials: 'omit' });
    return { ...check, ok: check.expect(res), ms: Math.round(performance.now() - started) };
  } catch {
    return { ...check, ok: false, ms: null };
  }
}

type ImportRow = { id: string; created_at: string };

function Node({ x, y, title, subtitle, accent }: { x: number; y: number; title: string; subtitle: string; accent?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={180} height={62} fill={accent ? 'var(--node-accent)' : 'var(--node-bg)'} stroke="var(--node-stroke)" strokeWidth={1.25} />
      <text x={x + 14} y={y + 26} fontFamily="Newsreader, Georgia, serif" fontSize={17} fill={accent ? 'var(--node-on-accent)' : 'var(--node-ink)'}>
        {title}
      </text>
      <text x={x + 14} y={y + 45} fontFamily="Public Sans, system-ui, sans-serif" fontSize={12} fill={accent ? 'var(--node-on-accent)' : 'var(--node-soft)'}>
        {subtitle}
      </text>
    </g>
  );
}

export function ArchitecturePage() {
  const [brand, ink, inkSoft, paper, surface, rule] = useToken('colors', ['brand.500', 'ink.500', 'ink.700', 'paper.500', 'white', 'rule.500']);
  const services = useQuery({
    queryKey: ['health'],
    queryFn: () => Promise.all(checks.map(probe)),
    refetchInterval: 20_000,
  });
  const imports = useQuery({ queryKey: ['imports'], queryFn: () => api<ImportRow[]>(CORE_URL, '/imports') });
  const latest = imports.data?.[0];

  const edge = 'var(--edge)';
  const cssVars = {
    '--node-bg': surface,
    '--node-stroke': ink,
    '--node-ink': ink,
    '--node-soft': inkSoft,
    '--node-accent': brand,
    '--node-on-accent': surface,
    '--edge': inkSoft,
  } as React.CSSProperties;

  return (
    <Stack spacing={14}>
      <Box>
        <Heading as="h1" fontSize={{ base: '3xl', md: '4xl' }} mb={2}>
          Como o sistema funciona
        </Heading>
        <Text color="ink.700" maxW="40rem">
          Cada serviço cuida de uma parte e conversa com os outros por HTTP, fila e Pub/Sub. Esta página mostra a
          estrutura, o estado de cada serviço e o caminho percorrido por uma importação.
        </Text>
      </Box>

      <Box as="section" aria-labelledby="diagrama">
        <Heading as="h2" id="diagrama" fontSize="xl" mb={5}>
          Componentes
        </Heading>
        <Box overflowX="auto" borderTopWidth="1px" borderColor="ink.500" pt={6}>
          <svg viewBox="0 0 880 384" role="img" aria-labelledby="diagrama-titulo" style={{ width: '100%', minWidth: 640, ...cssVars }}>
            <title id="diagrama-titulo">
              Portal conversa com auth, core e billing. Core e billing enviam trabalho pelo SQS aos workers. O worker
              do core publica progresso no Redis, e o gateway entrega ao portal por WebSocket.
            </title>
            <defs>
              <marker id="seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={edge} />
              </marker>
            </defs>

            {/* arestas */}
            <g stroke={edge} strokeWidth={1.25} fill="none" markerEnd="url(#seta)">
              <line x1={220} y1={71} x2={260} y2={71} />
              <line x1={130} y1={102} x2={130} y2={170} />
              <line x1={440} y1={71} x2={480} y2={71} />
              <line x1={350} y1={102} x2={350} y2={170} />
              <line x1={570} y1={102} x2={570} y2={170} />
              <line x1={350} y1={232} x2={350} y2={300} />
              <line x1={440} y1={331} x2={480} y2={331} />
              <path d="M 40 331 H 22 V 71 H 40" />
            </g>
            <text x={240} y={62} textAnchor="middle" fontFamily="Public Sans, sans-serif" fontSize={11} fill={inkSoft}>
              HTTP
            </text>
            <text x={360} y={142} fontFamily="Public Sans, sans-serif" fontSize={11} fill={inkSoft}>
              SQS
            </text>
            <text x={580} y={142} fontFamily="Public Sans, sans-serif" fontSize={11} fill={inkSoft}>
              SQS
            </text>
            <text x={460} y={322} textAnchor="middle" fontFamily="Public Sans, sans-serif" fontSize={11} fill={inkSoft}>
              Pub/Sub
            </text>
            <text x={24} y={352} fontFamily="Public Sans, sans-serif" fontSize={11} fill={inkSoft}>
              WebSocket
            </text>

            <Node x={40} y={40} title="Portal" subtitle="React · Chakra · Vite" accent />
            <Node x={260} y={40} title="Core · API" subtitle="Express · Prisma" />
            <Node x={480} y={40} title="Billing · API" subtitle="NestJS · Prisma" />
            <Node x={40} y={170} title="Auth" subtitle="NestJS · JWT RS256" />
            <Node x={260} y={170} title="Core · worker" subtitle="Consome importações" />
            <Node x={480} y={170} title="Billing · worker" subtitle="Gera faturas" />
            <Node x={260} y={300} title="Redis" subtitle="Pub/Sub e limites" />
            <Node x={480} y={300} title="Gateway" subtitle="Socket.io" />
            <Node x={700} y={170} title="Dados" subtitle="Postgres por serviço" />
            <Node x={700} y={300} title="Armazenamento" subtitle="S3 e SQS" />
          </svg>
        </Box>
        <Text fontSize="sm" color="ink.700" mt={3}>
          Cada serviço tem o próprio banco. Nenhum consulta o banco de outro, e a integração passa só por API ou fila.
        </Text>
      </Box>

      <Box as="section" aria-labelledby="saude">
        <Heading as="h2" id="saude" fontSize="xl" mb={1}>
          Estado dos serviços
        </Heading>
        <Text fontSize="sm" color="ink.700" mb={5}>
          Verificado agora e atualizado a cada 20 segundos, direto do navegador.
        </Text>
        <Box>
          {(services.data ?? checks.map((c) => ({ ...c, ok: undefined, ms: null }))).map((s) => (
            <Flex key={s.name} py={3} borderBottomWidth="1px" borderColor="rule.500" align="center" gap={4} wrap="wrap">
              <Box w="10px" h="10px" borderRadius="full" bg={s.ok === undefined ? rule : s.ok ? neutral.ok : neutral.err} aria-hidden="true" />
              <Text fontWeight={600} minW="10rem">
                {s.name}
              </Text>
              <Text fontWeight={500} minW="7rem" color={s.ok === false ? 'red.700' : 'ink.500'}>
                {s.ok === undefined ? 'Verificando…' : s.ok ? 'Operacional' : 'Indisponível'}
              </Text>
              <Text fontSize="sm" color="ink.700" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {s.ms !== null && s.ok ? `${s.ms} ms` : ''}
              </Text>
              <Text fontSize="sm" color="ink.700" flex="1" textAlign={{ base: 'left', md: 'right' }}>
                {s.note}
              </Text>
            </Flex>
          ))}
        </Box>
      </Box>

      <Box as="section" aria-labelledby="fluxo">
        <Heading as="h2" id="fluxo" fontSize="xl" mb={5}>
          Caminho de uma importação
        </Heading>
        <OrderedList spacing={4} pl={1} color="ink.700" maxW="42rem">
          <ListItem>
            <strong>O portal envia o CSV</strong> para o core, que valida o login pelo token e responde 202 com o
            identificador da importação.
          </ListItem>
          <ListItem>
            <strong>O core guarda o arquivo</strong> no S3 e publica uma mensagem na fila SQS. A mensagem leva o
            contexto do trace.
          </ListItem>
          <ListItem>
            <strong>O worker processa</strong> a fila, grava os beneficiários válidos no Postgres e conta as
            rejeitadas. Se falhar, tenta de novo e, após 3 tentativas, a mensagem vai para a fila de mortas (DLQ).
          </ListItem>
          <ListItem>
            <strong>O worker publica o progresso</strong> no Redis, por empresa.
          </ListItem>
          <ListItem>
            <strong>O gateway entrega ao portal</strong> por WebSocket, só para a sala da empresa dona da importação.
          </ListItem>
        </OrderedList>
        <Text mt={6} fontSize="sm" color="ink.700">
          {latest ? (
            <>
              Veja o trace da última importação no{' '}
              <Link
                href={`${JAEGER_URL}/search?service=core-service&tags=${encodeURIComponent(JSON.stringify({ 'import.id': latest.id }))}`}
                isExternal
                color="brand.500"
                textDecoration="underline"
              >
                Jaeger
              </Link>
              , com os spans de HTTP, S3, SQS, Postgres e Redis.
            </>
          ) : (
            'Envie uma importação para ver o trace dela no Jaeger.'
          )}
        </Text>
      </Box>
    </Stack>
  );
}
