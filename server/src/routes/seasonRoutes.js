import { Router } from 'express';
import { listSeasons } from '../controllers/seasonController.js';

const router = Router();

router.get('/', listSeasons);

export default router;
