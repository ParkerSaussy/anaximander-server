'use strict';

const { getDatabase } = require('../db');
const { getOfflineSnapshot } = require('../offline');

async function getViewInstances(contextId, viewId, db, transaction) {
    const snapshot = getOfflineSnapshot();
    if (snapshot) return snapshot.responses[`/api/contexts/${contextId.toLowerCase()}/views/${viewId.toLowerCase()}/instances`] ?? null;
    const { View } = (db || getDatabase()).models;
    const view = await View.findOne({
        ...(transaction && { transaction }),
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
                    include: [{
                        association: 'Node',
                        required: false,
                        include: [{ association: 'NodeType', required: false }],
                    }],
                },
            ],
        }],
    });

    if (!view) return null;

    const directNodes = await view.getNodeInstances({
        ...(transaction && { transaction }),
        joinTableAttributes: [],
        include: [{
            association: 'Node',
            required: false,
            include: [{ association: 'NodeType', required: false }],
        }],
    });
    const nodeInstances = new Map();
    const addNode = ({ Node, ...node }) => {
        const { NodeType, ...baseNode } = Node || {};
        nodeInstances.set(node.id, {
            ...node,
            node: Node ? { ...baseNode, node_type: NodeType ?? null } : null,
        });
    };
    const layerInstances = view.get({ plain: true }).LayerInstances.map(({ NodeInstances, Layer, ...layer }) => {
        for (const node of NodeInstances) addNode(node);
        return { ...layer, layer: Layer, node_instance_ids: NodeInstances.map((node) => node.id) };
    });
    const directNodeInstanceIds = [];
    for (const instance of directNodes) {
        const node = instance.get({ plain: true });
        directNodeInstanceIds.push(node.id);
        addNode(node);
    }

    return {
        layer_instances: layerInstances,
        node_instances: [...nodeInstances.values()],
        direct_node_instance_ids: directNodeInstanceIds,
    };
}

module.exports = { getViewInstances };
