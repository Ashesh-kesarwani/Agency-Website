import mongoose from 'mongoose';
import { env } from './env.js';

let listenersBound = false;

export async function connectDB(uri = env.mongoUri) {
  if (!uri) throw new Error('MONGO_URI is not configured. Copy server/.env.example to server/.env and set MONGO_URI.');

  mongoose.set('strictQuery', true);
  if (!listenersBound) {
    listenersBound = true;
    mongoose.connection.on('error', err => {
      console.error('[mongo] connection error:', err.message);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[mongo] disconnected');
    });
  }

  await mongoose.connect(uri, {
    dbName: env.mongoDbName,
    serverSelectionTimeoutMS: 12000,
    maxPoolSize: 10,
  });
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.connection.close();
}

export function dbState() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return states[mongoose.connection.readyState] || 'unknown';
}
