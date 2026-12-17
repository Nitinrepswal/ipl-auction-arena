import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDbStatus();
  return sendSuccess(res, {
    status: 'ok',
    service: 'ipl-auction-arena-api',
    environment: env.nodeEnv,
    uptimeSeconds: Math.floor(process.uptime()),
    database: db,
    timestamp: new Date().toISOString(),
  });
});

export default router;
