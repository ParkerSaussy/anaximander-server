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
            include: [
                { association: 'Layer', required: false },
                {
                    association: 'NodeInstances',
                    required: false,
                    through: { attributes: [] },
                    include: [{ association: 'Node', required: false }],
                },
            ],
        }],
    });

    if (!view) return null;

    const nodeInstances = new Map();
    const layerInstances = view.get({ plain: true }).LayerInstances.map(({ NodeInstances, Layer, ...layer }) => {
        for (const { Node, ...node } of NodeInstances) {
            nodeInstances.set(node.id, { ...node, node: Node });
        }
        return { ...layer, layer: Layer, node_instance_ids: NodeInstances.map((node) => node.id) };
    });

    return { layer_instances: layerInstances, node_instances: [...nodeInstances.values()] };
}

module.exports = { getViewInstances };
