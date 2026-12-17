import { Franchise, Player, Season } from '../models/index.js';
import { FRANCHISES_SEED } from './franchises.seed.js';
import { PLAYERS_SEED } from './players.seed.js';
import { SEASONS_SEED } from './seasons.seed.js';

export async function seedDatabase({ silent = false } = {}) {
  const franchiseOps = FRANCHISES_SEED.map((franchise) => ({
    updateOne: {
      filter: { code: franchise.code },
      update: { $set: franchise },
      upsert: true,
    },
  }));
  await Franchise.bulkWrite(franchiseOps);

  const seasonOps = SEASONS_SEED.map((season) => ({
    updateOne: {
      filter: { code: season.code },
      update: { $set: season },
      upsert: true,
    },
  }));
  await Season.bulkWrite(seasonOps);

  const playerOps = PLAYERS_SEED.map((player) => ({
    updateOne: {
      filter: { slug: player.slug },
      update: { $set: player },
      upsert: true,
    },
  }));
  await Player.bulkWrite(playerOps);

  const counts = {
    franchises: await Franchise.countDocuments(),
    seasons: await Season.countDocuments(),
    players: await Player.countDocuments(),
  };

  if (!silent) {
    console.log(
      `[Seed] Synced ${counts.franchises} franchises, ${counts.seasons} seasons, ${counts.players} verified players.`
    );
  }

  return counts;
}

export async function ensureSeedDataIfEmpty() {
  const [franchiseCount, playerCount, seasonCount, hasOfficial2027, hasOfficial2025, hasIngestedProfile] =
    await Promise.all([
      Franchise.countDocuments(),
      Player.countDocuments(),
      Season.countDocuments(),
      Season.exists({ code: 'IPL_2027_OFFICIAL' }),
      Season.exists({ code: 'IPL_2025_OFFICIAL' }),
      Player.exists({ slug: 'virat-kohli', imageUrl: '/players/virat-kohli.jpg' }),
    ]);

  if (
    franchiseCount === 0 ||
    playerCount < 400 ||
    seasonCount === 0 ||
    !hasOfficial2027 ||
    !hasOfficial2025 ||
    !hasIngestedProfile
  ) {
    return seedDatabase();
  }
  return { franchises: franchiseCount, seasons: seasonCount, players: playerCount };
}
