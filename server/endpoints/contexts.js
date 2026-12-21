'use strict';

const { createEndpoint } = require('../core');
const { getContexts } = require('../services/contexts');

const listContexts = createEndpoint('get', '/api/contexts', async (req, res) => {
    try {
        const contexts = await getContexts();
        res.json({ contexts });
    } catch (error) {
        console.error('[GET /api/contexts] Failed to load contexts:', error);
        res.status(500).json({ error: 'Failed to load contexts' });
    }
});

module.exports = [listContexts];
