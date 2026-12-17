import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FRANCHISES_SEED } from './franchises.seed.js';
import { PLAYERS_SEED } from './players.seed.js';
import { SEASONS_SEED } from './seasons.seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../../../client/public/data');
const outPath = path.join(outDir, 'ipl_game_seed.json');

fs.mkdirSync(outDir, { recursive: true });

const franchises = FRANCHISES_SEED.map((f) => ({
  ...f,
  _id: `fran_${f.code}`,
}));

const seasons = SEASONS_SEED.map((s) => ({
  ...s,
  _id: `season_${s.code}`,
}));

const players = PLAYERS_SEED.map((p) => ({
  ...p,
  _id: `plr_${p.slug}`,
}));

fs.writeFileSync(outPath, JSON.stringify({ franchises, seasons, players }));

console.log(
  `[StaticExport] Exported ${franchises.length} franchises, ${seasons.length} seasons, ${players.length} players -> ${outPath}`
);
