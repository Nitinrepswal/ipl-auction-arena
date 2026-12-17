import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env if present, then server/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawMongoUri = (process.env.MONGODB_URI || '').trim();
// Zero-config runnable default: fall back to in-memory MongoDB whenever no external URI is set
const resolvedUseInMemory =
  process.env.USE_IN_MEMORY_DB !== undefined
    ? process.env.USE_IN_MEMORY_DB === 'true'
    : !rawMongoUri;

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5001,
  mongoUri: rawMongoUri,
  useInMemoryDb: resolvedUseInMemory,
  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-placeholder-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};
