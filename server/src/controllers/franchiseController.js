import { Franchise } from '../models/index.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function listFranchises(req, res, next) {
  try {
    const franchises = await Franchise.find({ isActive: true })
      .sort({ displayOrder: 1, code: 1 })
      .lean();

    return sendSuccess(res, franchises, { total: franchises.length });
  } catch (error) {
    return next(error);
  }
}

export async function getFranchiseByCode(req, res, next) {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const franchise = await Franchise.findOne({ code, isActive: true }).lean();

    if (!franchise) {
      throw new AppError(404, 'FRANCHISE_NOT_FOUND', `Franchise '${code}' not found`);
    }

    return sendSuccess(res, franchise);
  } catch (error) {
    return next(error);
  }
}
