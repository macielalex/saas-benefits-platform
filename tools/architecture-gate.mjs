// Architecture gate: bloqueia violações de fronteira definidas no blueprint.
//  1. Serviços não importam código uns dos outros (database per service + contratos via HTTP/eventos).
//  2. Front-end não usa cores hexadecimais hardcoded: só tokens semânticos.
// Uso: node tools/architecture-gate.mjs
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const violations = [];

async function walk(dir, filter, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

// 1. Fronteira entre serviços: import relativo não pode sair da pasta do próprio serviço.
const services = path.join(root, 'services');
const serviceNames = (await readdir(services).catch(() => [])).filter((n) => !n.startsWith('.'));
for (const name of serviceNames) {
  const serviceDir = path.join(services, name);
  const files = await walk(serviceDir, (f) => /\.(ts|tsx|js|mjs)$/.test(f));
  for (const file of files) {
    const src = await readFile(file, 'utf8');
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const target = path.resolve(path.dirname(file), m[1]);
      if (!target.startsWith(serviceDir + path.sep)) {
        violations.push(`${path.relative(root, file)}: importa "${m[1]}" de fora do serviço "${name}"`);
      }
    }
  }
}

// 2. Features do front-end não se importam entre si (apps/<app>/src/features/<feature>/).
const appsDir = path.join(root, 'apps');
const styleFiles = await walk(appsDir, (f) => /\.(tsx?|jsx?|css)$/.test(f));
for (const file of styleFiles) {
  const rel = path.relative(appsDir, file).split(path.sep);
  const featureIdx = rel.indexOf('features');
  if (featureIdx === -1 || !rel[featureIdx + 1]) continue;
  const own = rel[featureIdx + 1];
  const src = await readFile(file, 'utf8');
  for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = path.resolve(path.dirname(file), m[1]);
    const targetRel = path.relative(path.join(appsDir), target).split(path.sep);
    const tIdx = targetRel.indexOf('features');
    if (tIdx !== -1 && targetRel[tIdx + 1] && targetRel[tIdx + 1] !== own) {
      violations.push(`${path.relative(root, file)}: feature "${own}" importa feature "${targetRel[tIdx + 1]}"`);
    }
  }
}

// 3. Design tokens: nada de cor hexadecimal hardcoded no front-end, exceto no arquivo de tokens.
const TOKENS_FILE = path.join('apps', 'portal-web', 'src', 'design', 'tokens.ts');
for (const file of styleFiles) {
  if (path.relative(root, file) === TOKENS_FILE) continue;
  const src = await readFile(file, 'utf8');
  src.split('\n').forEach((line, i) => {
    if (/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/.test(line) && !line.trim().startsWith('//')) {
      violations.push(`${path.relative(root, file)}:${i + 1}: cor hexadecimal hardcoded (use token semântico)`);
    }
  });
}

if (violations.length) {
  console.error(`architecture-gate: ${violations.length} violação(ões)`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(`architecture-gate: OK (${serviceNames.length} serviço(s), front-end: ${styleFiles.length} arquivo(s) verificado(s))`);
