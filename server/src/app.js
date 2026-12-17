import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import auctionRoutes from './routes/auctionRoutes.js';
import franchiseRoutes from './routes/franchiseRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import playerRoutes from './routes/playerRoutes.js';
import seasonRoutes from './routes/seasonRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(__dirname, '../../client/dist');
const clientIndexHtml = path.join(clientDistDir, 'index.html');

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const configuredOrigins = String(env.clientUrl || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (configuredOrigins.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.app\.github\.dev$/i.test(origin)) return true;
  return false;
}

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'blob:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://upload.wikimedia.org', 'https:'],
          connectSrc: ["'self'", 'blob:', 'data:', 'https://upload.wikimedia.org', 'https:'],
          workerSrc: ["'self'", 'blob:'],
          mediaSrc: ["'self'", 'data:', 'blob:'],
          upgradeInsecureRequests: null,
        },
      },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        callback(null, isAllowedOrigin(origin));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5000,
    skip: (req) => req.path.endsWith('/tick'),
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1/health', healthRoutes);
  app.use('/api/v1/franchises', franchiseRoutes);
  app.use('/api/v1/players', playerRoutes);
  app.use('/api/v1/seasons', seasonRoutes);
  app.use('/api/v1/auctions', auctionRoutes);

  // Serve built React/Vite SPA on the same port when client/dist exists (single-command / GitHub Codespaces / production)
  if (fs.existsSync(clientIndexHtml)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(clientIndexHtml);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
