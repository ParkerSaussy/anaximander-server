const { initializeAWSSecrets } = require('../lib/awsInit');
const connectionString = require('../lib/database/connectionString');
const Database = require('../lib/database/DB');

async function migrate() {
  await initializeAWSSecrets();
  const db = new Database(connectionString(), { mode: 'migrate' });
  try {
    await db.ready;
  } finally {
    await db.close();
  }
}

migrate().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
});
