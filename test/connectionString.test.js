const assert = require('node:assert/strict');
const test = require('node:test');
const connectionString = require('../lib/database/connectionString');
const { Client } = require('pg');

const env = {
  DB_USER: 'user@example.com',
  DB_KEY: 'p@ss:/?#%',
  DB_HOST: 'db.example.com',
  DB_PORT: '5432',
  DB_NAME: 'db/name',
};

test('builds a PostgreSQL connection string with escaped credentials and database', () => {
  const config = new Client({ connectionString: connectionString(env) }).connectionParameters;
  assert.equal(config.user, env.DB_USER);
  assert.equal(config.password, env.DB_KEY);
  assert.equal(config.host, env.DB_HOST);
  assert.equal(config.port, Number(env.DB_PORT));
  assert.equal(config.database, env.DB_NAME);
  assert.deepEqual(config.ssl, { rejectUnauthorized: false });
});

test('supports an explicit SSL mode', () => {
  const config = new Client({ connectionString: connectionString({ ...env, DB_SSLMODE: 'disable' }) }).connectionParameters;
  assert.equal(config.ssl, false);
});

test('rejects missing required database configuration', () => {
  assert.throws(() => connectionString({ ...env, DB_KEY: '' }), /DB_KEY/);
});

test('rejects a database name that cannot be represented in the connection URL', () => {
  assert.throws(() => connectionString({ ...env, DB_NAME: 'db?name' }), /DB_NAME/);
});
