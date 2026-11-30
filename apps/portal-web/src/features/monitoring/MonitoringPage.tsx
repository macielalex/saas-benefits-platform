import { useQuery } from '@tanstack/react-query';
import { Box, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { neutral } from '../../design/tokens';
import { friendlyError } from '../../lib/import-messages';
import { api } from '../../lib/api';
import { CORE_URL } from '../../lib/config';

type Summary = {
  total24h: number;
  done24h: number;
  failed24h: number;
  stuck: number;
  imported24h: number;
  rejected24h: number;
  rejectionRate: number;
  avgSeconds: number;
};

type Failure = { id: string; attempts: number; last_error: string | null; updated_at: string };

type Alert = { id: string; rule: string; severity: 'alta' | 'media' | 'baixa'; message: string; created_at: string };

const severityLabel: Record<Alert['severity'], string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const severityColor: Record<Alert['severity'], string> = { alta: neutral.err, media: neutral.warn, baixa: neutral.inkSoft };

function Metric({ label, value, help, alert }: { label: string; value: string; help: string; alert?: boolean }) {
  return (
    <Box>
      <Text fontSize="sm" color="ink.700">
        {label}
      </Text>
      <Text
        fontFamily="heading"
        fontSize="4xl"
        lineHeight="1.1"
        color={alert ? 'red.700' : 'ink.500'}
        sx={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </Text>
      <Text fontSize="xs" color="ink.700">
        {help}
      </Text>
    </Box>
  );
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.round(seconds / 60)} min`;
}

export function MonitoringPage() {
  const summary = useQuery({
    queryKey: ['monitor-summary'],
    queryFn: () => api<Summary>(CORE_URL, '/monitor/summary'),
    refetchInterval: 30_000,
  });
  const alerts = useQuery({
    queryKey: ['monitor-alerts'],
    queryFn: () => api<Alert[]>(CORE_URL, '/monitor/alerts'),
    refetchInterval: 30_000,
  });

  const failures = useQuery({
    queryKey: ['monitor-failures'],
    queryFn: () => api<Failure[]>(CORE_URL, '/monitor/failures'),
    refetchInterval: 30_000,
  });

  const s = summary.data;
  const successRate = s && s.total24h > 0 ? Math.round((100 * s.done24h) / s.total24h) : null;

  return (
    <Stack spacing={12}>
      <Box>
        <Heading as="h1" fontSize={{ base: '3xl', md: '4xl' }} mb={2}>
          Monitoramento
        </Heading>
        <Text color="ink.700" maxW="36rem">
          Como estão as importações da empresa nas últimas 24 horas, e os alertas que precisam de atenção. Atualiza sozinho a cada 30 segundos.
        </Text>
      </Box>

      <Box as="section" aria-labelledby="numeros">
        <Heading as="h2" id="numeros" fontSize="xl" mb={6}>
          Últimas 24 horas
        </Heading>
        {summary.isError && <Text color="err">Não foi possível carregar os números.</Text>}
        {s && (
          <Flex gap={{ base: 8, md: 14 }} wrap="wrap" borderTopWidth="1px" borderColor="ink.500" pt={6}>
            <Metric label="Importações" value={String(s.total24h)} help="Enviadas no período." />
            <Metric
              label="Taxa de sucesso"
              value={successRate === null ? '—' : `${successRate}%`}
              help="Importações concluídas sobre as enviadas."
            />
            <Metric label="Falharam" value={String(s.failed24h)} help="Não processadas após 3 tentativas." alert={s.failed24h > 0} />
            <Metric label="Gravados" value={String(s.imported24h)} help="Beneficiários gravados no período." />
            <Metric
              label="Rejeitados"
              value={`${Math.round(s.rejectionRate * 100)}%`}
              help={`${s.rejected24h} linha(s) fora das regras.`}
            />
            <Metric
              label="Tempo médio"
              value={s.avgSeconds > 0 ? formatDuration(s.avgSeconds) : '—'}
              help="Do envio até a conclusão."
            />
            <Metric
              label="Presas"
              value={String(s.stuck)}
              help="Em processamento há mais de 2 minutos."
              alert={s.stuck > 0}
            />
          </Flex>
        )}
      </Box>

      <Box as="section" aria-labelledby="alertas">
        <Heading as="h2" id="alertas" fontSize="xl" mb={1}>
          Alertas ativos
        </Heading>
        <Text fontSize="sm" color="ink.700" mb={5}>
          Um alerta some sozinho quando a condição deixa de existir.
        </Text>
        {alerts.isLoading && <Text color="ink.700">Carregando…</Text>}
        {alerts.data && alerts.data.length === 0 && (
          <Box py={8} borderTopWidth="1px" borderColor="ink.500">
            <Text fontWeight={600}>Nenhum alerta ativo.</Text>
            <Text fontSize="sm" color="ink.700">Tudo certo com as importações da empresa.</Text>
          </Box>
        )}
        {alerts.data && alerts.data.length > 0 && (
          <Stack spacing={0} borderTopWidth="1px" borderColor="ink.500">
            {alerts.data.map((a) => (
              <Flex key={a.id} py={4} borderBottomWidth="1px" borderColor="rule.500" gap={4} align="baseline" wrap="wrap">
                <Text fontWeight={600} minW="5.5rem" color={severityColor[a.severity]}>
                  {severityLabel[a.severity]}
                </Text>
                <Text flex="1" minW="16rem">
                  {a.message}
                </Text>
                <Text fontSize="sm" color="ink.700" whiteSpace="nowrap">
                  {new Date(a.created_at).toLocaleString('pt-BR')}
                </Text>
              </Flex>
            ))}
          </Stack>
        )}
      </Box>

      <Box as="section" aria-labelledby="falhas">
        <Heading as="h2" id="falhas" fontSize="xl" mb={1}>
          Falhas recentes
        </Heading>
        <Text fontSize="sm" color="ink.700" mb={5}>
          Importações que não foram processadas após 3 tentativas. O detalhe técnico aparece abaixo de cada explicação.
        </Text>
        {failures.data && failures.data.length === 0 && (
          <Box py={8} borderTopWidth="1px" borderColor="ink.500">
            <Text fontWeight={600}>Nenhuma falha recente.</Text>
          </Box>
        )}
        {failures.data && failures.data.length > 0 && (
          <Stack spacing={0} borderTopWidth="1px" borderColor="ink.500">
            {failures.data.map((f) => (
              <Box key={f.id} py={4} borderBottomWidth="1px" borderColor="rule.500">
                <Flex gap={4} align="baseline" wrap="wrap">
                  <Text fontWeight={600} color="err">
                    Falhou
                  </Text>
                  <Text fontSize="sm" color="ink.700">
                    {new Date(f.updated_at).toLocaleString('pt-BR')} · {f.attempts} tentativa(s) · importação {f.id.slice(0, 8)}
                  </Text>
                </Flex>
                <Text mt={1}>{friendlyError(f.last_error) ?? 'Erro ao processar o arquivo.'}</Text>
                {f.last_error && (
                  <Text mt={1} fontFamily="mono" fontSize="xs" color="ink.700">
                    Detalhe técnico: {f.last_error}
                  </Text>
                )}
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
