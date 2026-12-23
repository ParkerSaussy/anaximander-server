"use strict";

const app = require('./app');
const { initializeData } = require('./server/initialize-data');

async function initializeApp() {
    await initializeData();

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
