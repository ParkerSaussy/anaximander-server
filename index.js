"use strict";

const app = require('./app');
const { initializeAWSSecrets } = require('./lib/awsInit');
const connectionString = require('./lib/database/connectionString');
const Database = require('./lib/database/DB');
const { setDatabase } = require('./server/db');

async function initializeApp() {
    await initializeAWSSecrets();

    const db = new Database(connectionString(), { mode: "server" });
    await db.ready;
    setDatabase(db);
    if (db.state.ready == true) {
        console.log('✅ Database connection successful');
    }

    const port = process.env.PORT || 3000;

    app.listen(port, () => {
      console.log(`✅ Server listening on port ${port}`);
    });
}

// Separate function to initialize the app and handle errors - this ensures a synchronous flow in setup
initializeApp().catch((err) => {
    console.error('❌ Failed to initialize app:', err);
    process.exit(1);
});
