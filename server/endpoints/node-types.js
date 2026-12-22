'use strict';

const { createEndpoint } = require('../core');
const { getNodeTypes } = require('../services/node-types');

const listNodeTypes = createEndpoint('get', '/api/node-types', async (req, res) => {
    try {
        const nodeTypes = await getNodeTypes();
        res.json({ node_types: nodeTypes });
    } catch (error) {
        console.error('[GET /api/node-types] Failed to load node types:', error);
        res.status(500).json({ error: 'Failed to load node types' });
    }
});

module.exports = [listNodeTypes];
