import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;
let dbMode = 'disconnected';

export function getDbStatus() {
  const readyStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    state: readyStates[mongoose.connection.readyState] || 'unknown',
    mode: dbMode,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

export async function connectDatabase({ uri = env.mongoUri, allowInMemory = env.useInMemoryDb } = {}) {
  if (mongoose.connection.readyState === 1) {
    return getDbStatus();
  }

  mongoose.set('strictQuery', true);

  if (uri && !allowInMemory) {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    dbMode = uri.includes('mongodb+srv://') ? 'atlas' : 'mongodb';
    return getDbStatus();
  }

  if (uri) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 2500,
      });
      dbMode = uri.includes('mongodb+srv://') ? 'atlas' : 'mongodb';
      return getDbStatus();
    } catch (err) {
      if (!allowInMemory) {
        throw err;
      }
      console.warn(`[DB] External MongoDB unavailable (${err.message}). Starting in-memory MongoDB for local development.`);
    }
  }

  if (allowInMemory) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    dbMode = 'in-memory';
    return getDbStatus();
  }

  throw new Error('No MONGODB_URI configured and USE_IN_MEMORY_DB is disabled.');
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbMode = 'disconnected';
}
