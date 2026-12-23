'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const dotenv = require('dotenv');
const { Transaction } = require('sequelize');
const Database = require('../lib/database/DB');
const connectionString = require('../lib/database/connectionString');
const { getContexts } = require('../server/services/contexts');
const { getNodeTypes } = require('../server/services/node-types');
const { getViewInstances } = require('../server/services/views');
const { setOfflineSnapshot } = require('../server/offline');

async function main() {
    const args = process.argv.slice(2);
    if (args.length > 1) throw new Error('Usage: npm run snapshot -- [path-to-anaximander-client]');
    const clientPath = path.resolve(args[0] || '../anaximander-client');
    await fs.access(path.join(clientPath, 'src/data'));
    const env = dotenv.parse(await fs.readFile(path.resolve(__dirname, '../.env')));
    const db = new Database(connectionString(env), { mode: 'script', log: () => {} });
    try {
        await db.ready;
        const snapshot = await db.sequelize.transaction({
            isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ,
            readOnly: true,
        }, async (transaction) => {
            const exportedAt = new Date().toISOString();
            const health = { status: 'ok', data_source: 'snapshot', snapshot_exported_at: exportedAt };
            const tables = {};
            const [tableNames] = await db.sequelize.query(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
                { transaction }
            );
            for (const { tablename } of tableNames) {
                const quoted = db.sequelize.getQueryInterface().quoteIdentifier(tablename);
                const [rows] = await db.sequelize.query(`SELECT * FROM public.${quoted}`, { transaction });
                tables[tablename] = rows;
            }
            const contexts = await getContexts(db, transaction);
            const responses = {
                '/': 'Anaximander server is running',
                '/health': health,
                '/api/test': { ...health, message: 'Hello from Anaximander server' },
                '/api/contexts': { contexts },
                '/api/node-types': { node_types: await getNodeTypes(db, transaction) },
            };
            for (const context of contexts) {
                for (const view of context.views) {
                    const route = `/api/contexts/${context.id}/views/${view.id}/instances`;
                    responses[route] = await getViewInstances(context.id, view.id, db, transaction);
                }
            }
            return { version: 1, exportedAt, tables, responses };
        });
        setOfflineSnapshot(snapshot);
        const serverFile = path.resolve(__dirname, '../offline/database.json');
        const clientFile = path.join(clientPath, 'src/data/offline-snapshot.json');
        await fs.mkdir(path.dirname(serverFile), { recursive: true });
        await fs.writeFile(serverFile, `${JSON.stringify(snapshot, null, 2)}\n`);
        const { tables, ...clientSnapshot } = snapshot;
        await fs.writeFile(clientFile, `${JSON.stringify(clientSnapshot, null, 2)}\n`);
        console.log(`Snapshot exported at ${snapshot.exportedAt}`);
        for (const [table, rows] of Object.entries(tables)) console.log(`${table}: ${rows.length} rows`);
        console.log(`Wrote ${Object.keys(snapshot.responses).length} route responses to server and client snapshots.`);
    } finally {
        await db.close();
    }
}

main().catch((error) => {
    const message = error.name.startsWith('Sequelize')
        ? `${error.name}${error.parent?.code ? ` (${error.parent.code})` : ''}` : error.message;
    console.error(`Snapshot export failed: ${message}`);
    process.exitCode = 1;
});
