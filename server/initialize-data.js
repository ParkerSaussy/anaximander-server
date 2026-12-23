'use strict';

const { initializeAWSSecrets } = require('../lib/awsInit');
const Database = require('../lib/database/DB');
const connectionString = require('../lib/database/connectionString');
const { setDatabase } = require('./db');
const { setOfflineSnapshot } = require('./offline');

async function initializeData({
    env = process.env,
    loadConfiguration = initializeAWSSecrets,
    createDatabase = (url) => new Database(url, { mode: 'server', timeoutMs: 3000, log: () => {} }),
    loadSnapshot = () => require('../offline/database.json'),
    log = console,
} = {}) {
    let db;
    if (env.ANAXIMANDER_OFFLINE !== '1') {
        try {
            await loadConfiguration();
            if (env.ANAXIMANDER_OFFLINE !== '1') {
                db = createDatabase(connectionString(env));
                await db.ready;
                setDatabase(db);
                setOfflineSnapshot(undefined);
                log.log('Live database connection successful');
                return;
            }
        } catch (error) {
            const reason = error.message?.startsWith('Missing required database environment variable:')
                ? error.message : `${error.name}${error.parent?.code ? ` (${error.parent.code})` : ''}`;
            log.warn(`Live database startup failed (${reason}); loading the read-only offline snapshot.`);
            if (db) await db.close();
        }
    }

    const snapshot = loadSnapshot();
    setOfflineSnapshot(snapshot);
    log.warn(`Using offline database snapshot exported at ${snapshot.exportedAt}.`);
}

module.exports = { initializeData };
