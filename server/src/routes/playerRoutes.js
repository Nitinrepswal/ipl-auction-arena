import { Router } from 'express';
import { getPlayerByIdOrSlug, getPoolPreviewSummary, listPlayers } from '../controllers/playerController.js';

const router = Router();

router.get('/', listPlayers);
router.get('/pool-summary', getPoolPreviewSummary);
router.get('/:id', getPlayerByIdOrSlug);

export default router;
