"use strict";

const express = require('express');
const { initializeAWSSecrets } = require('./lib/awsInit');
const connectionString = require('./lib/database/connectionString');
const Database = require('./lib/database/DB');

async function initializeApp() {
    await initializeAWSSecrets();

    const db = new Database(connectionString(), { mode: "server" });
    await db.ready;
    if (db.state.ready == true) {
        console.log('✅ Database connection successful');
    }

    const app = express();
    const port = process.env.PORT || 3000;

    app.use(express.json());

    app.get('/', (req, res) => {
      res.send('Anaximander server is running');
    });

    app.get('/health', (req, res) => {
      res.json({ status: 'ok' });
    });

    app.listen(port, () => {
      console.log(`✅ Server listening on port ${port}`);
    });
}

// Separate function to initialize the app and handle errors - this ensures a synchronous flow in setup
initializeApp().catch((err) => {
    console.error('❌ Failed to initialize app:', err);
    process.exit(1);
});
