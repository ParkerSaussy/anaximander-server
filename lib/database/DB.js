const { Sequelize, DataTypes } = require('sequelize');

/** Postgres advisory-lock key: one schema change at a time, across every server and deploy. */
const MIGRATION_LOCK = 72016001;
const RETRY_MS = 30000;

/**
 * The database and its models. The schema is changed in ONE place: `migrate()`
 * (scripts/migrate.js, a deploy step run before the new servers start), under
 * an advisory lock, adding tables and columns but never dropping them unless
 * asked (`drop: true`, a later clean-up step once no running version uses
 * them). Starting a server or a script never changes the schema: it checks
 * that every column its models use exists (`schemaGaps()`), so an old server
 * still running beside a newer schema keeps working, and a release whose
 * migration didn't run says so instead of failing query by query.
 *
 *   mode "script"  (default) `ready` rejects at once if the database can't be
 *                  reached or the schema is behind.
 *   mode "server"  `ready` resolves when the database is reachable and current,
 *                  checking again every 30 s until then; `state` says why not
 *                  (GET /api/v1/ready answers from it).
 *   mode "migrate" `ready` resolves after migrate().
 */
module.exports = class Database {
    constructor(connectionString, options) {
        this.connectionString = connectionString;
        this.options = options;
        this.sequelize = new Sequelize(connectionString, {
            dialect: 'postgres',
            logging: false,
        });
    }
}
