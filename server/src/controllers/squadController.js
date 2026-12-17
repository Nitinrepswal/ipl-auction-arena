import { Auction } from '../models/index.js';
import { SquadRatingEngine } from '../services/SquadRatingEngine.js';
import { SquadService } from '../services/SquadService.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function getAuctionSquads(req, res, next) {
  try {
    const { auction, squads, unsoldPlayers } = await SquadService.getHydratedSquads(req.params.id);
    const enriched = squads.map((sq) => ({
      ...sq,
      evaluation: SquadRatingEngine.evaluateSquad(auction, sq),
    }));

    return sendSuccess(res, {
      auction,
      squads: enriched,
      unsoldPlayers,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSingleAuctionSquad(req, res, next) {
  try {
    const { auction, squad, unsoldPlayers } = await SquadService.getSingleHydratedSquad(
      req.params.id,
      req.params.franchiseId
    );

    return sendSuccess(res, {
      auction,
      squad: {
        ...squad,
        evaluation: SquadRatingEngine.evaluateSquad(auction, squad),
      },
      unsoldPlayers,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updatePlayingXI(req, res, next) {
  try {
    const { auction, squad } = await SquadService.validateAndSavePlayingXI({
      auctionId: req.params.id,
      franchiseIdOrCode: req.params.franchiseId,
      playerIds: req.body?.playerIds,
    });

    return sendSuccess(res, {
      auction,
      squad: {
        ...squad,
        evaluation: SquadRatingEngine.evaluateSquad(auction, squad),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAuctionResults(req, res, next) {
  try {
    const payload = await SquadRatingEngine.generateAndSaveResult(req.params.id);
    return sendSuccess(res, payload);
  } catch (error) {
    return next(error);
  }
}

export async function completeAuction(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id);
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    if (auction.status !== 'COMPLETED') {
      auction.status = 'COMPLETED';
      auction.completedAt = new Date();
      await auction.save();
    }

    const payload = await SquadRatingEngine.generateAndSaveResult(req.params.id);
    return sendSuccess(res, payload);
  } catch (error) {
    return next(error);
  }
}
