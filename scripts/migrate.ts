import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../services/core-service/src/db';

const dir = path.resolve('services/core-service/migrations');

const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
for (const file of files) {
  const sql = await readFile(path.join(dir, file), 'utf8');
  await pool.query(sql);
  console.log(`migração aplicada: ${file}`);
}
await pool.end();
