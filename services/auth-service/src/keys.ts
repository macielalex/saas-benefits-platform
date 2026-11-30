import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { exportJWK, importPKCS8, importSPKI, type JWK } from 'jose';
import { config } from './config';

// Em desenvolvimento o par de chaves é gerado na primeira execução e fica fora do git.
// Em produção, a chave vem de um cofre de segredos.
const privatePath = path.join(config.keysDir, 'private.pem');
const publicPath = path.join(config.keysDir, 'public.pem');

if (!existsSync(privatePath)) {
  mkdirSync(config.keysDir, { recursive: true });
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  writeFileSync(privatePath, privateKey);
  writeFileSync(publicPath, publicKey);
}

const privatePem = readFileSync(privatePath, 'utf8');
const publicPem = readFileSync(publicPath, 'utf8');

// kid derivado da chave pública: o consumidor escolhe a chave certa pelo JWKS.
export const kid = createHash('sha256').update(publicPem).digest('hex').slice(0, 16);

export const privateKeyPromise: Promise<CryptoKey> = importPKCS8(privatePem, 'RS256');
export const publicKeyPromise: Promise<CryptoKey> = importSPKI(publicPem, 'RS256');

export async function jwks(): Promise<{ keys: JWK[] }> {
  const jwk = await exportJWK(await publicKeyPromise);
  return { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] };
}
