'use strict';

const { createEndpoint } = require('../core');
const { getViewInstances } = require('../services/views');

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const listViewInstances = createEndpoint('get', '/api/contexts/:contextId/views/:viewId/instances', async (req, res) => {
    const { contextId, viewId } = req.params;
    if (!uuidPattern.test(contextId) || !uuidPattern.test(viewId)) {
        return res.status(400).json({ error: 'Context and view IDs must be UUIDs' });
    }

    try {
        const instances = await getViewInstances(contextId, viewId);
        if (!instances) return res.status(404).json({ error: 'View not found in context' });
        return res.json(instances);
    } catch (error) {
        console.error('[GET /api/contexts/:contextId/views/:viewId/instances] Failed to load view instances:', error);
        return res.status(500).json({ error: 'Failed to load view instances' });
    }
});

module.exports = [listViewInstances];
