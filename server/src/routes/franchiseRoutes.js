import { Router } from 'express';
import { getFranchiseByCode, listFranchises } from '../controllers/franchiseController.js';

const router = Router();

router.get('/', listFranchises);
router.get('/:code', getFranchiseByCode);

export default router;
