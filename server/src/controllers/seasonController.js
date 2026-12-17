import { Season } from '../models/index.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function listSeasons(req, res, next) {
  try {
    const seasons = await Season.find({ isActive: true }).sort({ year: 1 }).lean();
    return sendSuccess(res, seasons, { total: seasons.length });
  } catch (error) {
    return next(error);
  }
}
