export const config = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://admin:adminpassword@localhost:5432/db_core',
  awsEndpoint: process.env.AWS_ENDPOINT ?? 'http://localhost:4566',
  awsRegion: 'us-east-1',
  bucket: 'beneficiaries-imports',
  queueName: 'beneficiaries-import',
  dlqName: 'beneficiaries-import-dlq',
};
