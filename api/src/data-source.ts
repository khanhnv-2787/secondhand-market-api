import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { validateEnv } from './config/validate-env';
import { createDatabaseOptions } from './database/database-options';

if (existsSync('.env')) process.loadEnvFile();
validateEnv(process.env);

export default new DataSource(createDatabaseOptions((key) => process.env[key]));
