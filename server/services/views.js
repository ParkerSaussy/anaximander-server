'use strict';

const { getDatabase } = require('../db');

async function getViewInstances(contextId, viewId) {
    const { View } = getDatabase().models;
    const view = await View.findOne({
        attributes: ['id'],
        where: { id: viewId, context_id: contextId },
        include: [{
            association: 'LayerInstances',
            required: false,
            include: [{
                association: 'NodeInstances',
                required: false,
                through: { attributes: [] },
            }],
        }],
    });

    if (!view) return null;

    const nodeInstances = new Map();
    const layerInstances = view.get({ plain: true }).LayerInstances.map(({ NodeInstances, ...layer }) => {
        for (const node of NodeInstances) {
            nodeInstances.set(node.id, node);
        }
        return { ...layer, node_instance_ids: NodeInstances.map((node) => node.id) };
    });

    return { layer_instances: layerInstances, node_instances: [...nodeInstances.values()] };
}

module.exports = { getViewInstances };
