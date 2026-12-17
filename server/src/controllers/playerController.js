import mongoose from 'mongoose';
import { CLASSIFICATIONS, Player, PLAYER_ROLES, Season, VERIFICATION_STATUSES } from '../models/index.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function listPlayers(req, res, next) {
  try {
    const {
      role,
      isOverseas,
      isCapped,
      classification,
      basePriceLakhs,
      season,
      search,
      auctionSet,
      verificationStatus,
      sortBy = 'setOrder',
      page = '1',
      limit = '24',
    } = req.query;

    const filter = { isActive: true };

    if (role) {
      const normalizedRole = String(role).toUpperCase();
      if (!PLAYER_ROLES.includes(normalizedRole)) {
        throw new AppError(400, 'INVALID_ROLE', `Invalid role filter: ${role}`);
      }
      filter.role = normalizedRole;
    }

    if (isOverseas === 'true' || isOverseas === 'false') {
      filter.isOverseas = isOverseas === 'true';
    }

    if (isCapped === 'true' || isCapped === 'false') {
      filter.isCapped = isCapped === 'true';
    }

    if (classification) {
      const normClass =
        String(classification).charAt(0).toUpperCase() + String(classification).slice(1).toLowerCase();
      if (!CLASSIFICATIONS.includes(normClass)) {
        throw new AppError(400, 'INVALID_CLASSIFICATION', `Invalid classification: ${classification}`);
      }
      filter.classification = normClass;
    }

    if (basePriceLakhs !== undefined && basePriceLakhs !== '') {
      const lakhsNum = Number(basePriceLakhs);
      if (Number.isFinite(lakhsNum) && lakhsNum > 0) {
        filter.basePrice = Math.round(lakhsNum * 100_000);
      }
    }

    if (season && String(season).trim()) {
      filter.seasonAssociations = String(season).trim().toUpperCase();
    }

    if (auctionSet) {
      const setUpper = String(auctionSet).toUpperCase().trim();
      filter.$and = [...(filter.$and || []), { $or: [{ auctionSetCode: setUpper }, { auctionSet: setUpper }] }];
    }

    if (verificationStatus) {
      const normalizedStatus = String(verificationStatus).toUpperCase();
      if (!VERIFICATION_STATUSES.includes(normalizedStatus)) {
        throw new AppError(400, 'INVALID_STATUS', `Invalid verificationStatus: ${verificationStatus}`);
      }
      filter['verification.status'] = normalizedStatus;
    }

    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ name: regex }, { country: regex }, { auctionSetCode: regex }, { previous2026Team: regex }] },
      ];
    }

    let sortObj = { auctionSetNo: 1, listSrNo: 1, 'ratings.overall': -1, name: 1 };
    if (sortBy === 'rating') {
      sortObj = { 'ratings.overall': -1, basePrice: -1, name: 1 };
    } else if (sortBy === 'priceDesc') {
      sortObj = { basePrice: -1, 'ratings.overall': -1, name: 1 };
    } else if (sortBy === 'priceAsc') {
      sortObj = { basePrice: 1, auctionSetNo: 1, listSrNo: 1, name: 1 };
    } else if (sortBy === 'name') {
      sortObj = { name: 1 };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 24));
    const skip = (pageNum - 1) * limitNum;

    const [players, total] = await Promise.all([
      Player.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Player.countDocuments(filter),
    ]);

    return sendSuccess(res, players, {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getPoolPreviewSummary(req, res, next) {
  try {
    const seasonCode = String(req.query.season || 'IPL_2027_OFFICIAL')
      .trim()
      .toUpperCase();

    const [seasonDoc, eligiblePlayers, retainedPlayers] = await Promise.all([
      Season.findOne({ code: seasonCode }).lean(),
      Player.find({ isActive: true, auctionAvailable: true, seasonAssociations: seasonCode })
        .select('role isOverseas isCapped classification basePrice auctionSetNo auctionSetCode auctionSet')
        .lean(),
      seasonCode === 'IPL_2027_OFFICIAL'
        ? Player.find({ isActive: true, seasonAssociations: 'IPL_2027_RETAINED' })
            .select('slug name isOverseas')
            .lean()
        : Promise.resolve([]),
    ]);

    const byRole = { BATTER: 0, WICKETKEEPER: 0, ALL_ROUNDER: 0, FAST_BOWLER: 0, SPIN_BOWLER: 0 };
    const byNationality = { indian: 0, overseas: 0 };
    const byClassification = { capped: 0, uncapped: 0, associate: 0 };
    const priceBuckets = new Map();
    const setBuckets = new Map();

    for (const p of eligiblePlayers) {
      byRole[p.role] = (byRole[p.role] || 0) + 1;
      if (p.isOverseas) byNationality.overseas += 1;
      else byNationality.indian += 1;

      const cls = String(p.classification || (p.isCapped ? 'Capped' : 'Uncapped')).toLowerCase();
      if (cls === 'associate') byClassification.associate += 1;
      else if (cls === 'capped') byClassification.capped += 1;
      else byClassification.uncapped += 1;

      const lakhs = Math.round((p.basePrice || 0) / 100_000);
      priceBuckets.set(lakhs, (priceBuckets.get(lakhs) || 0) + 1);

      const setCode = p.auctionSetCode || p.auctionSet || 'GENERAL';
      const setNo = p.auctionSetNo ?? 99;
      if (!setBuckets.has(setCode)) {
        setBuckets.set(setCode, { setCode, setNo, count: 0, minPrice: p.basePrice, maxPrice: p.basePrice });
      }
      const sb = setBuckets.get(setCode);
      sb.count += 1;
      sb.minPrice = Math.min(sb.minPrice, p.basePrice);
      sb.maxPrice = Math.max(sb.maxPrice, p.basePrice);
    }

    const byBasePrice = [...priceBuckets.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([lakhs, count]) => ({ lakhs, amountINR: lakhs * 100_000, count }));

    const sets = [...setBuckets.values()].sort((a, b) => a.setNo - b.setNo || a.setCode.localeCompare(b.setCode));

    return sendSuccess(res, {
      seasonCode,
      seasonName: seasonDoc?.name || seasonCode,
      totalEligible: eligiblePlayers.length,
      retainedExcludedCount:
        seasonCode === 'IPL_2027_OFFICIAL'
          ? seasonDoc?.rosterPreset?.length || retainedPlayers.length
          : seasonDoc?.rosterPreset?.length || 0,
      byRole,
      byNationality,
      byClassification,
      byBasePrice,
      sets,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getPlayerByIdOrSlug(req, res, next) {
  try {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { _id: id, isActive: true }
      : { slug: String(id).toLowerCase(), isActive: true };

    const player = await Player.findOne(query).lean();
    if (!player) {
      throw new AppError(404, 'PLAYER_NOT_FOUND', `Player '${id}' not found`);
    }

    return sendSuccess(res, player);
  } catch (error) {
    return next(error);
  }
}
