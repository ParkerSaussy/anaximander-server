/**
 * Build the PostgreSQL connection URL from database environment variables.
 * DB_SSLMODE defaults to no-verify, as in the Sentry server.
 */
function connectionString(env = process.env) {
  const required = ['DB_USER', 'DB_KEY', 'DB_HOST', 'DB_PORT', 'DB_NAME'];
  for (const name of required) {
    if (!env[name]) {
      throw new Error(`Missing required database environment variable: ${name}`);
    }
  }

  const user = encodeURIComponent(env.DB_USER);
  const key = encodeURIComponent(env.DB_KEY);
  const database = encodeURI(env.DB_NAME);
  if (decodeURI(new URL(`postgres://localhost/${database}`).pathname.slice(1)) !== env.DB_NAME) {
    throw new Error('DB_NAME cannot be represented in a PostgreSQL connection URL');
  }
  const sslmode = encodeURIComponent(env.DB_SSLMODE || 'no-verify');
  return `postgres://${user}:${key}@${env.DB_HOST}:${env.DB_PORT}/${database}?sslmode=${sslmode}`;
}

module.exports = connectionString;