import { Router } from 'express';
import {
  clearDeviceAuctions,
  configureRetentions,
  configureRtmAssignments,
  createAuction,
  getAuction,
  listAuctions,
  nextPlayer,
  passLot,
  pauseAuction,
  placeBid,
  releaseMiniPlayers,
  resolveLot,
  resolveRtm,
  resumeAuction,
  startAuction,
  startUnsoldRound,
  tickAuction,
} from '../controllers/auctionController.js';
import {
  completeAuction,
  getAuctionResults,
  getAuctionSquads,
  getSingleAuctionSquad,
  updatePlayingXI,
} from '../controllers/squadController.js';

const router = Router();

router.post('/', createAuction);
router.get('/', listAuctions);
router.delete('/device', clearDeviceAuctions);
router.get('/:id', getAuction);
router.post('/:id/retentions', configureRetentions);
router.post('/:id/rtm-assignments', configureRtmAssignments);
router.post('/:id/releases', releaseMiniPlayers);
router.post('/:id/start', startAuction);
router.post('/:id/bid', placeBid);
router.post('/:id/pass', passLot);
router.post('/:id/tick', tickAuction);
router.post('/:id/resolve', resolveLot);
router.post('/:id/rtm', resolveRtm);
router.post('/:id/next', nextPlayer);
router.post('/:id/unsold-round', startUnsoldRound);
router.post('/:id/pause', pauseAuction);
router.post('/:id/resume', resumeAuction);
router.post('/:id/complete', completeAuction);
router.get('/:id/squads', getAuctionSquads);
router.get('/:id/squads/:franchiseId', getSingleAuctionSquad);
router.put('/:id/squads/:franchiseId/playing-xi', updatePlayingXI);
router.get('/:id/results', getAuctionResults);

export default router;
