import { createHash, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { exportJWK, importPKCS8, importSPKI, type JWK } from 'jose';
import { config } from './config';

/**
 * Origem da chave privada:
 *  - produção: AUTH_PRIVATE_KEY_PEM (vinda de um cofre de segredos). Nunca gerada em disco.
 *  - desenvolvimento: arquivo gerado na primeira execução, fora do git.
 */
function loadPrivatePem(): string {
  const fromEnv = process.env.AUTH_PRIVATE_KEY_PEM;
  if (fromEnv) return fromEnv.replace(/\\n/g, '\n');
  if (config.isProd) throw new Error('variável obrigatória em produção: AUTH_PRIVATE_KEY_PEM');

  const privatePath = path.join(config.keysDir, 'private.pem');
  if (!existsSync(privatePath)) {
    mkdirSync(config.keysDir, { recursive: true });
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    writeFileSync(privatePath, privateKey);
    writeFileSync(path.join(config.keysDir, 'public.pem'), publicKey);
  }
  return readFileSync(privatePath, 'utf8');
}

const privatePem = loadPrivatePem();
const publicPem = createPublicKey(privatePem).export({ type: 'spki', format: 'pem' }).toString();

// kid derivado da chave pública: o consumidor escolhe a chave certa pelo JWKS.
export const kid = createHash('sha256').update(publicPem).digest('hex').slice(0, 16);

export const privateKeyPromise: Promise<CryptoKey> = importPKCS8(privatePem, 'RS256');
export const publicKeyPromise: Promise<CryptoKey> = importSPKI(publicPem, 'RS256');

export async function jwks(): Promise<{ keys: JWK[] }> {
  const jwk = await exportJWK(await publicKeyPromise);
  return { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] };
}
