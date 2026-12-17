import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seedDatabase.js';

async function main() {
  try {
    await connectDatabase();
    await seedDatabase();
    await disconnectDatabase();
    process.exit(0);
  } catch (error) {
    console.error('[Seed] Failed:', error);
    await disconnectDatabase();
    process.exit(1);
  }
}

main();
