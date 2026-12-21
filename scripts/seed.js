'use strict';

const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const Database = require('../lib/database/DB');
const connectionString = require('../lib/database/connectionString');
const { SeedError, loadSeedData, seedDatabase } = require('../lib/database/seed');

async function main() {
    const args = process.argv.slice(2);
    if (args.some((arg) => arg !== '--verify') || args.length > 1) {
        throw new SeedError('Usage: npm run seed -- [--verify]');
    }
    let envFile;
    try {
        envFile = fs.readFileSync(path.resolve(__dirname, '../.env'));
    } catch (error) {
        if (error.code === 'ENOENT') throw new SeedError('The repository .env file is missing');
        throw error;
    }
    const env = dotenv.parse(envFile);
    const db = new Database(connectionString(env), { mode: 'script', log: () => {} });
    try {
        await db.ready;
        const summary = await seedDatabase(db, loadSeedData(), { verifyOnly: args.includes('--verify') });
        for (const [model, counts] of Object.entries(summary)) {
            console.log(`${model}: created ${counts.created}, matched ${counts.matched}`);
        }
    } finally {
        await db.close();
    }
}

main().catch((error) => {
    const message = error instanceof SeedError || error.message?.startsWith('❌ Database schema is behind:')
        || error.message?.startsWith('Missing required database environment variable:')
        || error.message === 'DB_NAME cannot be represented in a PostgreSQL connection URL'
        ? error.message
        : `${error.name}${error.parent?.code ? ` (${error.parent.code})` : ''}`;
    console.error(`Seed failed: ${message}`);
    process.exitCode = 1;
});
